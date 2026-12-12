//! 見積り業務サービス（`main/services/studio-service.ts` の移植）。

use crate::domain::fp::{
    AnalyzeOptions, CreateFunctionEntryInput, CreateProjectInput, DeleteFunctionEntryInput,
    DuplicateProjectInput, FunctionEntry, FunctionPointAnalysis, FunctionType, ProjectDetail,
    ProjectRecord, ProjectSummary, RenameProjectInput, StudioSettings, UpdateFunctionEntryInput,
    UpdateProjectProductivityInput, UpdateSettingsInput, analyze_function_point,
    build_project_summary, round_productivity,
};
use crate::domain::{Result, StudioError, now_iso};
use crate::repositories::StudioRepository;

fn require_non_empty_text(value: &str, field_name: &str) -> Result<String> {
    let normalized = value.trim();
    if normalized.is_empty() {
        return Err(StudioError::new(format!("{field_name}は必須です。")));
    }
    Ok(normalized.to_string())
}

fn require_integer(value: f64, field_name: &str, minimum: u32) -> Result<f64> {
    if !value.is_finite() || value.fract() != 0.0 || value < f64::from(minimum) {
        return Err(StudioError::new(format!(
            "{field_name}は{minimum}以上の整数で入力してください。"
        )));
    }
    Ok(value)
}

// 検証は丸めた後の値に対して行う。0.004 のように丸めると 0 になる値を保存させないため。
fn require_productivity(value: f64) -> Result<f64> {
    let rounded = round_productivity(value);
    if !rounded.is_finite() || rounded <= 0.0 {
        return Err(StudioError::new(
            "生産性は0より大きい数値で入力してください。",
        ));
    }
    Ok(rounded)
}

fn resolve_productivity(productivity: Option<f64>, fallback: f64) -> f64 {
    productivity
        .filter(|value| value.is_finite())
        .unwrap_or(fallback)
}

fn to_project_summary(
    project: ProjectRecord,
    entries: &[FunctionEntry],
    settings: &StudioSettings,
) -> ProjectSummary {
    let productivity = resolve_productivity(project.productivity, settings.default_productivity);
    build_project_summary(project, productivity, entries)
}

fn to_project_detail(
    project: ProjectRecord,
    entries: Vec<FunctionEntry>,
    settings: &StudioSettings,
) -> ProjectDetail {
    ProjectDetail {
        summary: to_project_summary(project, &entries, settings),
        entries,
    }
}

/// 保存せずに入力を検証して難易度と FP を算出する。
pub fn preview_function_entry(
    function_type: FunctionType,
    det: f64,
    reference_count: f64,
    settings: &StudioSettings,
) -> Result<FunctionPointAnalysis> {
    let det = require_integer(det, "DET", 1)?;
    let reference_count = require_integer(reference_count, "FTR/RET", 0)?;
    Ok(analyze_function_point(
        function_type,
        det,
        reference_count,
        AnalyzeOptions::from(settings),
    ))
}

type Source = Box<dyn Fn() -> String>;

pub struct StudioService<R: StudioRepository> {
    repository: R,
    now: Source,
    new_id: Source,
}

impl<R: StudioRepository> StudioService<R> {
    pub fn new(repository: R) -> Self {
        Self::with_sources(repository, now_iso, || uuid::Uuid::new_v4().to_string())
    }

    /// 現在時刻と ID の生成元を指定して作る。
    pub fn with_sources(
        repository: R,
        now: impl Fn() -> String + 'static,
        new_id: impl Fn() -> String + 'static,
    ) -> Self {
        Self {
            repository,
            now: Box::new(now),
            new_id: Box::new(new_id),
        }
    }

    fn require_project(&self, project_id: &str, message: &str) -> Result<ProjectRecord> {
        self.repository
            .get_project(project_id)?
            .ok_or_else(|| StudioError::new(message))
    }

    fn require_entry(
        &self,
        project_id: &str,
        entry_id: &str,
        message: &str,
    ) -> Result<FunctionEntry> {
        self.repository
            .list_function_entries(project_id)?
            .into_iter()
            .find(|entry| entry.id == entry_id)
            .ok_or_else(|| StudioError::new(message))
    }

    fn detail(&self, project: ProjectRecord, settings: &StudioSettings) -> Result<ProjectDetail> {
        let entries = self.repository.list_function_entries(&project.id)?;
        Ok(to_project_detail(project, entries, settings))
    }

    pub fn list_projects(&self) -> Result<Vec<ProjectSummary>> {
        let settings = self.repository.get_settings()?;
        self.repository
            .list_projects()?
            .into_iter()
            .map(|project| {
                let entries = self.repository.list_function_entries(&project.id)?;
                Ok(to_project_summary(project, &entries, &settings))
            })
            .collect()
    }

    pub fn get_project_detail(&self, project_id: &str) -> Result<Option<ProjectDetail>> {
        let Some(project) = self.repository.get_project(project_id)? else {
            return Ok(None);
        };
        let entries = self.repository.list_function_entries(project_id)?;
        let settings = self.repository.get_settings()?;
        Ok(Some(to_project_detail(project, entries, &settings)))
    }

    pub fn create_project(&self, input: &CreateProjectInput) -> Result<ProjectDetail> {
        let now = (self.now)();
        let settings = self.repository.get_settings()?;
        let project = ProjectRecord {
            id: (self.new_id)(),
            name: require_non_empty_text(&input.name, "プロジェクト名")?,
            description: input.description.trim().to_string(),
            created_at: now.clone(),
            updated_at: now,
            productivity: Some(settings.default_productivity),
        };

        self.repository.create_project(&project)?;

        Ok(to_project_detail(project, Vec::new(), &settings))
    }

    pub fn duplicate_project(&self, input: &DuplicateProjectInput) -> Result<ProjectDetail> {
        let source = self.require_project(
            &input.project_id,
            "複製対象のプロジェクトが見つかりません。",
        )?;
        let settings = self.repository.get_settings()?;
        let source_entries = self.repository.list_function_entries(&source.id)?;
        let now = (self.now)();
        let project = ProjectRecord {
            id: (self.new_id)(),
            name: format!("{} コピー", source.name),
            description: source.description,
            created_at: now.clone(),
            updated_at: now.clone(),
            productivity: Some(source.productivity.unwrap_or(settings.default_productivity)),
        };

        self.repository.transaction(|| {
            self.repository.create_project(&project)?;
            for entry in source_entries {
                self.repository.create_function_entry(&FunctionEntry {
                    id: (self.new_id)(),
                    project_id: project.id.clone(),
                    created_at: now.clone(),
                    updated_at: now.clone(),
                    ..entry
                })?;
            }
            Ok(())
        })?;

        self.detail(project, &settings)
    }

    pub fn rename_project(&self, input: &RenameProjectInput) -> Result<ProjectDetail> {
        let project =
            self.require_project(&input.project_id, "対象プロジェクトが見つかりません。")?;
        let name = require_non_empty_text(&input.name, "プロジェクト名")?;
        let updated_at = (self.now)();

        self.repository
            .rename_project(&input.project_id, &name, &updated_at)?;

        let settings = self.repository.get_settings()?;
        self.detail(
            ProjectRecord {
                name,
                updated_at,
                ..project
            },
            &settings,
        )
    }

    pub fn delete_project(&self, project_id: &str) -> Result<()> {
        self.require_project(project_id, "削除対象のプロジェクトが見つかりません。")?;
        self.repository.delete_project(project_id)
    }

    pub fn create_function_entry(&self, input: &CreateFunctionEntryInput) -> Result<ProjectDetail> {
        let project =
            self.require_project(&input.project_id, "対象プロジェクトが見つかりません。")?;
        let settings = self.repository.get_settings()?;
        let analysis = preview_function_entry(
            input.function_type,
            input.det,
            input.reference_count,
            &settings,
        )?;
        let now = (self.now)();
        let entry = FunctionEntry {
            id: (self.new_id)(),
            project_id: input.project_id.clone(),
            name: require_non_empty_text(&input.name, "機能名")?,
            function_type: input.function_type,
            det: input.det,
            reference_count: input.reference_count,
            difficulty: analysis.difficulty,
            function_points: analysis.function_points,
            note: input.note.trim().to_string(),
            created_at: now.clone(),
            updated_at: now.clone(),
        };

        self.repository.transaction(|| {
            self.repository.create_function_entry(&entry)?;
            self.repository.update_project_timestamp(&project.id, &now)
        })?;

        self.detail(
            ProjectRecord {
                updated_at: now,
                ..project
            },
            &settings,
        )
    }

    pub fn update_function_entry(&self, input: &UpdateFunctionEntryInput) -> Result<ProjectDetail> {
        let fields = &input.fields;
        let project =
            self.require_project(&fields.project_id, "対象プロジェクトが見つかりません。")?;
        let current = self.require_entry(
            &fields.project_id,
            &input.entry_id,
            "更新対象の機能が見つかりません。",
        )?;
        let settings = self.repository.get_settings()?;
        let analysis = preview_function_entry(
            fields.function_type,
            fields.det,
            fields.reference_count,
            &settings,
        )?;
        let updated_at = (self.now)();
        let updated = FunctionEntry {
            name: require_non_empty_text(&fields.name, "機能名")?,
            function_type: fields.function_type,
            det: fields.det,
            reference_count: fields.reference_count,
            difficulty: analysis.difficulty,
            function_points: analysis.function_points,
            note: fields.note.trim().to_string(),
            updated_at: updated_at.clone(),
            ..current
        };

        self.repository.transaction(|| {
            self.repository.update_function_entry(&updated)?;
            self.repository
                .update_project_timestamp(&project.id, &updated_at)
        })?;

        self.detail(
            ProjectRecord {
                updated_at,
                ..project
            },
            &settings,
        )
    }

    pub fn delete_function_entry(&self, input: &DeleteFunctionEntryInput) -> Result<ProjectDetail> {
        let project =
            self.require_project(&input.project_id, "対象プロジェクトが見つかりません。")?;
        self.require_entry(
            &input.project_id,
            &input.entry_id,
            "削除対象の機能が見つかりません。",
        )?;
        let updated_at = (self.now)();

        self.repository.transaction(|| {
            self.repository.delete_function_entry(&input.entry_id)?;
            self.repository
                .update_project_timestamp(&project.id, &updated_at)
        })?;

        let settings = self.repository.get_settings()?;
        self.detail(
            ProjectRecord {
                updated_at,
                ..project
            },
            &settings,
        )
    }

    pub fn update_project_productivity(
        &self,
        input: &UpdateProjectProductivityInput,
    ) -> Result<ProjectDetail> {
        let project =
            self.require_project(&input.project_id, "対象プロジェクトが見つかりません。")?;
        let productivity = require_productivity(input.productivity)?;
        let updated_at = (self.now)();

        self.repository
            .set_project_productivity(&project.id, productivity, &updated_at)?;

        let settings = self.repository.get_settings()?;
        self.detail(
            ProjectRecord {
                updated_at,
                productivity: Some(productivity),
                ..project
            },
            &settings,
        )
    }

    pub fn get_settings(&self) -> Result<StudioSettings> {
        self.repository.get_settings()
    }

    pub fn update_settings(&self, input: &UpdateSettingsInput) -> Result<StudioSettings> {
        if let Some(value) = input.default_productivity {
            self.repository
                .set_default_productivity(require_productivity(value)?)?;
        }
        self.repository.get_settings()
    }
}

#[cfg(test)]
mod tests {
    use std::cell::{Cell, RefCell};
    use std::collections::VecDeque;

    use super::*;
    use crate::domain::fp::{
        ComplexityLevel, DifficultyRule, ProjectTotals, WeightRow, WeightTable,
    };

    const NOW: &str = "2026-01-01T00:00:00.000Z";
    const PAST: &str = "2025-12-31T00:00:00.000Z";
    const FIRST_UUID: &str = "11111111-1111-4111-8111-111111111111";
    const SECOND_UUID: &str = "22222222-2222-4222-8222-222222222222";
    const PRODUCTIVITY_ERROR: &str = "生産性は0より大きい数値で入力してください。";

    fn project() -> ProjectRecord {
        ProjectRecord {
            id: "project-1".into(),
            name: "案件A".into(),
            description: String::new(),
            created_at: PAST.into(),
            updated_at: PAST.into(),
            productivity: Some(1.0),
        }
    }

    fn entry() -> FunctionEntry {
        FunctionEntry {
            id: "entry-1".into(),
            project_id: "project-1".into(),
            name: "顧客登録".into(),
            function_type: FunctionType::EI,
            det: 5.0,
            reference_count: 2.0,
            difficulty: ComplexityLevel::Average,
            function_points: 4.0,
            note: String::new(),
            created_at: PAST.into(),
            updated_at: PAST.into(),
        }
    }

    fn create_input() -> CreateFunctionEntryInput {
        CreateFunctionEntryInput {
            project_id: "project-1".into(),
            name: "顧客登録".into(),
            function_type: FunctionType::EI,
            det: 5.0,
            reference_count: 2.0,
            note: String::new(),
        }
    }

    fn update_input(fields: CreateFunctionEntryInput) -> UpdateFunctionEntryInput {
        UpdateFunctionEntryInput {
            entry_id: "entry-1".into(),
            fields,
        }
    }

    fn delete_input() -> DeleteFunctionEntryInput {
        DeleteFunctionEntryInput {
            project_id: "project-1".into(),
            entry_id: "entry-1".into(),
        }
    }

    fn settings(default_productivity: f64) -> StudioSettings {
        StudioSettings {
            default_productivity,
            ..StudioSettings::default()
        }
    }

    /// EI だけを書き換えた設定。DET=4・FTR=1 は標準値なら Low（3 FP）だが、この設定では High（60 FP）。
    fn custom_ei_settings() -> StudioSettings {
        let mut custom = StudioSettings::default();
        custom.difficulty_rules[0] = DifficultyRule {
            function_type: FunctionType::EI,
            det: [1.0, 2.0],
            reference: [0.0, 0.0],
        };
        custom.weight_table = WeightTable {
            ei: WeightRow {
                low: 30.0,
                average: 40.0,
                high: 60.0,
            },
            ..custom.weight_table
        };
        custom
    }

    #[derive(Debug, Clone, PartialEq)]
    enum Write {
        CreateProject(ProjectRecord),
        UpdateProjectTimestamp(String, String),
        RenameProject(String, String, String),
        SetProjectProductivity(String, f64, String),
        SetDefaultProductivity(f64),
        DeleteProject(String),
        CreateFunctionEntry(FunctionEntry),
        UpdateFunctionEntry(FunctionEntry),
        DeleteFunctionEntry(String),
    }

    struct FakeRepository {
        project: Option<ProjectRecord>,
        projects: Vec<ProjectRecord>,
        entries: Vec<FunctionEntry>,
        /// 先頭から1回ずつ返す。尽きたら `entries` を返す。
        entry_responses: RefCell<VecDeque<Vec<FunctionEntry>>>,
        settings: StudioSettings,
        /// (書き込み, トランザクション内で呼ばれたか)
        writes: RefCell<Vec<(Write, bool)>>,
        depth: Cell<u32>,
        transactions: Cell<u32>,
    }

    impl Default for FakeRepository {
        fn default() -> Self {
            Self {
                project: Some(project()),
                projects: Vec::new(),
                entries: Vec::new(),
                entry_responses: RefCell::default(),
                settings: StudioSettings::default(),
                writes: RefCell::default(),
                depth: Cell::new(0),
                transactions: Cell::new(0),
            }
        }
    }

    impl FakeRepository {
        fn with_entries(entries: Vec<FunctionEntry>) -> Self {
            Self {
                entries,
                ..Self::default()
            }
        }

        fn without_project() -> Self {
            Self {
                project: None,
                ..Self::default()
            }
        }

        fn respond_entries(self, responses: Vec<Vec<FunctionEntry>>) -> Self {
            self.entry_responses.borrow_mut().extend(responses);
            self
        }

        fn record(&self, write: Write) -> Result<()> {
            self.writes.borrow_mut().push((write, self.depth.get() > 0));
            Ok(())
        }

        fn writes(&self) -> Vec<Write> {
            self.writes
                .borrow()
                .iter()
                .map(|(write, _)| write.clone())
                .collect()
        }
    }

    impl StudioRepository for &FakeRepository {
        fn list_projects(&self) -> Result<Vec<ProjectRecord>> {
            Ok(self.projects.clone())
        }
        fn get_project(&self, _: &str) -> Result<Option<ProjectRecord>> {
            Ok(self.project.clone())
        }
        fn create_project(&self, project: &ProjectRecord) -> Result<()> {
            self.record(Write::CreateProject(project.clone()))
        }
        fn update_project_timestamp(&self, id: &str, at: &str) -> Result<()> {
            self.record(Write::UpdateProjectTimestamp(id.into(), at.into()))
        }
        fn rename_project(&self, id: &str, name: &str, at: &str) -> Result<()> {
            self.record(Write::RenameProject(id.into(), name.into(), at.into()))
        }
        fn set_project_productivity(&self, id: &str, value: f64, at: &str) -> Result<()> {
            self.record(Write::SetProjectProductivity(id.into(), value, at.into()))
        }
        fn delete_project(&self, id: &str) -> Result<()> {
            self.record(Write::DeleteProject(id.into()))
        }
        fn list_function_entries(&self, _: &str) -> Result<Vec<FunctionEntry>> {
            Ok(self
                .entry_responses
                .borrow_mut()
                .pop_front()
                .unwrap_or_else(|| self.entries.clone()))
        }
        fn create_function_entry(&self, entry: &FunctionEntry) -> Result<()> {
            self.record(Write::CreateFunctionEntry(entry.clone()))
        }
        fn update_function_entry(&self, entry: &FunctionEntry) -> Result<()> {
            self.record(Write::UpdateFunctionEntry(entry.clone()))
        }
        fn delete_function_entry(&self, id: &str) -> Result<()> {
            self.record(Write::DeleteFunctionEntry(id.into()))
        }
        fn get_settings(&self) -> Result<StudioSettings> {
            Ok(self.settings.clone())
        }
        fn set_default_productivity(&self, value: f64) -> Result<()> {
            self.record(Write::SetDefaultProductivity(value))
        }
        fn transaction<T>(&self, work: impl FnOnce() -> Result<T>) -> Result<T> {
            self.transactions.set(self.transactions.get() + 1);
            self.depth.set(self.depth.get() + 1);
            let result = work();
            self.depth.set(self.depth.get() - 1);
            result
        }
    }

    fn service(repository: &FakeRepository) -> StudioService<&FakeRepository> {
        let issued = Cell::new(0);
        StudioService::with_sources(
            repository,
            || NOW.into(),
            move || {
                let index = issued.replace(issued.get() + 1);
                [FIRST_UUID, SECOND_UUID][index].into()
            },
        )
    }

    fn assert_rejected<T: std::fmt::Debug>(
        repository: &FakeRepository,
        result: Result<T>,
        message: &str,
    ) {
        assert_eq!(result.unwrap_err().message(), message);
        assert_eq!(repository.writes(), []);
    }

    fn invalid_entry_inputs() -> Vec<(CreateFunctionEntryInput, &'static str)> {
        const NAME: &str = "機能名は必須です。";
        const DET: &str = "DETは1以上の整数で入力してください。";
        const REFERENCE: &str = "FTR/RETは0以上の整数で入力してください。";
        let with_name = |name: &str| CreateFunctionEntryInput {
            name: name.into(),
            ..create_input()
        };
        let with_det = |det| CreateFunctionEntryInput {
            det,
            ..create_input()
        };
        let with_reference = |reference_count| CreateFunctionEntryInput {
            reference_count,
            ..create_input()
        };
        vec![
            (with_name(""), NAME),
            (with_name("   "), NAME),
            (with_det(0.0), DET),
            (with_det(-1.0), DET),
            (with_det(1.5), DET),
            (with_reference(-1.0), REFERENCE),
            (with_reference(0.5), REFERENCE),
        ]
    }

    const INVALID_PRODUCTIVITIES: [f64; 5] = [0.0, -1.0, f64::NAN, f64::INFINITY, 0.004];
    const PRODUCTIVITY_ROUNDING_CASES: [(f64, f64); 5] = [
        (2.456, 2.46),
        (1.234, 1.23),
        (0.005, 0.01),
        (0.006, 0.01),
        (1.005, 1.01),
    ];

    fn totals(detail: &ProjectDetail) -> ProjectTotals {
        detail.summary.totals
    }

    fn expected_totals(count: usize, points: f64, effort: f64) -> ProjectTotals {
        ProjectTotals {
            function_count: count,
            total_function_points: points,
            estimated_effort_days: effort,
        }
    }

    mod プロジェクトの一覧と詳細 {
        use super::*;

        #[test]
        fn 個別の生産性で集計した一覧を返す() {
            let record = ProjectRecord {
                description: "説明".into(),
                productivity: Some(1.5),
                ..project()
            };
            let repository = FakeRepository {
                projects: vec![record.clone()],
                entries: vec![entry()],
                settings: settings(3.0),
                ..Default::default()
            };

            assert_eq!(
                service(&repository).list_projects().unwrap(),
                [build_project_summary(record, 1.5, &[entry()])]
            );
        }

        #[test]
        fn 生産性が非数の一覧はデフォルト生産性で集計する() {
            let repository = FakeRepository {
                projects: vec![ProjectRecord {
                    productivity: Some(f64::NAN),
                    ..project()
                }],
                entries: vec![entry()],
                settings: settings(3.0),
                ..Default::default()
            };

            let list = service(&repository).list_projects().unwrap();

            assert_eq!(list[0].productivity, 3.0);
            assert_eq!(list[0].totals, expected_totals(1, 4.0, 12.0));
        }

        #[test]
        fn 存在しないプロジェクトは_none_を返す() {
            let repository = FakeRepository::without_project();
            assert_eq!(
                service(&repository).get_project_detail("missing").unwrap(),
                None
            );
        }

        #[test]
        fn 生産性が非数の詳細はデフォルト生産性で集計する() {
            let repository = FakeRepository {
                project: Some(ProjectRecord {
                    productivity: Some(f64::NAN),
                    ..project()
                }),
                entries: vec![entry()],
                settings: settings(2.5),
                ..Default::default()
            };

            let detail = service(&repository)
                .get_project_detail("project-1")
                .unwrap()
                .unwrap();

            assert_eq!(detail.summary.productivity, 2.5);
            assert_eq!(totals(&detail), expected_totals(1, 4.0, 10.0));
            assert_eq!(detail.entries, [entry()]);
        }
    }

    mod 新規作成 {
        use super::*;

        #[test]
        fn 空白を除去しその時点のデフォルト生産性で作成する() {
            let repository = FakeRepository::default();
            let created = ProjectRecord {
                id: FIRST_UUID.into(),
                name: "新規案件".into(),
                description: "説明".into(),
                created_at: NOW.into(),
                updated_at: NOW.into(),
                productivity: Some(1.25),
            };

            let detail = service(&repository)
                .create_project(&CreateProjectInput {
                    name: "  新規案件  ".into(),
                    description: "  説明  ".into(),
                })
                .unwrap();

            assert_eq!(
                detail,
                ProjectDetail {
                    summary: build_project_summary(created.clone(), 1.25, &[]),
                    entries: vec![],
                }
            );
            assert_eq!(repository.writes(), [Write::CreateProject(created)]);
        }

        #[test]
        fn プロジェクト名が空なら何も保存しない() {
            for name in ["", "   "] {
                let repository = FakeRepository::default();
                let result = service(&repository).create_project(&CreateProjectInput {
                    name: name.into(),
                    description: String::new(),
                });
                assert_rejected(&repository, result, "プロジェクト名は必須です。");
            }
        }
    }

    mod 複製 {
        use super::*;

        fn input() -> DuplicateProjectInput {
            DuplicateProjectInput {
                project_id: "project-1".into(),
            }
        }

        #[test]
        fn 名前にコピーを付け説明と生産性を引き継ぐ() {
            let repository = FakeRepository {
                project: Some(ProjectRecord {
                    description: "説明".into(),
                    productivity: Some(1.5),
                    ..project()
                }),
                settings: settings(3.0),
                ..Default::default()
            };

            let result = service(&repository).duplicate_project(&input()).unwrap();

            assert_eq!(result.summary.id, FIRST_UUID);
            assert_eq!(result.summary.name, "案件A コピー");
            assert_eq!(result.summary.description, "説明");
            assert_eq!(result.summary.productivity, 1.5);
            assert_eq!(
                repository.writes(),
                [Write::CreateProject(ProjectRecord {
                    id: FIRST_UUID.into(),
                    name: "案件A コピー".into(),
                    description: "説明".into(),
                    created_at: NOW.into(),
                    updated_at: NOW.into(),
                    productivity: Some(1.5),
                })]
            );
        }

        #[test]
        fn 元の機能をすべて新しい_id_でコピーする() {
            let copied = FunctionEntry {
                id: SECOND_UUID.into(),
                project_id: FIRST_UUID.into(),
                created_at: NOW.into(),
                updated_at: NOW.into(),
                ..entry()
            };
            let repository = FakeRepository::default()
                .respond_entries(vec![vec![entry()], vec![copied.clone()]]);

            let result = service(&repository).duplicate_project(&input()).unwrap();

            assert_eq!(repository.writes()[1], Write::CreateFunctionEntry(copied));
            assert_eq!(result.entries.len(), 1);
            assert_eq!(result.entries[0].name, "顧客登録");
        }

        #[test]
        fn 複製元の生産性が未設定ならデフォルト生産性にする() {
            let repository = FakeRepository {
                project: Some(ProjectRecord {
                    productivity: None,
                    ..project()
                }),
                settings: settings(2.5),
                ..Default::default()
            };

            service(&repository).duplicate_project(&input()).unwrap();

            let Write::CreateProject(created) = &repository.writes()[0] else {
                panic!("プロジェクトが作成されていません");
            };
            assert_eq!(created.productivity, Some(2.5));
        }

        #[test]
        fn 複製元が存在しなければ何も保存しない() {
            let repository = FakeRepository::without_project();
            let result = service(&repository).duplicate_project(&input());
            assert_rejected(
                &repository,
                result,
                "複製対象のプロジェクトが見つかりません。",
            );
        }
    }

    mod 名前変更と削除 {
        use super::*;

        fn rename(name: &str) -> RenameProjectInput {
            RenameProjectInput {
                project_id: "project-1".into(),
                name: name.into(),
            }
        }

        #[test]
        fn 空白を除去して変更し更新日時を更新する() {
            let repository = FakeRepository::default();

            let result = service(&repository)
                .rename_project(&rename("  新名称  "))
                .unwrap();

            assert_eq!(result.summary.name, "新名称");
            assert_eq!(result.summary.updated_at, NOW);
            assert_eq!(
                repository.writes(),
                [Write::RenameProject(
                    "project-1".into(),
                    "新名称".into(),
                    NOW.into()
                )]
            );
        }

        #[test]
        fn プロジェクト名が空なら何も保存しない() {
            for name in ["", "   "] {
                let repository = FakeRepository::default();
                let result = service(&repository).rename_project(&rename(name));
                assert_rejected(&repository, result, "プロジェクト名は必須です。");
            }
        }

        #[test]
        fn 名前変更の対象が存在しなければ何も保存しない() {
            let repository = FakeRepository::without_project();
            let result = service(&repository).rename_project(&rename("新名称"));
            assert_rejected(&repository, result, "対象プロジェクトが見つかりません。");
        }

        #[test]
        fn 存在するプロジェクトを削除する() {
            let repository = FakeRepository::default();
            service(&repository).delete_project("project-1").unwrap();
            assert_eq!(
                repository.writes(),
                [Write::DeleteProject("project-1".into())]
            );
        }

        #[test]
        fn 削除対象が存在しなければ何も削除しない() {
            let repository = FakeRepository::without_project();
            let result = service(&repository).delete_project("missing");
            assert_rejected(
                &repository,
                result,
                "削除対象のプロジェクトが見つかりません。",
            );
        }
    }

    mod 機能の追加 {
        use super::*;

        #[test]
        fn 判定して保存し更新日時を更新した詳細を返す() {
            let stored = FunctionEntry {
                id: FIRST_UUID.into(),
                note: "メモ".into(),
                created_at: NOW.into(),
                updated_at: NOW.into(),
                ..entry()
            };
            let repository = FakeRepository {
                project: Some(ProjectRecord {
                    productivity: Some(2.0),
                    ..project()
                }),
                entries: vec![stored.clone()],
                ..Default::default()
            };

            let detail = service(&repository)
                .create_function_entry(&CreateFunctionEntryInput {
                    name: "  顧客登録  ".into(),
                    note: "  メモ  ".into(),
                    ..create_input()
                })
                .unwrap();

            assert_eq!(detail.summary.updated_at, NOW);
            assert_eq!(totals(&detail), expected_totals(1, 4.0, 8.0));
            assert_eq!(detail.entries, std::slice::from_ref(&stored));
            assert_eq!(
                repository.writes(),
                [
                    Write::CreateFunctionEntry(stored),
                    Write::UpdateProjectTimestamp("project-1".into(), NOW.into())
                ]
            );
        }

        #[test]
        fn 設定の難易度ルールと重みで判定する() {
            let repository = FakeRepository {
                settings: custom_ei_settings(),
                ..Default::default()
            };

            service(&repository)
                .create_function_entry(&CreateFunctionEntryInput {
                    det: 4.0,
                    reference_count: 1.0,
                    ..create_input()
                })
                .unwrap();

            let Write::CreateFunctionEntry(saved) = &repository.writes()[0] else {
                panic!("機能が作成されていません");
            };
            assert_eq!(saved.difficulty, ComplexityLevel::High);
            assert_eq!(saved.function_points, 60.0);
        }

        #[test]
        fn 最小入力を受け付ける() {
            let repository = FakeRepository::default();

            service(&repository)
                .create_function_entry(&CreateFunctionEntryInput {
                    det: 1.0,
                    reference_count: 0.0,
                    ..create_input()
                })
                .unwrap();

            let Write::CreateFunctionEntry(saved) = &repository.writes()[0] else {
                panic!("機能が作成されていません");
            };
            assert_eq!(saved.difficulty, ComplexityLevel::Low);
            assert_eq!(saved.function_points, 3.0);
        }

        #[test]
        fn プロジェクトが存在しなければ何も保存しない() {
            let repository = FakeRepository::without_project();
            let result = service(&repository).create_function_entry(&create_input());
            assert_rejected(&repository, result, "対象プロジェクトが見つかりません。");
        }

        #[test]
        fn 不正な入力は何も保存せず固有のエラーにする() {
            for (input, message) in invalid_entry_inputs() {
                let repository = FakeRepository::default();
                let result = service(&repository).create_function_entry(&input);
                assert_rejected(&repository, result, message);
            }
        }
    }

    mod 機能の編集 {
        use super::*;

        fn current() -> FunctionEntry {
            FunctionEntry {
                name: "旧機能".into(),
                det: 4.0,
                reference_count: 1.0,
                difficulty: ComplexityLevel::Low,
                function_points: 3.0,
                ..entry()
            }
        }

        #[test]
        fn 再計算して保存し更新日時を更新した詳細を返す() {
            let updated = FunctionEntry {
                name: "更新後".into(),
                function_type: FunctionType::EO,
                det: 20.0,
                reference_count: 4.0,
                difficulty: ComplexityLevel::High,
                function_points: 7.0,
                note: "更新".into(),
                updated_at: NOW.into(),
                ..entry()
            };
            let repository = FakeRepository::default()
                .respond_entries(vec![vec![current()], vec![updated.clone()]]);

            let detail = service(&repository)
                .update_function_entry(&update_input(CreateFunctionEntryInput {
                    name: "  更新後  ".into(),
                    function_type: FunctionType::EO,
                    det: 20.0,
                    reference_count: 4.0,
                    note: "  更新  ".into(),
                    ..create_input()
                }))
                .unwrap();

            assert_eq!(detail.summary.updated_at, NOW);
            assert_eq!(totals(&detail), expected_totals(1, 7.0, 7.0));
            assert_eq!(detail.entries, std::slice::from_ref(&updated));
            // 作成日時は変えない
            assert_eq!(
                repository.writes(),
                [
                    Write::UpdateFunctionEntry(updated),
                    Write::UpdateProjectTimestamp("project-1".into(), NOW.into())
                ]
            );
        }

        #[test]
        fn 設定の難易度ルールと重みで再計算する() {
            let repository = FakeRepository {
                entries: vec![current()],
                settings: custom_ei_settings(),
                ..Default::default()
            };

            service(&repository)
                .update_function_entry(&update_input(CreateFunctionEntryInput {
                    det: 4.0,
                    reference_count: 1.0,
                    ..create_input()
                }))
                .unwrap();

            let Write::UpdateFunctionEntry(saved) = &repository.writes()[0] else {
                panic!("機能が更新されていません");
            };
            assert_eq!(saved.difficulty, ComplexityLevel::High);
            assert_eq!(saved.function_points, 60.0);
        }

        #[test]
        fn 最小入力を受け付ける() {
            let repository = FakeRepository::with_entries(vec![current()]);

            service(&repository)
                .update_function_entry(&update_input(CreateFunctionEntryInput {
                    det: 1.0,
                    reference_count: 0.0,
                    ..create_input()
                }))
                .unwrap();

            let Write::UpdateFunctionEntry(saved) = &repository.writes()[0] else {
                panic!("機能が更新されていません");
            };
            assert_eq!(saved.difficulty, ComplexityLevel::Low);
            assert_eq!(saved.function_points, 3.0);
        }

        #[test]
        fn プロジェクトが存在しなければ何も保存しない() {
            let repository = FakeRepository {
                project: None,
                entries: vec![current()],
                ..Default::default()
            };
            let result = service(&repository).update_function_entry(&update_input(create_input()));
            assert_rejected(&repository, result, "対象プロジェクトが見つかりません。");
        }

        #[test]
        fn 対象の機能が無ければ何も保存しない() {
            let another = FunctionEntry {
                id: "another-entry".into(),
                ..entry()
            };
            for entries in [vec![], vec![another]] {
                let repository = FakeRepository::with_entries(entries);
                let result =
                    service(&repository).update_function_entry(&update_input(create_input()));
                assert_rejected(&repository, result, "更新対象の機能が見つかりません。");
            }
        }

        #[test]
        fn 不正な入力は何も保存せず固有のエラーにする() {
            for (input, message) in invalid_entry_inputs() {
                let repository = FakeRepository::with_entries(vec![current()]);
                let result = service(&repository).update_function_entry(&update_input(input));
                assert_rejected(&repository, result, message);
            }
        }
    }

    mod 機能の削除 {
        use super::*;

        #[test]
        fn 削除して更新日時を更新し集計し直す() {
            let repository = FakeRepository::default().respond_entries(vec![vec![entry()], vec![]]);

            let detail = service(&repository)
                .delete_function_entry(&delete_input())
                .unwrap();

            assert_eq!(detail.summary.updated_at, NOW);
            assert_eq!(totals(&detail), expected_totals(0, 0.0, 0.0));
            assert!(detail.entries.is_empty());
            assert_eq!(
                repository.writes(),
                [
                    Write::DeleteFunctionEntry("entry-1".into()),
                    Write::UpdateProjectTimestamp("project-1".into(), NOW.into())
                ]
            );
        }

        #[test]
        fn プロジェクトが存在しなければ何も削除しない() {
            let repository = FakeRepository {
                project: None,
                entries: vec![entry()],
                ..Default::default()
            };
            let result = service(&repository).delete_function_entry(&delete_input());
            assert_rejected(&repository, result, "対象プロジェクトが見つかりません。");
        }

        #[test]
        fn 対象の機能が無ければ何も削除しない() {
            let another = FunctionEntry {
                id: "another-entry".into(),
                ..entry()
            };
            for entries in [vec![], vec![another]] {
                let repository = FakeRepository::with_entries(entries);
                let result = service(&repository).delete_function_entry(&delete_input());
                assert_rejected(&repository, result, "削除対象の機能が見つかりません。");
            }
        }
    }

    mod プロジェクト生産性の保存 {
        use super::*;

        fn input(productivity: f64) -> UpdateProjectProductivityInput {
            UpdateProjectProductivityInput {
                project_id: "project-1".into(),
                productivity,
            }
        }

        #[test]
        fn 丸めた値を保存しその値で集計する() {
            let repository = FakeRepository::default();

            let detail = service(&repository)
                .update_project_productivity(&input(2.456))
                .unwrap();

            assert_eq!(detail.summary.productivity, 2.46);
            assert_eq!(detail.summary.updated_at, NOW);
        }

        #[test]
        fn 小数第3位を四捨五入して保存する() {
            for (value, expected) in PRODUCTIVITY_ROUNDING_CASES {
                let repository = FakeRepository::default();
                service(&repository)
                    .update_project_productivity(&input(value))
                    .unwrap();
                assert_eq!(
                    repository.writes(),
                    [Write::SetProjectProductivity(
                        "project-1".into(),
                        expected,
                        NOW.into()
                    )]
                );
            }
        }

        #[test]
        fn 無効な値は保存しない() {
            for value in INVALID_PRODUCTIVITIES {
                let repository = FakeRepository::default();
                let result = service(&repository).update_project_productivity(&input(value));
                assert_rejected(&repository, result, PRODUCTIVITY_ERROR);
            }
        }

        #[test]
        fn プロジェクトが存在しなければ何も保存しない() {
            let repository = FakeRepository::without_project();
            let result = service(&repository).update_project_productivity(&input(1.5));
            assert_rejected(&repository, result, "対象プロジェクトが見つかりません。");
        }
    }

    mod デフォルト生産性の保存 {
        use super::*;

        fn input(value: f64) -> UpdateSettingsInput {
            UpdateSettingsInput {
                default_productivity: Some(value),
            }
        }

        #[test]
        fn 現在の設定を取得できる() {
            let repository = FakeRepository {
                settings: settings(1.23),
                ..Default::default()
            };
            assert_eq!(service(&repository).get_settings().unwrap(), settings(1.23));
        }

        #[test]
        fn 保存後の設定を返す() {
            let repository = FakeRepository {
                settings: settings(1.23),
                ..Default::default()
            };
            assert_eq!(
                service(&repository).update_settings(&input(1.234)).unwrap(),
                settings(1.23)
            );
        }

        #[test]
        fn 小数第3位を四捨五入して保存する() {
            for (value, expected) in PRODUCTIVITY_ROUNDING_CASES {
                let repository = FakeRepository::default();
                service(&repository).update_settings(&input(value)).unwrap();
                assert_eq!(
                    repository.writes(),
                    [Write::SetDefaultProductivity(expected)]
                );
            }
        }

        #[test]
        fn 無効な値は保存しない() {
            for value in INVALID_PRODUCTIVITIES {
                let repository = FakeRepository::default();
                let result = service(&repository).update_settings(&input(value));
                assert_rejected(&repository, result, PRODUCTIVITY_ERROR);
            }
        }

        #[test]
        fn 指定が無いときは何も保存せず現在の設定を返す() {
            let repository = FakeRepository {
                settings: settings(1.5),
                ..Default::default()
            };

            let result = service(&repository)
                .update_settings(&UpdateSettingsInput::default())
                .unwrap();

            assert_eq!(result.default_productivity, 1.5);
            assert_eq!(repository.writes(), []);
        }
    }

    mod トランザクション境界 {
        use super::*;

        fn assert_single_transaction(
            expected_writes: usize,
            run: impl FnOnce(&StudioService<&FakeRepository>) -> Result<ProjectDetail>,
        ) {
            let repository = FakeRepository::with_entries(vec![entry()]);
            run(&service(&repository)).unwrap();

            assert_eq!(repository.transactions.get(), 1);
            let writes = repository.writes.borrow();
            assert_eq!(writes.len(), expected_writes);
            assert!(writes.iter().all(|(_, inside)| *inside));
        }

        #[test]
        fn 複製はプロジェクトと全機能の作成をまとめる() {
            assert_single_transaction(2, |service| {
                service.duplicate_project(&DuplicateProjectInput {
                    project_id: "project-1".into(),
                })
            });
        }

        #[test]
        fn 機能の追加は作成と更新日時の更新をまとめる() {
            assert_single_transaction(2, |service| service.create_function_entry(&create_input()));
        }

        #[test]
        fn 機能の編集は更新と更新日時の更新をまとめる() {
            assert_single_transaction(2, |service| {
                service.update_function_entry(&update_input(create_input()))
            });
        }

        #[test]
        fn 機能の削除は削除と更新日時の更新をまとめる() {
            assert_single_transaction(2, |service| service.delete_function_entry(&delete_input()));
        }
    }
}

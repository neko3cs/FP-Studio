//! アプリ全体の状態と操作。画面の組み立ては `views` が受け持つ。

use std::sync::Arc;
use std::time::Duration;

use fp_studio_core::database::watcher::{DataVersionWatcher, POLL_INTERVAL};
use fp_studio_core::domain::fp::{
    AnalyzeOptions, CreateFunctionEntryInput, CreateProjectInput, DeleteFunctionEntryInput,
    DuplicateProjectInput, FUNCTION_TYPES, FunctionEntry, FunctionPointAnalysis, FunctionType,
    ProjectDetail, ProjectSummary, RenameProjectInput, StudioSettings, UpdateFunctionEntryInput,
    UpdateProjectProductivityInput, UpdateSettingsInput, parse_number,
};
use fp_studio_core::domain::{Result, StudioError};
use fp_studio_core::export::{build_project_workbook, default_export_file_name};
use fp_studio_core::services::{SqliteStudioService, Studio};
use fp_studio_core::update::{UpdateManager, UpdateState, UpdateStatus};
use futures::StreamExt;
use futures::channel::mpsc;
use gpui::{AppContext, Context, Entity, Pixels, Point, Subscription, Window};
use gpui_fluentui::{InputEvent, SelectEvent, SelectOption, SelectState, TextInputState, set_mode};

use crate::forms;
use crate::platform::{Services, theme_mode};
use crate::update::update_manager;

const REFRESH_RETRY_DELAY: Duration = Duration::from_millis(250);
const DEFAULT_DET: &str = "4";
const DEFAULT_REFERENCE_COUNT: &str = "1";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum View {
    Projects,
    Settings,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum HelpTopic {
    FunctionType,
    Det,
    Reference,
}

/// 開いているダイアログ。同時に開くのは1つ。
#[derive(Debug, Clone, PartialEq)]
pub enum Dialog {
    CreateProject,
    RenameProject { project_id: String },
    DeleteProject { project_id: String, name: String },
    Note { name: String, note: String },
    Help(HelpTopic),
}

pub struct ProjectMenu {
    pub project_id: String,
    pub position: Point<Pixels>,
}

pub struct Inputs {
    pub project_name: Entity<TextInputState>,
    pub project_description: Entity<TextInputState>,
    pub rename: Entity<TextInputState>,
    pub entry_name: Entity<TextInputState>,
    pub function_type: Entity<SelectState>,
    pub det: Entity<TextInputState>,
    pub reference_count: Entity<TextInputState>,
    pub note: Entity<TextInputState>,
    pub productivity: Entity<TextInputState>,
    pub default_productivity: Entity<TextInputState>,
}

impl Inputs {
    fn new(cx: &mut Context<FpStudio>) -> Self {
        fn line(cx: &mut Context<FpStudio>, placeholder: &'static str) -> Entity<TextInputState> {
            cx.new(|cx| TextInputState::new(cx).placeholder(placeholder))
        }
        fn area(cx: &mut Context<FpStudio>, placeholder: &'static str) -> Entity<TextInputState> {
            cx.new(|cx| TextInputState::multiline(cx).placeholder(placeholder))
        }
        let options = FUNCTION_TYPES
            .iter()
            .map(|item| SelectOption::new(item.as_str(), item.as_str()))
            .collect();
        Self {
            project_name: line(cx, "例: 販売管理システム刷新"),
            project_description: area(cx, "対象業務や前提条件をひとことメモ"),
            rename: line(cx, ""),
            entry_name: line(cx, "例: 顧客登録、売上照会"),
            function_type: cx
                .new(|cx| SelectState::new(options, cx).default_value(FunctionType::EI.as_str())),
            det: cx.new(|cx| TextInputState::new(cx).default_value(DEFAULT_DET)),
            reference_count: cx
                .new(|cx| TextInputState::new(cx).default_value(DEFAULT_REFERENCE_COUNT)),
            note: area(cx, "判断根拠や対象画面などをメモ"),
            productivity: line(cx, ""),
            default_productivity: line(cx, ""),
        }
    }

    fn text_inputs(&self) -> [&Entity<TextInputState>; 9] {
        [
            &self.project_name,
            &self.project_description,
            &self.rename,
            &self.entry_name,
            &self.det,
            &self.reference_count,
            &self.note,
            &self.productivity,
            &self.default_productivity,
        ]
    }
}

/// DB から一度の読み取りで取得した画面の内容。
struct Snapshot {
    projects: Vec<ProjectSummary>,
    settings: StudioSettings,
    selected: Option<ProjectDetail>,
}

/// `preferred` があればそのプロジェクトを、無ければ先頭を選んで読み込む。
fn load_snapshot(service: &SqliteStudioService<'_>, preferred: Option<&str>) -> Result<Snapshot> {
    let projects = service.list_projects()?;
    let selected_id = preferred
        .filter(|id| projects.iter().any(|project| project.id == *id))
        .or_else(|| projects.first().map(|project| project.id.as_str()));
    let selected = match selected_id {
        Some(id) => service.get_project_detail(id)?,
        None => None,
    };
    Ok(Snapshot {
        settings: service.get_settings()?,
        projects,
        selected,
    })
}

pub struct FpStudio {
    studio: Studio,
    services: Services,
    pub inputs: Inputs,

    pub view: View,
    pub nav_open: bool,
    pub projects: Vec<ProjectSummary>,
    pub selected: Option<ProjectDetail>,
    pub settings: StudioSettings,

    pub editing_entry_id: Option<String>,
    pub entry_form_collapsed: bool,
    pub productivity_open: bool,
    /// 保存済みの生産性の表示。入力がここから変わると保存できる。
    productivity_baseline: String,
    default_productivity_baseline: String,

    pub dialog: Option<Dialog>,
    pub menu: Option<ProjectMenu>,

    pub is_busy: bool,
    action_error: Option<String>,
    external_error: Option<String>,
    external_change_pending: bool,

    pub update_state: Option<UpdateState>,
    update_manager: Option<Arc<UpdateManager>>,
    watcher: Option<DataVersionWatcher>,
    _subscriptions: Vec<Subscription>,
}

impl FpStudio {
    pub fn new(
        studio: Studio,
        services: Services,
        _window: &mut Window,
        cx: &mut Context<Self>,
    ) -> Self {
        let inputs = Inputs::new(cx);
        // 入力のたびに、プレビューとボタンの可否を描き直す。
        let mut subscriptions: Vec<_> = inputs
            .text_inputs()
            .into_iter()
            .map(|input| cx.subscribe(input, |_, _, _: &InputEvent, cx| cx.notify()))
            .collect();
        subscriptions.push(
            cx.subscribe(&inputs.function_type, |_, _, _: &SelectEvent, cx| {
                cx.notify()
            }),
        );

        let mut app = Self {
            studio,
            services,
            inputs,
            view: View::Projects,
            nav_open: false,
            projects: Vec::new(),
            selected: None,
            settings: StudioSettings::default(),
            editing_entry_id: None,
            entry_form_collapsed: false,
            productivity_open: false,
            productivity_baseline: String::new(),
            default_productivity_baseline: String::new(),
            dialog: None,
            menu: None,
            is_busy: false,
            action_error: None,
            external_error: None,
            external_change_pending: false,
            update_state: None,
            update_manager: None,
            watcher: None,
            _subscriptions: subscriptions,
        };
        match app.studio.read(|service| load_snapshot(service, None)) {
            Ok(snapshot) => {
                app.apply_snapshot(snapshot, cx);
                app.reset_default_productivity(cx);
            }
            Err(error) => app.action_error = Some(error.to_string()),
        }
        app
    }

    pub fn follow_system_appearance(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        set_mode(cx, theme_mode(window.appearance()));
        self._subscriptions
            .push(cx.observe_window_appearance(window, |_, window, cx| {
                set_mode(cx, theme_mode(window.appearance()));
            }));
    }

    /// CLI など他の接続のコミットを検知して再読込する。
    pub fn watch_external_changes(&mut self, cx: &mut Context<Self>) {
        let (sender, mut receiver) = mpsc::unbounded();
        let watcher =
            DataVersionWatcher::spawn(self.studio.connection(), POLL_INTERVAL, move || {
                // 受け手が閉じるのはアプリの終了時だけ。
                let _ = sender.unbounded_send(());
            });
        match watcher {
            Ok(watcher) => self.watcher = Some(watcher),
            Err(error) => self.external_error = Some(error.to_string()),
        }
        cx.spawn(async move |this, cx| {
            while receiver.next().await.is_some() {
                if this
                    .update(cx, |this, cx| this.external_data_changed(cx))
                    .is_err()
                {
                    break;
                }
            }
        })
        .detach();
    }

    pub fn start_update_check(&mut self, cx: &mut Context<Self>) {
        let (sender, mut receiver) = mpsc::unbounded();
        self.update_manager = Some(update_manager(sender));
        cx.spawn(async move |this, cx| {
            while let Some(state) = receiver.next().await {
                if this
                    .update(cx, |this, cx| this.set_update_state(state, cx))
                    .is_err()
                {
                    break;
                }
            }
        })
        .detach();
        self.check_for_updates(cx);
    }

    pub fn set_update_state(&mut self, state: UpdateState, cx: &mut Context<Self>) {
        self.update_state = (state.status != UpdateStatus::Idle).then_some(state);
        cx.notify();
    }

    pub fn check_for_updates(&mut self, cx: &mut Context<Self>) {
        if let Some(manager) = self.update_manager.clone() {
            cx.background_spawn(async move { manager.check_for_updates().await })
                .detach();
        }
    }

    pub fn install_update(&mut self) {
        if let Some(manager) = &self.update_manager {
            manager.install_update();
        }
    }

    pub fn open_release_page(&mut self, cx: &mut Context<Self>) {
        if let Some(Err(message)) = self
            .update_manager
            .as_ref()
            .map(|manager| manager.open_release_page())
        {
            self.action_error = Some(message);
            cx.notify();
        }
    }

    pub fn error_message(&self) -> Option<&str> {
        self.action_error
            .as_deref()
            .or(self.external_error.as_deref())
    }

    pub fn selected_id(&self) -> Option<&str> {
        self.selected
            .as_ref()
            .map(|project| project.summary.id.as_str())
    }

    fn value(input: &Entity<TextInputState>, cx: &Context<Self>) -> String {
        input.read(cx).value().to_string()
    }

    fn set_value(input: &Entity<TextInputState>, value: &str, cx: &mut Context<Self>) {
        input.update(cx, |input, cx| input.set_value(value, cx));
    }

    pub fn function_type(&self, cx: &Context<Self>) -> FunctionType {
        self.inputs
            .function_type
            .read(cx)
            .selected_value()
            .and_then(FunctionType::parse)
            .unwrap_or(FunctionType::EI)
    }

    pub fn preview(&self, cx: &Context<Self>) -> Option<FunctionPointAnalysis> {
        forms::preview(
            self.function_type(cx),
            self.inputs.det.read(cx).value(),
            self.inputs.reference_count.read(cx).value(),
            &self.settings,
        )
    }

    pub fn can_create_project(&self, cx: &Context<Self>) -> bool {
        !self.is_busy && !self.inputs.project_name.read(cx).value().trim().is_empty()
    }

    pub fn can_rename_project(&self, cx: &Context<Self>) -> bool {
        !self.is_busy && !self.inputs.rename.read(cx).value().trim().is_empty()
    }

    pub fn can_submit_entry(&self, cx: &Context<Self>) -> bool {
        !self.is_busy
            && !self.inputs.entry_name.read(cx).value().trim().is_empty()
            && self.preview(cx).is_some()
    }

    pub fn can_submit_productivity(&self, cx: &Context<Self>) -> bool {
        !self.is_busy
            && self.selected.is_some()
            && forms::can_submit_productivity(
                self.inputs.productivity.read(cx).value(),
                &self.productivity_baseline,
            )
    }

    pub fn can_submit_default_productivity(&self, cx: &Context<Self>) -> bool {
        !self.is_busy
            && forms::can_submit_productivity(
                self.inputs.default_productivity.read(cx).value(),
                &self.default_productivity_baseline,
            )
    }

    fn apply_snapshot(&mut self, snapshot: Snapshot, cx: &mut Context<Self>) {
        self.projects = snapshot.projects;
        self.settings = snapshot.settings;
        self.selected = snapshot.selected;
        self.reset_productivity(cx);
        cx.notify();
    }

    fn reset_productivity(&mut self, cx: &mut Context<Self>) {
        let value = self
            .selected
            .as_ref()
            .map_or(self.settings.default_productivity, |project| {
                project.summary.productivity
            });
        self.productivity_baseline = forms::format_productivity(value);
        Self::set_value(&self.inputs.productivity, &self.productivity_baseline, cx);
    }

    fn reset_default_productivity(&mut self, cx: &mut Context<Self>) {
        self.default_productivity_baseline =
            forms::format_productivity(self.settings.default_productivity);
        Self::set_value(
            &self.inputs.default_productivity,
            &self.default_productivity_baseline,
            cx,
        );
    }

    /// 外部の値を反映する。利用者が編集中の入力は残す。
    fn sync_draft(
        input: &Entity<TextInputState>,
        baseline: &mut String,
        value: f64,
        cx: &mut Context<Self>,
    ) {
        let formatted = forms::format_productivity(value);
        if input.read(cx).value() == baseline.as_str() {
            Self::set_value(input, &formatted, cx);
        }
        *baseline = formatted;
    }

    pub fn reset_entry_form(&mut self, cx: &mut Context<Self>) {
        self.editing_entry_id = None;
        Self::set_value(&self.inputs.entry_name, "", cx);
        Self::set_value(&self.inputs.det, DEFAULT_DET, cx);
        Self::set_value(&self.inputs.reference_count, DEFAULT_REFERENCE_COUNT, cx);
        Self::set_value(&self.inputs.note, "", cx);
        self.inputs.function_type.update(cx, |select, cx| {
            select.set_selected(Some(FunctionType::EI.as_str()), cx)
        });
        cx.notify();
    }

    /// プロジェクトと機能への操作は必ずここを通し、エラー表示を1か所にまとめる。
    fn run_action(
        &mut self,
        cx: &mut Context<Self>,
        action: impl FnOnce(&mut Self, &mut Context<Self>) -> Result<()>,
    ) {
        if self.is_busy {
            return;
        }
        self.action_error = None;
        if let Err(error) = action(self, cx) {
            self.action_error = Some(error.to_string());
        }
        cx.notify();
    }

    /// 書き込んだあと、`preferred` を選んだ状態に読み直す。
    fn reload(&mut self, preferred: Option<&str>, cx: &mut Context<Self>) -> Result<()> {
        let snapshot = self
            .studio
            .read(|service| load_snapshot(service, preferred))?;
        self.apply_snapshot(snapshot, cx);
        Ok(())
    }

    pub fn show_view(&mut self, view: View, cx: &mut Context<Self>) {
        self.view = view;
        self.menu = None;
        cx.notify();
    }

    pub fn open_dialog(&mut self, dialog: Dialog, cx: &mut Context<Self>) {
        self.menu = None;
        self.dialog = Some(dialog);
        cx.notify();
    }

    pub fn open_rename_dialog(&mut self, project_id: &str, cx: &mut Context<Self>) {
        let Some(project) = self.projects.iter().find(|item| item.id == project_id) else {
            return;
        };
        let name = project.name.clone();
        Self::set_value(&self.inputs.rename, &name, cx);
        self.open_dialog(
            Dialog::RenameProject {
                project_id: project_id.to_string(),
            },
            cx,
        );
    }

    pub fn close_dialog(&mut self, cx: &mut Context<Self>) {
        self.dialog = None;
        cx.notify();
    }

    pub fn create_project(&mut self, cx: &mut Context<Self>) {
        if !self.can_create_project(cx) {
            return;
        }
        let input = CreateProjectInput {
            name: Self::value(&self.inputs.project_name, cx),
            description: Self::value(&self.inputs.project_description, cx),
        };
        self.dialog = None;
        self.run_action(cx, |this, cx| {
            let detail = this
                .studio
                .write(|service| service.create_project(&input))?;
            Self::set_value(&this.inputs.project_name, "", cx);
            Self::set_value(&this.inputs.project_description, "", cx);
            this.reset_entry_form(cx);
            this.reload(Some(&detail.summary.id), cx)
        });
    }

    pub fn select_project(&mut self, project_id: &str, cx: &mut Context<Self>) {
        self.run_action(cx, |this, cx| {
            this.reset_entry_form(cx);
            this.reload(Some(project_id), cx)
        });
    }

    pub fn duplicate_project(&mut self, project_id: &str, cx: &mut Context<Self>) {
        let input = DuplicateProjectInput {
            project_id: project_id.to_string(),
        };
        self.run_action(cx, |this, cx| {
            let detail = this
                .studio
                .write(|service| service.duplicate_project(&input))?;
            this.reset_entry_form(cx);
            this.reload(Some(&detail.summary.id), cx)
        });
    }

    pub fn rename_project(&mut self, cx: &mut Context<Self>) {
        let Some(Dialog::RenameProject { project_id }) = self.dialog.clone() else {
            return;
        };
        if !self.can_rename_project(cx) {
            return;
        }
        let input = RenameProjectInput {
            project_id,
            name: Self::value(&self.inputs.rename, cx),
        };
        self.dialog = None;
        self.run_action(cx, |this, cx| {
            this.studio
                .write(|service| service.rename_project(&input))?;
            let selected = this.selected_id().map(str::to_string);
            this.reload(selected.as_deref(), cx)
        });
    }

    pub fn delete_project(&mut self, project_id: &str, cx: &mut Context<Self>) {
        self.dialog = None;
        self.run_action(cx, |this, cx| {
            this.studio
                .write(|service| service.delete_project(project_id))?;
            let selected = this.selected_id().map(str::to_string);
            if selected.as_deref() == Some(project_id) {
                this.reset_entry_form(cx);
            }
            this.reload(selected.as_deref(), cx)
        });
    }

    pub fn submit_entry(&mut self, cx: &mut Context<Self>) {
        let Some(project_id) = self.selected_id().map(str::to_string) else {
            return;
        };
        if !self.can_submit_entry(cx) {
            return;
        }
        let fields = CreateFunctionEntryInput {
            project_id: project_id.clone(),
            name: Self::value(&self.inputs.entry_name, cx),
            function_type: self.function_type(cx),
            det: parse_number(self.inputs.det.read(cx).value()),
            reference_count: parse_number(self.inputs.reference_count.read(cx).value()),
            note: Self::value(&self.inputs.note, cx),
        };
        let editing = self.editing_entry_id.clone();
        self.run_action(cx, |this, cx| {
            this.studio.write(|service| match editing {
                Some(entry_id) => {
                    service.update_function_entry(&UpdateFunctionEntryInput { entry_id, fields })
                }
                None => service.create_function_entry(&fields),
            })?;
            this.reset_entry_form(cx);
            this.reload(Some(&project_id), cx)
        });
    }

    pub fn start_editing_entry(&mut self, entry: &FunctionEntry, cx: &mut Context<Self>) {
        self.editing_entry_id = Some(entry.id.clone());
        Self::set_value(&self.inputs.entry_name, &entry.name, cx);
        Self::set_value(&self.inputs.det, &entry.det.to_string(), cx);
        Self::set_value(
            &self.inputs.reference_count,
            &entry.reference_count.to_string(),
            cx,
        );
        Self::set_value(&self.inputs.note, &entry.note, cx);
        self.inputs.function_type.update(cx, |select, cx| {
            select.set_selected(Some(entry.function_type.as_str()), cx)
        });
        cx.notify();
    }

    pub fn delete_entry(&mut self, entry_id: &str, cx: &mut Context<Self>) {
        let Some(project_id) = self.selected_id().map(str::to_string) else {
            return;
        };
        let input = DeleteFunctionEntryInput {
            project_id: project_id.clone(),
            entry_id: entry_id.to_string(),
        };
        self.run_action(cx, |this, cx| {
            this.studio
                .write(|service| service.delete_function_entry(&input))?;
            if this.editing_entry_id.as_deref() == Some(input.entry_id.as_str()) {
                this.reset_entry_form(cx);
            }
            this.reload(Some(&project_id), cx)
        });
    }

    pub fn update_productivity(&mut self, cx: &mut Context<Self>) {
        let Some(project_id) = self.selected_id().map(str::to_string) else {
            return;
        };
        if !self.can_submit_productivity(cx) {
            return;
        }
        let input = UpdateProjectProductivityInput {
            project_id: project_id.clone(),
            productivity: parse_number(self.inputs.productivity.read(cx).value()),
        };
        self.run_action(cx, |this, cx| {
            this.studio
                .write(|service| service.update_project_productivity(&input))?;
            this.reload(Some(&project_id), cx)
        });
    }

    pub fn update_default_productivity(&mut self, cx: &mut Context<Self>) {
        if !self.can_submit_default_productivity(cx) {
            return;
        }
        let input = UpdateSettingsInput {
            default_productivity: Some(parse_number(
                self.inputs.default_productivity.read(cx).value(),
            )),
        };
        self.run_action(cx, |this, cx| {
            this.settings = this
                .studio
                .write(|service| service.update_settings(&input))?;
            this.reset_default_productivity(cx);
            Ok(())
        });
    }

    /// 保存先を尋ねて Excel を書き出す。キャンセルは何もせずに終える。
    pub fn export_project(&mut self, project_id: &str, cx: &mut Context<Self>) {
        if self.is_busy {
            return;
        }
        self.action_error = None;
        let workbook = self.studio.read(|service| {
            let project = service
                .get_project_detail(project_id)?
                .ok_or_else(|| StudioError::new("対象のプロジェクトが見つかりません。"))?;
            let settings = service.get_settings()?;
            Ok((
                default_export_file_name(&project.summary.name),
                build_project_workbook(&project, AnalyzeOptions::from(&settings))?,
            ))
        });
        let (file_name, bytes) = match workbook {
            Ok(workbook) => workbook,
            Err(error) => {
                self.action_error = Some(error.to_string());
                cx.notify();
                return;
            }
        };
        self.set_busy(true, cx);
        let save_dialog = self.services.save_dialog.clone();
        cx.spawn(async move |this, cx| {
            let result = match save_dialog(file_name).await {
                Some(path) => std::fs::write(path, bytes),
                None => Ok(()),
            };
            // ウィンドウが閉じられていれば、結果を表示する先が無い。
            let _ = this.update(cx, |this, cx| {
                if let Err(error) = result {
                    this.action_error = Some(error.to_string());
                }
                this.set_busy(false, cx);
            });
        })
        .detach();
    }

    fn set_busy(&mut self, busy: bool, cx: &mut Context<Self>) {
        self.is_busy = busy;
        for input in self.inputs.text_inputs() {
            input.update(cx, |input, cx| input.set_disabled(busy, cx));
        }
        self.inputs
            .function_type
            .update(cx, |select, cx| select.set_disabled(busy, cx));
        if !busy && self.external_change_pending {
            self.refresh_external(true, cx);
        }
        cx.notify();
    }

    /// 他の接続が DB を変更した。操作の実行中なら、終わってから読み直す。
    pub fn external_data_changed(&mut self, cx: &mut Context<Self>) {
        self.external_change_pending = true;
        if !self.is_busy {
            self.refresh_external(true, cx);
        }
    }

    fn refresh_external(&mut self, can_retry: bool, cx: &mut Context<Self>) {
        let previous = self.selected_id().map(str::to_string);
        let snapshot = self
            .studio
            .read(|service| load_snapshot(service, previous.as_deref()));
        let snapshot = match snapshot {
            Ok(snapshot) => snapshot,
            Err(_) if can_retry => {
                cx.spawn(async move |this, cx| {
                    cx.background_executor().timer(REFRESH_RETRY_DELAY).await;
                    let _ = this.update(cx, |this, cx| {
                        if this.external_change_pending && !this.is_busy {
                            this.refresh_external(false, cx);
                        }
                    });
                })
                .detach();
                return;
            }
            Err(error) => {
                self.external_change_pending = false;
                self.external_error = Some(error.to_string());
                cx.notify();
                return;
            }
        };
        self.external_change_pending = false;
        self.external_error = None;
        self.projects = snapshot.projects;
        self.settings = snapshot.settings;
        self.selected = snapshot.selected;
        Self::sync_draft(
            &self.inputs.default_productivity,
            &mut self.default_productivity_baseline,
            self.settings.default_productivity,
            cx,
        );

        if self.selected_id() != previous.as_deref() {
            self.reset_entry_form(cx);
            self.reset_productivity(cx);
        } else if let Some(project) = &self.selected {
            let editing_removed = self
                .editing_entry_id
                .as_ref()
                .is_some_and(|id| !project.entries.iter().any(|entry| &entry.id == id));
            let productivity = project.summary.productivity;
            Self::sync_draft(
                &self.inputs.productivity,
                &mut self.productivity_baseline,
                productivity,
                cx,
            );
            if editing_removed {
                self.reset_entry_form(cx);
            }
        }
        cx.notify();
    }
}

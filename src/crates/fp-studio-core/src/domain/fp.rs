//! 難易度・FP 算出の唯一の正（`shared/fp.ts` の移植）。
//! Excel 出力の数式は意図的な二重実装なので、変えるときは `export/` と一緒に直す（ADR-005）。

use serde::ser::SerializeSeq;
use serde::{Deserialize, Deserializer, Serialize, Serializer};
use serde_json::Value;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum FunctionType {
    EI,
    EO,
    EQ,
    ILF,
    EIF,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ComplexityLevel {
    Low,
    Average,
    High,
}

pub const FUNCTION_TYPES: [FunctionType; 5] = [
    FunctionType::EI,
    FunctionType::EO,
    FunctionType::EQ,
    FunctionType::ILF,
    FunctionType::EIF,
];

pub const COMPLEXITY_LEVELS: [ComplexityLevel; 3] = [
    ComplexityLevel::Low,
    ComplexityLevel::Average,
    ComplexityLevel::High,
];

impl FunctionType {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::EI => "EI",
            Self::EO => "EO",
            Self::EQ => "EQ",
            Self::ILF => "ILF",
            Self::EIF => "EIF",
        }
    }

    pub fn parse(value: &str) -> Option<Self> {
        FUNCTION_TYPES
            .into_iter()
            .find(|item| item.as_str() == value)
    }

    const fn index(self) -> usize {
        self as usize
    }
}

impl ComplexityLevel {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Low => "Low",
            Self::Average => "Average",
            Self::High => "High",
        }
    }

    pub fn parse(value: &str) -> Option<Self> {
        COMPLEXITY_LEVELS
            .into_iter()
            .find(|item| item.as_str() == value)
    }
}

/// JavaScript の `JSON.stringify` と同じく、整数値は小数点なしで出力する。非数は null になる。
pub fn serialize_number<S: Serializer>(value: &f64, serializer: S) -> Result<S::Ok, S::Error> {
    const MAX_SAFE_INTEGER: f64 = 9_007_199_254_740_991.0;
    if value.fract() == 0.0 && value.abs() <= MAX_SAFE_INTEGER {
        serializer.serialize_i64(*value as i64)
    } else {
        serializer.serialize_f64(*value)
    }
}

struct Number(f64);

impl Serialize for Number {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serialize_number(&self.0, serializer)
    }
}

fn serialize_bounds<S: Serializer>(value: &[f64; 2], serializer: S) -> Result<S::Ok, S::Error> {
    let mut sequence = serializer.serialize_seq(Some(2))?;
    for item in value {
        sequence.serialize_element(&Number(*item))?;
    }
    sequence.end()
}

/// 画面から届く NaN は JSON で null になる。NaN に戻して、サービス層の入力検証に判定させる。
fn deserialize_number<'de, D: Deserializer<'de>>(deserializer: D) -> Result<f64, D::Error> {
    Ok(Option::<f64>::deserialize(deserializer)?.unwrap_or(f64::NAN))
}

/// 項目が無ければ `None`（`#[serde(default)]`）、null なら `Some(NaN)`。
fn deserialize_optional_number<'de, D: Deserializer<'de>>(
    deserializer: D,
) -> Result<Option<f64>, D::Error> {
    deserialize_number(deserializer).map(Some)
}

/// JavaScript の `Number(string)` と同じ変換。変換できなければ NaN。
pub fn parse_number(value: &str) -> f64 {
    let text = value.trim();
    if text.is_empty() {
        return 0.0;
    }
    for (prefixes, radix) in [(["0x", "0X"], 16), (["0o", "0O"], 8), (["0b", "0B"], 2)] {
        if let Some(digits) = prefixes.iter().find_map(|prefix| text.strip_prefix(prefix)) {
            if digits.starts_with(['+', '-']) {
                return f64::NAN;
            }
            return u64::from_str_radix(digits, radix).map_or(f64::NAN, |number| number as f64);
        }
    }
    match text {
        "Infinity" | "+Infinity" => f64::INFINITY,
        "-Infinity" => f64::NEG_INFINITY,
        // Rust は "inf" や "nan" も受け付けるが、JavaScript は受け付けない。
        _ if text
            .chars()
            .all(|c| c.is_ascii_digit() || "+-.eE".contains(c)) =>
        {
            text.parse().unwrap_or(f64::NAN)
        }
        _ => f64::NAN,
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "PascalCase")]
pub struct WeightRow {
    #[serde(serialize_with = "serialize_number")]
    pub low: f64,
    #[serde(serialize_with = "serialize_number")]
    pub average: f64,
    #[serde(serialize_with = "serialize_number")]
    pub high: f64,
}

impl WeightRow {
    const fn new(low: f64, average: f64, high: f64) -> Self {
        Self { low, average, high }
    }

    pub fn get(&self, level: ComplexityLevel) -> f64 {
        match level {
            ComplexityLevel::Low => self.low,
            ComplexityLevel::Average => self.average,
            ComplexityLevel::High => self.high,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub struct WeightTable {
    pub ei: WeightRow,
    pub eo: WeightRow,
    pub eq: WeightRow,
    pub ilf: WeightRow,
    pub eif: WeightRow,
}

impl WeightTable {
    pub fn row(&self, function_type: FunctionType) -> &WeightRow {
        match function_type {
            FunctionType::EI => &self.ei,
            FunctionType::EO => &self.eo,
            FunctionType::EQ => &self.eq,
            FunctionType::ILF => &self.ilf,
            FunctionType::EIF => &self.eif,
        }
    }

    fn row_mut(&mut self, function_type: FunctionType) -> &mut WeightRow {
        match function_type {
            FunctionType::EI => &mut self.ei,
            FunctionType::EO => &mut self.eo,
            FunctionType::EQ => &mut self.eq,
            FunctionType::ILF => &mut self.ilf,
            FunctionType::EIF => &mut self.eif,
        }
    }

    pub fn get(&self, function_type: FunctionType, level: ComplexityLevel) -> f64 {
        self.row(function_type).get(level)
    }
}

pub const DEFAULT_WEIGHT_TABLE: WeightTable = WeightTable {
    ei: WeightRow::new(3.0, 4.0, 6.0),
    eo: WeightRow::new(4.0, 5.0, 7.0),
    eq: WeightRow::new(3.0, 4.0, 6.0),
    ilf: WeightRow::new(7.0, 10.0, 15.0),
    eif: WeightRow::new(5.0, 7.0, 10.0),
};

/// `det` は `[中の開始値, 大の開始値]`（`<`）、`reference` は `[小の上限, 中の上限]`（`<=`）。
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DifficultyRule {
    pub function_type: FunctionType,
    #[serde(serialize_with = "serialize_bounds")]
    pub det: [f64; 2],
    #[serde(serialize_with = "serialize_bounds")]
    pub reference: [f64; 2],
}

const fn rule(function_type: FunctionType, det: [f64; 2], reference: [f64; 2]) -> DifficultyRule {
    DifficultyRule {
        function_type,
        det,
        reference,
    }
}

/// `FUNCTION_TYPES` と同じ順に並べる。
pub const DEFAULT_DIFFICULTY_RULES: [DifficultyRule; 5] = [
    rule(FunctionType::EI, [5.0, 16.0], [1.0, 2.0]),
    rule(FunctionType::EO, [6.0, 20.0], [1.0, 3.0]),
    rule(FunctionType::EQ, [6.0, 20.0], [1.0, 3.0]),
    rule(FunctionType::ILF, [20.0, 51.0], [1.0, 5.0]),
    rule(FunctionType::EIF, [20.0, 51.0], [1.0, 5.0]),
];

/// 行が参照数バケット、列が DET バケット。全 Function Type で共通。
pub const DIFFICULTY_MATRIX: [[ComplexityLevel; 3]; 3] = {
    use ComplexityLevel::{Average, High, Low};
    [
        [Low, Low, Average],
        [Low, Average, High],
        [Average, High, High],
    ]
};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StudioSettings {
    #[serde(serialize_with = "serialize_number")]
    pub default_productivity: f64,
    pub difficulty_rules: Vec<DifficultyRule>,
    pub weight_table: WeightTable,
}

pub const DEFAULT_PRODUCTIVITY: f64 = 1.25;

impl Default for StudioSettings {
    fn default() -> Self {
        Self {
            default_productivity: DEFAULT_PRODUCTIVITY,
            difficulty_rules: DEFAULT_DIFFICULTY_RULES.to_vec(),
            weight_table: DEFAULT_WEIGHT_TABLE,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectTotals {
    pub function_count: usize,
    #[serde(serialize_with = "serialize_number")]
    pub total_function_points: f64,
    #[serde(serialize_with = "serialize_number")]
    pub estimated_effort_days: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FunctionEntry {
    pub id: String,
    pub project_id: String,
    pub name: String,
    pub function_type: FunctionType,
    #[serde(serialize_with = "serialize_number")]
    pub det: f64,
    #[serde(serialize_with = "serialize_number")]
    pub reference_count: f64,
    pub difficulty: ComplexityLevel,
    #[serde(serialize_with = "serialize_number")]
    pub function_points: f64,
    pub note: String,
    pub created_at: String,
    pub updated_at: String,
}

/// 保存されるプロジェクトの項目。`productivity` の `None` は未設定を表す。
#[derive(Debug, Clone, PartialEq)]
pub struct ProjectRecord {
    pub id: String,
    pub name: String,
    pub description: String,
    pub created_at: String,
    pub updated_at: String,
    pub productivity: Option<f64>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectSummary {
    pub id: String,
    pub name: String,
    pub description: String,
    pub created_at: String,
    pub updated_at: String,
    #[serde(serialize_with = "serialize_number")]
    pub productivity: f64,
    #[serde(flatten)]
    pub totals: ProjectTotals,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectDetail {
    #[serde(flatten)]
    pub summary: ProjectSummary,
    pub entries: Vec<FunctionEntry>,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateProjectInput {
    pub name: String,
    pub description: String,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GetProjectInput {
    pub project_id: String,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeleteProjectInput {
    pub project_id: String,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DuplicateProjectInput {
    pub project_id: String,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportProjectInput {
    pub project_id: String,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RenameProjectInput {
    pub project_id: String,
    pub name: String,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateFunctionEntryInput {
    pub project_id: String,
    pub name: String,
    pub function_type: FunctionType,
    #[serde(deserialize_with = "deserialize_number")]
    pub det: f64,
    #[serde(deserialize_with = "deserialize_number")]
    pub reference_count: f64,
    pub note: String,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateFunctionEntryInput {
    pub entry_id: String,
    #[serde(flatten)]
    pub fields: CreateFunctionEntryInput,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeleteFunctionEntryInput {
    pub project_id: String,
    pub entry_id: String,
}

#[derive(Debug, Clone, Default, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateSettingsInput {
    #[serde(default, deserialize_with = "deserialize_optional_number")]
    pub default_productivity: Option<f64>,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProjectProductivityInput {
    pub project_id: String,
    #[serde(deserialize_with = "deserialize_number")]
    pub productivity: f64,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FunctionPointAnalysis {
    pub difficulty: ComplexityLevel,
    #[serde(serialize_with = "serialize_number")]
    pub function_points: f64,
}

/// 算出に使う規則と重み。`None` は IFPUG 標準値。
#[derive(Debug, Clone, Copy, Default)]
pub struct AnalyzeOptions<'a> {
    pub difficulty_rules: Option<&'a [DifficultyRule]>,
    pub weight_table: Option<&'a WeightTable>,
}

impl<'a> From<&'a StudioSettings> for AnalyzeOptions<'a> {
    fn from(settings: &'a StudioSettings) -> Self {
        Self {
            difficulty_rules: Some(&settings.difficulty_rules),
            weight_table: Some(&settings.weight_table),
        }
    }
}

fn complete_rules(provided: impl Iterator<Item = DifficultyRule>) -> Vec<DifficultyRule> {
    let mut rules = DEFAULT_DIFFICULTY_RULES;
    for item in provided {
        if item
            .det
            .iter()
            .chain(&item.reference)
            .all(|v| v.is_finite())
        {
            rules[item.function_type.index()] = item;
        }
    }
    rules.to_vec()
}

/// 算出に使う難易度ルールを、Function Type の順に5件そろえて返す。
/// 一覧でない場合は全体を、欠けている・形が正しくない Function Type はその分だけ IFPUG 標準値にする。
/// 設定は DB から読んだ値で形の保証が無いため、JSON の値として受ける。
pub fn resolve_difficulty_rules(rules: Option<&Value>) -> Vec<DifficultyRule> {
    complete_rules(
        rules
            .and_then(Value::as_array)
            .into_iter()
            .flatten()
            // serde は構造体を配列からも読めるため、オブジェクト以外を除く。
            .filter(|item| item.is_object())
            .filter_map(|item| DifficultyRule::deserialize(item).ok()),
    )
}

/// 算出に使う重みを、全 Function Type × 全難易度そろえて返す。
/// 欠けている・数値でない項目はその項目だけ IFPUG 標準値にする。
pub fn resolve_weight_table(table: Option<&Value>) -> WeightTable {
    let mut resolved = DEFAULT_WEIGHT_TABLE;
    for function_type in FUNCTION_TYPES {
        let custom = table.and_then(|value| value.get(function_type.as_str()));
        let row = resolved.row_mut(function_type);
        for (level, slot) in [
            (ComplexityLevel::Low, &mut row.low),
            (ComplexityLevel::Average, &mut row.average),
            (ComplexityLevel::High, &mut row.high),
        ] {
            if let Some(candidate) = custom
                .and_then(|value| value.get(level.as_str()))
                .and_then(Value::as_f64)
                .filter(|number| number.is_finite())
            {
                *slot = candidate;
            }
        }
    }
    resolved
}

impl AnalyzeOptions<'_> {
    /// 欠けた項目を標準値で補った難易度ルール。
    pub fn resolved_difficulty_rules(&self) -> Vec<DifficultyRule> {
        complete_rules(self.difficulty_rules.unwrap_or_default().iter().copied())
    }

    /// 非数の項目を標準値で補った重み表。
    pub fn resolved_weight_table(&self) -> WeightTable {
        let mut resolved = DEFAULT_WEIGHT_TABLE;
        let Some(custom) = self.weight_table else {
            return resolved;
        };
        for function_type in FUNCTION_TYPES {
            let source = custom.row(function_type);
            let row = resolved.row_mut(function_type);
            for (slot, candidate) in [
                (&mut row.low, source.low),
                (&mut row.average, source.average),
                (&mut row.high, source.high),
            ] {
                if candidate.is_finite() {
                    *slot = candidate;
                }
            }
        }
        resolved
    }
}

/// JavaScript の `Math.round`（.5 は正の方向へ丸める）。
fn round_half_up(value: f64) -> f64 {
    let floor = value.floor();
    if value - floor >= 0.5 {
        floor + 1.0
    } else {
        floor
    }
}

/// 生産性の丸め。1.005 が 1.01 になるよう `EPSILON` を足してから丸める。
pub fn round_productivity(value: f64) -> f64 {
    round_half_up((value + f64::EPSILON) * 100.0) / 100.0
}

/// 工数合計の丸め。生産性と違い `EPSILON` 補正をしない。
fn round_effort(value: f64) -> f64 {
    round_half_up(value * 100.0) / 100.0
}

pub fn is_data_function(function_type: FunctionType) -> bool {
    matches!(function_type, FunctionType::ILF | FunctionType::EIF)
}

pub fn reference_label(function_type: FunctionType) -> &'static str {
    if is_data_function(function_type) {
        "RET"
    } else {
        "FTR"
    }
}

fn det_bucket([medium_start, high_start]: [f64; 2], det: f64) -> usize {
    if det < medium_start {
        0
    } else if det < high_start {
        1
    } else {
        2
    }
}

fn reference_bucket([low_upper, medium_upper]: [f64; 2], reference_count: f64) -> usize {
    if reference_count <= low_upper {
        0
    } else if reference_count <= medium_upper {
        1
    } else {
        2
    }
}

pub fn analyze_function_point(
    function_type: FunctionType,
    det: f64,
    reference_count: f64,
    options: AnalyzeOptions<'_>,
) -> FunctionPointAnalysis {
    let rule = options.resolved_difficulty_rules()[function_type.index()];
    let difficulty = DIFFICULTY_MATRIX[reference_bucket(rule.reference, reference_count)]
        [det_bucket(rule.det, det)];

    FunctionPointAnalysis {
        difficulty,
        function_points: options
            .resolved_weight_table()
            .get(function_type, difficulty),
    }
}

pub fn build_project_totals(entries: &[FunctionEntry], productivity: f64) -> ProjectTotals {
    // `Iterator::sum` は空のとき -0.0 を返すため、0 から畳み込む。
    let total_function_points = entries
        .iter()
        .fold(0.0, |total, entry| total + entry.function_points);

    ProjectTotals {
        function_count: entries.len(),
        total_function_points,
        estimated_effort_days: round_effort(total_function_points * productivity),
    }
}

pub fn build_project_summary(
    project: ProjectRecord,
    productivity: f64,
    entries: &[FunctionEntry],
) -> ProjectSummary {
    ProjectSummary {
        id: project.id,
        name: project.name,
        description: project.description,
        created_at: project.created_at,
        updated_at: project.updated_at,
        productivity,
        totals: build_project_totals(entries, productivity),
    }
}

#[cfg(test)]
mod tests {
    use proptest::prelude::*;
    use serde_json::json;

    use super::ComplexityLevel::{Average, High, Low};
    use super::*;

    fn analyze(function_type: FunctionType, det: f64, reference: f64) -> FunctionPointAnalysis {
        analyze_function_point(function_type, det, reference, AnalyzeOptions::default())
    }

    fn expected(difficulty: ComplexityLevel, function_points: f64) -> FunctionPointAnalysis {
        FunctionPointAnalysis {
            difficulty,
            function_points,
        }
    }

    fn default_expected(
        function_type: FunctionType,
        difficulty: ComplexityLevel,
    ) -> FunctionPointAnalysis {
        expected(
            difficulty,
            DEFAULT_WEIGHT_TABLE.get(function_type, difficulty),
        )
    }

    fn entry(function_points: f64) -> FunctionEntry {
        FunctionEntry {
            id: "1".into(),
            project_id: "p1".into(),
            name: "機能".into(),
            function_type: FunctionType::EI,
            det: 12.0,
            reference_count: 2.0,
            difficulty: Average,
            function_points,
            note: String::new(),
            created_at: "2026-01-01T00:00:00.000Z".into(),
            updated_at: "2026-01-01T00:00:00.000Z".into(),
        }
    }

    mod ファンクションポイントの分析 {
        use super::*;

        #[test]
        fn det_境界は未満で判定する() {
            for rule in DEFAULT_DIFFICULTY_RULES {
                let t = rule.function_type;
                let [medium, high] = rule.det;
                let reference = rule.reference[0] + 1.0;

                assert_eq!(
                    analyze(t, medium - 1.0, reference),
                    default_expected(t, Low)
                );
                assert_eq!(analyze(t, medium, reference), default_expected(t, Average));
                assert_eq!(
                    analyze(t, high - 1.0, reference),
                    default_expected(t, Average)
                );
                assert_eq!(analyze(t, high, reference), default_expected(t, High));
            }
        }

        #[test]
        fn 参照数境界は以下で判定する() {
            for rule in DEFAULT_DIFFICULTY_RULES {
                let t = rule.function_type;
                let det = rule.det[0];
                let [low, medium] = rule.reference;

                assert_eq!(analyze(t, det, low), default_expected(t, Low));
                assert_eq!(analyze(t, det, low + 1.0), default_expected(t, Average));
                assert_eq!(analyze(t, det, medium), default_expected(t, Average));
                assert_eq!(analyze(t, det, medium + 1.0), default_expected(t, High));
            }
        }

        #[test]
        fn 全機能種別の全9バケット組み合わせで難易度と重みが一致する() {
            let matrix = [
                [Low, Low, Average],
                [Low, Average, High],
                [Average, High, High],
            ];
            for rule in DEFAULT_DIFFICULTY_RULES {
                let t = rule.function_type;
                let dets = [rule.det[0] - 1.0, rule.det[0], rule.det[1]];
                let references = [
                    rule.reference[0],
                    rule.reference[0] + 1.0,
                    rule.reference[1] + 1.0,
                ];
                for (row, reference) in references.into_iter().enumerate() {
                    for (column, det) in dets.into_iter().enumerate() {
                        assert_eq!(
                            analyze(t, det, reference),
                            default_expected(t, matrix[row][column])
                        );
                    }
                }
            }
        }

        #[test]
        fn 指定した機能種別だけ難易度ルールを上書きでき未指定は既定値を使う() {
            let mut rules = DEFAULT_DIFFICULTY_RULES;
            rules[0] = rule(FunctionType::EI, [10.0, 20.0], [2.0, 4.0]);
            let options = AnalyzeOptions {
                difficulty_rules: Some(&rules),
                weight_table: None,
            };

            assert_eq!(
                analyze_function_point(FunctionType::EI, 10.0, 3.0, options),
                expected(Average, 4.0)
            );
            assert_eq!(
                analyze_function_point(FunctionType::EO, 6.0, 2.0, options),
                expected(Average, 5.0)
            );
        }

        #[test]
        fn 指定した重みを上書きでき無効な値は既定値にフォールバックする() {
            let table = WeightTable {
                ei: WeightRow::new(30.0, f64::NAN, 60.0),
                ..DEFAULT_WEIGHT_TABLE
            };
            let options = AnalyzeOptions {
                difficulty_rules: None,
                weight_table: Some(&table),
            };

            assert_eq!(
                analyze_function_point(FunctionType::EI, 4.0, 1.0, options),
                expected(Low, 30.0)
            );
            assert_eq!(
                analyze_function_point(FunctionType::EI, 5.0, 2.0, options),
                expected(Average, 4.0)
            );
            assert_eq!(
                analyze_function_point(FunctionType::EO, 6.0, 2.0, options),
                expected(Average, 5.0)
            );
        }
    }

    mod プロジェクト集計 {
        use super::*;

        #[test]
        fn 複数の機能と生産性から集計値を計算する() {
            assert_eq!(
                build_project_totals(&[entry(4.0), entry(10.0)], 1.25),
                ProjectTotals {
                    function_count: 2,
                    total_function_points: 14.0,
                    estimated_effort_days: 17.5,
                }
            );
        }

        #[test]
        fn 機能が0件のときは全ての集計値が0になる() {
            let totals = build_project_totals(&[], 1.5);
            assert_eq!(totals.function_count, 0);
            assert_eq!(
                serde_json::to_string(&totals).unwrap(),
                r#"{"functionCount":0,"totalFunctionPoints":0,"estimatedEffortDays":0}"#
            );
        }

        #[test]
        fn プロジェクト情報に集計結果を合わせて返す() {
            let record = ProjectRecord {
                id: "p1".into(),
                name: "案件A".into(),
                description: "説明".into(),
                created_at: "2026-01-01T00:00:00.000Z".into(),
                updated_at: "2026-01-01T00:00:00.000Z".into(),
                productivity: Some(1.333),
            };

            let summary = build_project_summary(record, 1.333, &[entry(4.0)]);

            assert_eq!(
                serde_json::to_value(summary).unwrap(),
                json!({
                    "id": "p1",
                    "name": "案件A",
                    "description": "説明",
                    "createdAt": "2026-01-01T00:00:00.000Z",
                    "updatedAt": "2026-01-01T00:00:00.000Z",
                    "productivity": 1.333,
                    "functionCount": 1,
                    "totalFunctionPoints": 4,
                    "estimatedEffortDays": 5.33
                })
            );
        }

        #[test]
        fn 生産性の丸めはepsilon補正ありで工数の丸めは補正なし() {
            assert_eq!(round_productivity(1.005), 1.01);
            assert_eq!(round_effort(1.005), 1.0);
        }
    }

    mod 機能の分類 {
        use super::*;

        #[test]
        fn データ機能かどうかを判定する() {
            for (t, is_data) in [
                (FunctionType::ILF, true),
                (FunctionType::EIF, true),
                (FunctionType::EI, false),
                (FunctionType::EO, false),
                (FunctionType::EQ, false),
            ] {
                assert_eq!(is_data_function(t), is_data);
            }
        }

        #[test]
        fn 参照ラベルを返す() {
            for (t, label) in [
                (FunctionType::ILF, "RET"),
                (FunctionType::EIF, "RET"),
                (FunctionType::EI, "FTR"),
                (FunctionType::EO, "FTR"),
                (FunctionType::EQ, "FTR"),
            ] {
                assert_eq!(reference_label(t), label);
            }
        }
    }

    mod 算出に使う難易度ルールと重みの決定 {
        use super::*;

        #[test]
        fn 一覧でないときは標準の難易度ルールを使う() {
            assert_eq!(resolve_difficulty_rules(None), DEFAULT_DIFFICULTY_RULES);
            assert_eq!(
                resolve_difficulty_rules(Some(&json!({ "functionType": "EI" }))),
                DEFAULT_DIFFICULTY_RULES
            );
        }

        #[test]
        fn オブジェクトでない要素は無視して標準値で補う() {
            assert_eq!(
                resolve_difficulty_rules(Some(&json!([null, "EI", 3, ["EI", [1, 2], [1, 2]]]))),
                DEFAULT_DIFFICULTY_RULES
            );
        }

        #[test]
        fn 未知の機能種別のルールは無視する() {
            let rules = json!([{ "functionType": "XX", "det": [1, 2], "reference": [1, 2] }]);
            assert_eq!(
                resolve_difficulty_rules(Some(&rules)),
                DEFAULT_DIFFICULTY_RULES
            );
        }

        #[test]
        fn 設定にある機能種別は設定値を無いものは標準値を順に返す() {
            let rules = json!([{ "functionType": "EQ", "det": [7, 21], "reference": [2, 4] }]);
            let mut want = DEFAULT_DIFFICULTY_RULES;
            want[2] = rule(FunctionType::EQ, [7.0, 21.0], [2.0, 4.0]);

            assert_eq!(resolve_difficulty_rules(Some(&rules)), want);
        }

        #[test]
        fn 表でないときは標準の重みを使う() {
            for value in [None, Some(json!(null)), Some(json!([1, 2, 3]))] {
                assert_eq!(resolve_weight_table(value.as_ref()), DEFAULT_WEIGHT_TABLE);
            }
        }

        #[test]
        fn 数値でない項目と行がオブジェクトでない機能種別だけ標準値を使う() {
            let table =
                json!({ "EI": { "Low": 30, "Average": "40", "High": null }, "EO": 5, "EQ": null });

            assert_eq!(
                resolve_weight_table(Some(&table)),
                WeightTable {
                    ei: WeightRow::new(30.0, 4.0, 6.0),
                    ..DEFAULT_WEIGHT_TABLE
                }
            );
        }
    }

    mod 入出力の形式 {
        use super::*;

        #[test]
        fn 設定はtsの型と同じキーで出力する() {
            let value = serde_json::to_value(StudioSettings::default()).unwrap();
            assert_eq!(value["defaultProductivity"], json!(1.25));
            assert_eq!(
                value["difficultyRules"][0],
                json!({ "functionType": "EI", "det": [5, 16], "reference": [1, 2] })
            );
            assert_eq!(
                value["weightTable"]["EI"],
                json!({ "Low": 3, "Average": 4, "High": 6 })
            );
        }

        #[test]
        fn 画面から届くnullの数値は非数として受け取る() {
            let input: UpdateFunctionEntryInput = serde_json::from_value(json!({
                "projectId": "p", "entryId": "e", "name": "n", "functionType": "EI",
                "det": null, "referenceCount": 1, "note": ""
            }))
            .unwrap();
            assert!(input.fields.det.is_nan());

            let omitted: UpdateSettingsInput = serde_json::from_value(json!({})).unwrap();
            assert_eq!(omitted.default_productivity, None);
            let null: UpdateSettingsInput =
                serde_json::from_value(json!({ "defaultProductivity": null })).unwrap();
            assert!(null.default_productivity.unwrap().is_nan());
        }

        #[test]
        fn 文字列の数値変換はjavascriptと同じ() {
            assert_eq!(parse_number(" 1.5 "), 1.5);
            assert_eq!(parse_number(""), 0.0);
            assert_eq!(parse_number("0x10"), 16.0);
            assert_eq!(parse_number("1e3"), 1000.0);
            assert_eq!(parse_number("Infinity"), f64::INFINITY);
            for invalid in ["abc", "inf", "nan", "1_000", "0x-1"] {
                assert!(parse_number(invalid).is_nan(), "{invalid}");
            }
        }
    }

    fn function_type() -> impl Strategy<Value = FunctionType> {
        prop::sample::select(FUNCTION_TYPES.to_vec())
    }

    fn entries(minimum: usize, maximum: usize) -> impl Strategy<Value = Vec<FunctionEntry>> {
        prop::collection::vec(
            (1u32..=15).prop_map(|fp| entry(fp.into())),
            minimum..=maximum,
        )
    }

    proptest! {
        #[test]
        fn fpは常に正の整数で機能種別と難易度の重みと一致する(
            t in function_type(), det in 1u32..=200, reference in 0u32..=30
        ) {
            let result = analyze(t, det.into(), reference.into());
            prop_assert!(COMPLEXITY_LEVELS.contains(&result.difficulty));
            prop_assert_eq!(result.function_points, DEFAULT_WEIGHT_TABLE.get(t, result.difficulty));
            prop_assert_eq!(result.function_points.fract(), 0.0);
            prop_assert!(result.function_points > 0.0);
        }

        #[test]
        fn 同じ入力に対して常に同じ結果を返す(
            t in function_type(), det in 1u32..=200, reference in 0u32..=30
        ) {
            prop_assert_eq!(
                analyze(t, det.into(), reference.into()),
                analyze(t, det.into(), reference.into())
            );
        }

        #[test]
        fn ilfは7以上でeiとeqは6以下になる(det in 1u32..=200, reference in 0u32..=30) {
            let (det, reference) = (f64::from(det), f64::from(reference));
            prop_assert!(analyze(FunctionType::ILF, det, reference).function_points >= 7.0);
            prop_assert!(analyze(FunctionType::EI, det, reference).function_points <= 6.0);
            prop_assert!(analyze(FunctionType::EQ, det, reference).function_points <= 6.0);
        }

        #[test]
        fn 件数と合計は登録された機能と一致する(list in entries(0, 50), productivity in 0.01f64..=100.0) {
            let totals = build_project_totals(&list, productivity);
            prop_assert_eq!(totals.function_count, list.len());
            prop_assert_eq!(
                totals.total_function_points,
                list.iter().fold(0.0, |sum, e| sum + e.function_points)
            );
        }

        #[test]
        fn 機能が0件なら生産性によらず全て0(productivity in 0.01f64..=100.0) {
            let totals = build_project_totals(&[], productivity);
            prop_assert_eq!(totals.function_count, 0);
            prop_assert_eq!(totals.total_function_points, 0.0);
            prop_assert_eq!(totals.estimated_effort_days, 0.0);
        }

        #[test]
        fn 概算工数は積を小数第2位に丸めた値(list in entries(1, 20), productivity in 0.01f64..=100.0) {
            let totals = build_project_totals(&list, productivity);
            let raw = totals.total_function_points * productivity;
            prop_assert_eq!(totals.estimated_effort_days, (raw * 100.0).round() / 100.0);
        }

        #[test]
        fn 生産性を2倍にすると工数もほぼ2倍になる(list in entries(1, 20), productivity in 0.01f64..=10.0) {
            let once = build_project_totals(&list, productivity).estimated_effort_days;
            let twice = build_project_totals(&list, productivity * 2.0).estimated_effort_days;
            prop_assert!((twice - once * 2.0).abs() <= 1.0);
        }
    }

    #[test]
    fn parse_numberが負の無限大を返す() {
        assert_eq!(parse_number("-Infinity"), f64::NEG_INFINITY);
        assert_eq!(parse_number("Infinity"), f64::INFINITY);
        assert_eq!(parse_number("+Infinity"), f64::INFINITY);
    }
}

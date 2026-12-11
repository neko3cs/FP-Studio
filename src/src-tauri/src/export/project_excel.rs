//! プロジェクトの Excel 出力（`main/export/project-excel.ts` の移植）。
//! 数式は `domain/fp.rs` の意図的な二重実装。変えるときは必ず両方を直す（ADR-005）。

use rust_xlsxwriter::{DocProperties, Format, Formula, Workbook, Worksheet, XlsxError};

use crate::domain::fp::{AnalyzeOptions, COMPLEXITY_LEVELS, FUNCTION_TYPES, ProjectDetail};
use crate::domain::{Result, StudioError, now_iso};

const SUMMARY_SHEET: &str = "Summary";
const ENTRIES_SHEET: &str = "Function Entries";
const WEIGHTS_SHEET: &str = "Weights";
const DIFFICULTY_RULES_SHEET: &str = "Difficulty Rules";

const FIRST_TABLE_ROW: usize = 2;
const LAST_TABLE_ROW: usize = FIRST_TABLE_ROW + FUNCTION_TYPES.len() - 1;

/// (見出し, 列幅)。備考は末尾に置く。既存の列を動かすと数式の参照先が変わるため。
const ENTRY_COLUMNS: [(&str, u32); 11] = [
    ("No.", 6),
    ("機能名", 32),
    ("機能種別", 14),
    ("DET", 8),
    ("FTR/RET", 16),
    ("難易度", 13),
    ("重み", 10),
    ("FP", 10),
    ("生産性（人日/FP）", 20),
    ("工数（人日）", 16),
    ("備考", 40),
];

const DIFFICULTY_RULE_COLUMNS: [(&str, u32); 5] = [
    ("機能種別", 10),
    ("DET バケット0 最大値", 18),
    ("DET バケット1 最大値", 18),
    ("FTR/RET バケット0 最大値", 18),
    ("FTR/RET バケット1 最大値", 18),
];

fn weight_formula(row: usize) -> String {
    let weights = format!("'{WEIGHTS_SHEET}'");
    format!(
        "INDEX({weights}!$B${FIRST_TABLE_ROW}:$D${LAST_TABLE_ROW}, MATCH(C{row}, {weights}!$A${FIRST_TABLE_ROW}:$A${LAST_TABLE_ROW}, 0), MATCH(F{row}, {weights}!$B$1:$D$1, 0))"
    )
}

fn difficulty_formula(row: usize) -> String {
    let range = |column: char| {
        format!("'{DIFFICULTY_RULES_SHEET}'!${column}${FIRST_TABLE_ROW}:${column}${LAST_TABLE_ROW}")
    };
    let types = range('A');
    let det_low = range('B');
    let det_high = range('C');
    let reference_low = range('D');
    let reference_high = range('E');

    // XLSX では LET 関数に _xlfn.、変数の宣言と参照に _xlpm. が必要。
    format!(
        r#"_xlfn.LET(
_xlpm.fnType, C{row},
_xlpm.det, D{row},
_xlpm.ref, E{row},
_xlpm.rowIndex, MATCH(_xlpm.fnType, {types}, 0),
_xlpm.detBucket, IF(_xlpm.det<INDEX({det_low}, _xlpm.rowIndex), 0, IF(_xlpm.det<INDEX({det_high}, _xlpm.rowIndex), 1, 2)),
_xlpm.refBucket, IF(_xlpm.ref<=INDEX({reference_low}, _xlpm.rowIndex), 0, IF(_xlpm.ref<=INDEX({reference_high}, _xlpm.rowIndex), 1, 2)),
_xlpm.matrix, {{"Low","Low","Average";"Low","Average","High";"Average","High","High"}},
INDEX(_xlpm.matrix, _xlpm.refBucket+1, _xlpm.detBucket+1)
)"#
    )
}

fn sanitize_file_name(value: &str) -> String {
    let replaced: String = value
        .chars()
        .map(|c| if "<>:\"/\\|?*\0".contains(c) { '_' } else { c })
        .collect();
    replaced.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// `<プロジェクト名>-YYYY-MM-DD.xlsx`（日付は UTC）。
pub fn default_export_file_name(project_name: &str) -> String {
    let mut name = sanitize_file_name(project_name);
    if name.is_empty() {
        name = "project".into();
    }
    format!("{name}-{}.xlsx", &now_iso()[..10])
}

/// JavaScript の `Number(value.toFixed(2))`。ちょうど中間の値は大きい方へ丸める。
fn to_fixed_2(value: f64) -> f64 {
    // 小数第2位でちょうど中間になれる2進数は、1/8 の奇数倍だけ。
    if (value * 8.0).fract() == 0.0 && (value * 8.0) % 2.0 != 0.0 {
        return (value * 100.0).ceil() / 100.0;
    }
    format!("{value:.2}").parse().unwrap_or(value)
}

type XlsxResult = std::result::Result<(), XlsxError>;

fn write_formula(
    sheet: &mut Worksheet,
    row: u32,
    column: u16,
    formula: &str,
    result: impl ToString,
) -> XlsxResult {
    sheet.write_formula(
        row,
        column,
        Formula::new(formula).set_result(result.to_string()),
    )?;
    Ok(())
}

fn write_header(sheet: &mut Worksheet, headers: &[&str]) -> XlsxResult {
    let bold = Format::new().set_bold();
    for (column, header) in (0u16..).zip(headers) {
        sheet.write_string_with_format(0, column, *header, &bold)?;
    }
    Ok(())
}

fn write_columns(sheet: &mut Worksheet, columns: &[(&str, u32)]) -> XlsxResult {
    for (column, (_, width)) in (0u16..).zip(columns) {
        sheet.set_column_width(column, *width)?;
    }
    let headers: Vec<_> = columns.iter().map(|(header, _)| *header).collect();
    write_header(sheet, &headers)
}

fn write_summary(sheet: &mut Worksheet, project: &ProjectDetail) -> XlsxResult {
    let summary = &project.summary;
    sheet.set_name(SUMMARY_SHEET)?;
    sheet.set_column_width(0, 26)?;
    sheet.set_column_width(1, 56)?;
    for (row, label) in (0u32..).zip([
        "プロジェクト名",
        "説明",
        "生産性（人日/FP）",
        "合計 FP",
        "合計 工数（人日）",
    ]) {
        sheet.write_string(row, 0, label)?;
    }
    sheet.write_string(0, 1, &summary.name)?;
    sheet.write_string(1, 1, &summary.description)?;
    sheet.write_number(2, 1, summary.productivity)?;
    write_formula(
        sheet,
        3,
        1,
        &format!("SUM('{ENTRIES_SHEET}'!H2:H1048576)"),
        summary.totals.total_function_points,
    )?;
    write_formula(sheet, 4, 1, "B4 * B3", summary.totals.estimated_effort_days)
}

fn write_entries(
    sheet: &mut Worksheet,
    project: &ProjectDetail,
    options: AnalyzeOptions<'_>,
) -> XlsxResult {
    let weights = options.resolved_weight_table();
    let productivity = project.summary.productivity;
    sheet.set_name(ENTRIES_SHEET)?;
    write_columns(sheet, &ENTRY_COLUMNS)?;

    for (row, entry) in (1u32..).zip(&project.entries) {
        let number = row as usize + 1;
        sheet.write_number(row, 0, row)?;
        sheet.write_string(row, 1, &entry.name)?;
        sheet.write_string(row, 2, entry.function_type.as_str())?;
        sheet.write_number(row, 3, entry.det)?;
        sheet.write_number(row, 4, entry.reference_count)?;
        write_formula(
            sheet,
            row,
            5,
            &difficulty_formula(number),
            entry.difficulty.as_str(),
        )?;
        write_formula(
            sheet,
            row,
            6,
            &weight_formula(number),
            weights.get(entry.function_type, entry.difficulty),
        )?;
        write_formula(sheet, row, 7, &format!("G{number}"), entry.function_points)?;
        write_formula(
            sheet,
            row,
            8,
            &format!("'{SUMMARY_SHEET}'!$B$3"),
            productivity,
        )?;
        write_formula(
            sheet,
            row,
            9,
            &format!("H{number} * '{SUMMARY_SHEET}'!$B$3"),
            to_fixed_2(entry.function_points * productivity),
        )?;
        // 空文字はセルを作らない（Excel 上は空欄）。
        sheet.write_string(row, 10, &entry.note)?;
    }
    Ok(())
}

fn write_weights(sheet: &mut Worksheet, options: AnalyzeOptions<'_>) -> XlsxResult {
    let weights = options.resolved_weight_table();
    sheet.set_name(WEIGHTS_SHEET)?;
    let mut headers = vec!["機能種別"];
    headers.extend(COMPLEXITY_LEVELS.map(|level| level.as_str()));
    write_header(sheet, &headers)?;

    for (row, function_type) in (1u32..).zip(FUNCTION_TYPES) {
        sheet.write_string(row, 0, function_type.as_str())?;
        for (column, level) in (1u16..).zip(COMPLEXITY_LEVELS) {
            sheet.write_number(row, column, weights.get(function_type, level))?;
        }
    }
    Ok(())
}

fn write_difficulty_rules(sheet: &mut Worksheet, options: AnalyzeOptions<'_>) -> XlsxResult {
    sheet.set_name(DIFFICULTY_RULES_SHEET)?;
    write_columns(sheet, &DIFFICULTY_RULE_COLUMNS)?;

    for (row, rule) in (1u32..).zip(options.resolved_difficulty_rules()) {
        sheet.write_string(row, 0, rule.function_type.as_str())?;
        for (column, bound) in (1u16..).zip(rule.det.into_iter().chain(rule.reference)) {
            sheet.write_number(row, column, bound)?;
        }
    }
    Ok(())
}

fn build(
    project: &ProjectDetail,
    options: AnalyzeOptions<'_>,
) -> std::result::Result<Vec<u8>, XlsxError> {
    // rust_xlsxwriter は自動計算モードで fullCalcOnLoad を書き出す。
    let mut workbook = Workbook::new();
    workbook.set_properties(&DocProperties::new().set_author("FP Studio"));

    write_summary(workbook.add_worksheet(), project)?;
    write_entries(workbook.add_worksheet(), project, options)?;
    write_weights(workbook.add_worksheet(), options)?;
    write_difficulty_rules(workbook.add_worksheet(), options)?;

    workbook.save_to_buffer()
}

/// `.xlsx` の内容を返す。`options` には設定に保持された難易度ルールと重みを渡す。
/// 同梱する表は、欠けた項目を IFPUG 標準値で補った後の値にする。
pub fn build_project_workbook(
    project: &ProjectDetail,
    options: AnalyzeOptions<'_>,
) -> Result<Vec<u8>> {
    build(project, options).map_err(|error| StudioError::new(error.to_string()))
}

#[cfg(test)]
mod tests {
    use std::collections::HashMap;
    use std::io::{Cursor, Read};

    use serde_json::json;
    use zip::ZipArchive;

    use super::*;
    use crate::domain::fp::{
        ComplexityLevel, DEFAULT_DIFFICULTY_RULES, DEFAULT_WEIGHT_TABLE, DifficultyRule,
        FunctionEntry, FunctionType, ProjectRecord, StudioSettings, WeightRow, WeightTable,
        analyze_function_point, build_project_summary, resolve_weight_table,
    };

    #[derive(Debug, Default, Clone)]
    struct Cell {
        value: String,
        formula: Option<String>,
        style: usize,
    }

    /// 保存した `.xlsx` を読み直した内容。
    struct Book {
        sheet_names: Vec<String>,
        sheets: Vec<HashMap<String, Cell>>,
        bold_styles: Vec<bool>,
        parts: HashMap<String, String>,
    }

    impl Book {
        fn open(bytes: Vec<u8>) -> Self {
            let mut archive = ZipArchive::new(Cursor::new(bytes)).unwrap();
            let mut parts = HashMap::new();
            for index in 0..archive.len() {
                let mut file = archive.by_index(index).unwrap();
                let name = file.name().unwrap().into_owned();
                if name.ends_with(".xml") {
                    let mut text = String::new();
                    file.read_to_string(&mut text).unwrap();
                    parts.insert(name, text);
                }
            }
            let parse = |name: &str| roxmltree::Document::parse(&parts[name]).unwrap();
            let text_of = |node: roxmltree::Node<'_, '_>| -> String {
                node.descendants()
                    .filter(|child| child.has_tag_name_local("t"))
                    .filter_map(|child| child.text())
                    .collect()
            };

            let shared: Vec<String> = parts
                .get("xl/sharedStrings.xml")
                .map(|_| {
                    parse("xl/sharedStrings.xml")
                        .descendants()
                        .filter(|node| node.has_tag_name_local("si"))
                        .map(text_of)
                        .collect()
                })
                .unwrap_or_default();

            let sheet_names: Vec<String> = parse("xl/workbook.xml")
                .descendants()
                .filter(|node| node.has_tag_name_local("sheet"))
                .map(|node| node.attribute("name").unwrap().to_string())
                .collect();

            let sheets = (1..=sheet_names.len())
                .map(|index| {
                    parse(&format!("xl/worksheets/sheet{index}.xml"))
                        .descendants()
                        .filter(|node| node.has_tag_name_local("c"))
                        .map(|node| {
                            let child = |name| {
                                node.children()
                                    .find(|c| c.has_tag_name_local(name))
                                    .map(|c| c.text().unwrap_or_default().to_string())
                            };
                            let raw = child("v").unwrap_or_default();
                            let value = if node.attribute("t") == Some("s") {
                                shared[raw.parse::<usize>().unwrap()].clone()
                            } else {
                                raw
                            };
                            let cell = Cell {
                                value,
                                formula: child("f"),
                                style: node.attribute("s").map_or(0, |s| s.parse().unwrap()),
                            };
                            (node.attribute("r").unwrap().to_string(), cell)
                        })
                        .collect()
                })
                .collect();

            let styles = parse("xl/styles.xml");
            let section = |name| {
                styles
                    .descendants()
                    .find(|node| node.has_tag_name_local(name))
                    .unwrap()
                    .children()
                    .filter(|node| node.is_element())
            };
            let bold_fonts: Vec<bool> = section("fonts")
                .map(|font| font.children().any(|c| c.has_tag_name_local("b")))
                .collect();
            let bold_styles = section("cellXfs")
                .map(|xf| bold_fonts[xf.attribute("fontId").unwrap().parse::<usize>().unwrap()])
                .collect();

            Self {
                sheet_names,
                sheets,
                bold_styles,
                parts,
            }
        }

        fn cell(&self, sheet: &str, reference: &str) -> Cell {
            let index = self
                .sheet_names
                .iter()
                .position(|name| name == sheet)
                .unwrap();
            self.sheets[index]
                .get(reference)
                .cloned()
                .unwrap_or_default()
        }

        fn value(&self, sheet: &str, reference: &str) -> String {
            self.cell(sheet, reference).value
        }

        fn formula(&self, sheet: &str, reference: &str) -> String {
            self.cell(sheet, reference).formula.unwrap_or_default()
        }

        fn row(&self, sheet: &str, row: usize, columns: &str) -> Vec<String> {
            columns
                .chars()
                .map(|column| self.value(sheet, &format!("{column}{row}")))
                .collect()
        }
    }

    trait LocalName {
        fn has_tag_name_local(&self, name: &str) -> bool;
    }

    impl LocalName for roxmltree::Node<'_, '_> {
        fn has_tag_name_local(&self, name: &str) -> bool {
            self.is_element() && self.tag_name().name() == name
        }
    }

    fn entry(id: &str, function_type: FunctionType, det: f64, reference: f64) -> FunctionEntry {
        let analysis =
            analyze_function_point(function_type, det, reference, AnalyzeOptions::default());
        FunctionEntry {
            id: id.into(),
            project_id: "project-1".into(),
            name: format!("機能-{id}"),
            function_type,
            det,
            reference_count: reference,
            difficulty: analysis.difficulty,
            function_points: analysis.function_points,
            note: String::new(),
            created_at: "2026-01-01T00:00:00.000Z".into(),
            updated_at: "2026-01-01T00:00:00.000Z".into(),
        }
    }

    fn simple_entry() -> FunctionEntry {
        entry("1", FunctionType::EI, 5.0, 2.0)
    }

    fn project_with(
        entries: Vec<FunctionEntry>,
        productivity: f64,
        description: &str,
    ) -> ProjectDetail {
        let record = ProjectRecord {
            id: "project-1".into(),
            name: "販売管理システム".into(),
            description: description.into(),
            created_at: "2026-01-01T00:00:00.000Z".into(),
            updated_at: "2026-01-01T00:00:00.000Z".into(),
            productivity: Some(productivity),
        };
        ProjectDetail {
            summary: build_project_summary(record, productivity, &entries),
            entries,
        }
    }

    fn project(entries: Vec<FunctionEntry>) -> ProjectDetail {
        project_with(entries, 1.5, "受注から請求までの見積")
    }

    fn book(project: &ProjectDetail, options: AnalyzeOptions<'_>) -> Book {
        Book::open(build_project_workbook(project, options).unwrap())
    }

    fn default_book(entries: Vec<FunctionEntry>) -> Book {
        book(&project(entries), AnalyzeOptions::default())
    }

    mod 既定のエクスポートファイル名 {
        use super::*;

        fn assert_dated(file_name: &str, stem: &str) {
            let rest = file_name
                .strip_prefix(&format!("{stem}-"))
                .unwrap_or_else(|| panic!("{file_name}"));
            let date = rest.strip_suffix(".xlsx").unwrap();
            assert!(chrono::NaiveDate::parse_from_str(date, "%Y-%m-%d").is_ok());
        }

        #[test]
        fn プロジェクト名に日付を付ける() {
            assert_dated(&default_export_file_name("販売管理"), "販売管理");
        }

        #[test]
        fn 使えない文字はアンダースコアへ置き換える() {
            assert_dated(
                &default_export_file_name("見積<>:\"/\\|?*版"),
                "見積_________版",
            );
            assert_dated(&default_export_file_name("a\0b"), "a_b");
        }

        #[test]
        fn 連続する空白は1つにまとめ前後は除去する() {
            assert_dated(&default_export_file_name("  受注   管理  "), "受注 管理");
        }

        #[test]
        fn 名前が空なら_project_にする() {
            assert_dated(&default_export_file_name("   "), "project");
            assert_dated(&default_export_file_name(""), "project");
        }
    }

    mod ワークブックの構築 {
        use super::*;

        #[test]
        fn 四つのシートを作る() {
            assert_eq!(
                default_book(vec![simple_entry()]).sheet_names,
                ["Summary", "Function Entries", "Weights", "Difficulty Rules"]
            );
        }

        #[test]
        fn summary_にプロジェクト情報と合計の数式を書き込む() {
            let detail = project_with(
                vec![
                    entry("1", FunctionType::EI, 12.0, 2.0),
                    entry("2", FunctionType::ILF, 30.0, 3.0),
                ],
                1.25,
                "受注から請求までの見積",
            );
            let book = book(&detail, AnalyzeOptions::default());

            assert_eq!(book.value("Summary", "A1"), "プロジェクト名");
            assert_eq!(book.value("Summary", "B1"), "販売管理システム");
            assert_eq!(book.value("Summary", "B2"), "受注から請求までの見積");
            assert_eq!(book.value("Summary", "B3"), "1.25");
            assert_eq!(
                book.formula("Summary", "B4"),
                "SUM('Function Entries'!H2:H1048576)"
            );
            assert_eq!(book.value("Summary", "B4"), "14");
            assert_eq!(book.formula("Summary", "B5"), "B4 * B3");
            assert_eq!(book.value("Summary", "B5"), "17.5");
        }

        #[test]
        fn 説明が空なら説明セルは空になる() {
            let book = book(
                &project_with(vec![simple_entry()], 1.5, ""),
                AnalyzeOptions::default(),
            );
            assert_eq!(book.value("Summary", "B2"), "");
        }

        #[test]
        fn 機能行の結果値が算出結果と一致する() {
            let entries = vec![
                entry("1", FunctionType::EI, 12.0, 2.0),
                entry("2", FunctionType::EO, 20.0, 4.0),
                entry("3", FunctionType::ILF, 30.0, 3.0),
            ];
            let book = book(
                &project_with(entries.clone(), 2.0, ""),
                AnalyzeOptions::default(),
            );

            for (row, entry) in (2..).zip(entries) {
                let cell = |column| book.value("Function Entries", &format!("{column}{row}"));
                assert_eq!(cell('F'), entry.difficulty.as_str());
                assert_eq!(
                    cell('G'),
                    DEFAULT_WEIGHT_TABLE
                        .get(entry.function_type, entry.difficulty)
                        .to_string()
                );
                assert_eq!(cell('H'), entry.function_points.to_string());
                assert_eq!(cell('I'), "2");
                assert_eq!(cell('J'), (entry.function_points * 2.0).to_string());
            }
        }

        #[test]
        fn 難易度の数式は_det_を未満で参照数を以下で比較する() {
            let formula = default_book(vec![simple_entry()]).formula("Function Entries", "F2");
            assert!(formula.contains("det<INDEX("));
            assert!(!formula.contains("det<="));
            assert!(formula.contains("ref<=INDEX("));
        }

        #[test]
        fn 数式を指定の保存形式とセル参照で書き出す() {
            let book = default_book(vec![simple_entry()]);
            let formula = |reference| book.formula("Function Entries", reference);

            assert_eq!(
                formula("G2"),
                "INDEX('Weights'!$B$2:$D$6, MATCH(C2, 'Weights'!$A$2:$A$6, 0), MATCH(F2, 'Weights'!$B$1:$D$1, 0))"
            );
            assert_eq!(
                formula("F2"),
                r#"_xlfn.LET(
_xlpm.fnType, C2,
_xlpm.det, D2,
_xlpm.ref, E2,
_xlpm.rowIndex, MATCH(_xlpm.fnType, 'Difficulty Rules'!$A$2:$A$6, 0),
_xlpm.detBucket, IF(_xlpm.det<INDEX('Difficulty Rules'!$B$2:$B$6, _xlpm.rowIndex), 0, IF(_xlpm.det<INDEX('Difficulty Rules'!$C$2:$C$6, _xlpm.rowIndex), 1, 2)),
_xlpm.refBucket, IF(_xlpm.ref<=INDEX('Difficulty Rules'!$D$2:$D$6, _xlpm.rowIndex), 0, IF(_xlpm.ref<=INDEX('Difficulty Rules'!$E$2:$E$6, _xlpm.rowIndex), 1, 2)),
_xlpm.matrix, {"Low","Low","Average";"Low","Average","High";"Average","High","High"},
INDEX(_xlpm.matrix, _xlpm.refBucket+1, _xlpm.detBucket+1)
)"#
            );
            assert_eq!(formula("H2"), "G2");
            assert_eq!(formula("I2"), "'Summary'!$B$3");
            assert_eq!(formula("J2"), "H2 * 'Summary'!$B$3");
        }

        #[test]
        fn weights_に標準の重みを書き出す() {
            let book = default_book(vec![simple_entry()]);
            assert_eq!(
                book.row("Weights", 1, "ABCD"),
                ["機能種別", "Low", "Average", "High"]
            );
            for (row, t) in (2..).zip(FUNCTION_TYPES) {
                let weights = DEFAULT_WEIGHT_TABLE.row(t);
                assert_eq!(
                    book.row("Weights", row, "ABCD"),
                    [
                        t.as_str().to_string(),
                        weights.low.to_string(),
                        weights.average.to_string(),
                        weights.high.to_string()
                    ]
                );
            }
        }

        #[test]
        fn difficulty_rules_に標準の閾値を書き出す() {
            let book = default_book(vec![simple_entry()]);
            for (row, rule) in (2..).zip(DEFAULT_DIFFICULTY_RULES) {
                assert_eq!(
                    book.row("Difficulty Rules", row, "ABCDE"),
                    [
                        rule.function_type.as_str().to_string(),
                        rule.det[0].to_string(),
                        rule.det[1].to_string(),
                        rule.reference[0].to_string(),
                        rule.reference[1].to_string()
                    ]
                );
            }
        }

        #[test]
        fn 機能が0件でもシート構成と合計数式を維持する() {
            let book = default_book(vec![]);
            assert_eq!(book.sheet_names.len(), 4);
            assert_eq!(
                book.formula("Summary", "B4"),
                "SUM('Function Entries'!H2:H1048576)"
            );
            assert!(
                book.sheets[1]
                    .keys()
                    .all(|key| { key.trim_start_matches(|c: char| c.is_ascii_uppercase()) == "1" })
            );
        }
    }

    mod 設定の難易度ルールと重みの同梱 {
        use super::*;

        fn custom() -> StudioSettings {
            StudioSettings {
                difficulty_rules: vec![
                    DifficultyRule {
                        function_type: FunctionType::EI,
                        det: [3.0, 9.0],
                        reference: [0.0, 1.0],
                    },
                    DifficultyRule {
                        function_type: FunctionType::EO,
                        det: [7.0, 21.0],
                        reference: [2.0, 4.0],
                    },
                ],
                weight_table: WeightTable {
                    ei: WeightRow {
                        low: 30.0,
                        average: 40.0,
                        high: 60.0,
                    },
                    ..DEFAULT_WEIGHT_TABLE
                },
                ..StudioSettings::default()
            }
        }

        #[test]
        fn weights_に設定の重みを書き出す() {
            let settings = custom();
            let book = book(&project(vec![]), AnalyzeOptions::from(&settings));
            assert_eq!(book.row("Weights", 2, "ABCD"), ["EI", "30", "40", "60"]);
            assert_eq!(book.row("Weights", 3, "ABCD"), ["EO", "4", "5", "7"]);
        }

        #[test]
        fn difficulty_rules_に設定値を書き出し欠けた分は標準値で補う() {
            let settings = custom();
            let book = book(&project(vec![]), AnalyzeOptions::from(&settings));
            for (row, expected) in [
                (2, ["EI", "3", "9", "0", "1"]),
                (3, ["EO", "7", "21", "2", "4"]),
                (4, ["EQ", "6", "20", "1", "3"]),
                (5, ["ILF", "20", "51", "1", "5"]),
                (6, ["EIF", "20", "51", "1", "5"]),
            ] {
                assert_eq!(book.row("Difficulty Rules", row, "ABCDE"), expected);
            }
        }

        #[test]
        fn 重みの欠けた項目は標準値で補い空のセルを作らない() {
            let weights = resolve_weight_table(Some(&json!({ "EI": { "Low": 30 } })));
            let book = book(
                &project(vec![]),
                AnalyzeOptions {
                    difficulty_rules: None,
                    weight_table: Some(&weights),
                },
            );
            assert_eq!(book.row("Weights", 2, "ABCD"), ["EI", "30", "4", "6"]);
            assert_eq!(book.row("Weights", 6, "ABCD"), ["EIF", "5", "7", "10"]);
        }

        #[test]
        fn 重みセルの結果値は設定の重みになる() {
            let high = FunctionEntry {
                difficulty: ComplexityLevel::High,
                function_points: 60.0,
                ..simple_entry()
            };
            let settings = custom();
            let book = book(&project(vec![high]), AnalyzeOptions::from(&settings));
            assert_eq!(book.value("Function Entries", "G2"), "60");
        }
    }

    mod 備考と書式 {
        use super::*;

        #[test]
        fn k_列に見出しと備考を書き出す() {
            let noted = FunctionEntry {
                note: "画面A-01 の登録処理".into(),
                ..simple_entry()
            };
            let book = default_book(vec![noted, entry("2", FunctionType::EO, 5.0, 2.0)]);
            assert_eq!(book.value("Function Entries", "K1"), "備考");
            assert_eq!(book.value("Function Entries", "K2"), "画面A-01 の登録処理");
            assert_eq!(book.value("Function Entries", "K3"), "");
        }

        #[test]
        fn a_から_j_列の見出しは変わらない() {
            assert_eq!(
                default_book(vec![]).row("Function Entries", 1, "ABCDEFGHIJK"),
                [
                    "No.",
                    "機能名",
                    "機能種別",
                    "DET",
                    "FTR/RET",
                    "難易度",
                    "重み",
                    "FP",
                    "生産性（人日/FP）",
                    "工数（人日）",
                    "備考"
                ]
            );
        }

        #[test]
        fn 表の見出し行だけを太字にする() {
            let book = default_book(vec![simple_entry()]);
            let bold = |sheet, reference| book.bold_styles[book.cell(sheet, reference).style];
            for sheet in ["Function Entries", "Weights", "Difficulty Rules"] {
                assert!(bold(sheet, "A1"), "{sheet}");
                assert!(!bold(sheet, "A2"), "{sheet}");
            }
            assert!(!bold("Summary", "A1"));
        }

        #[test]
        fn 列幅を設定する() {
            let book = default_book(vec![]);
            let widths = |index: usize| -> Vec<u32> {
                let xml = &book.parts[&format!("xl/worksheets/sheet{index}.xml")];
                let document = roxmltree::Document::parse(xml).unwrap();
                document
                    .descendants()
                    .filter(|node| node.has_tag_name_local("col"))
                    .flat_map(|node| {
                        let number = |name| node.attribute(name).unwrap().parse::<u32>().unwrap();
                        // 保存される幅には Excel の余白（1 未満）が加わる。
                        let width = node.attribute("width").unwrap().parse::<f64>().unwrap();
                        std::iter::repeat_n(
                            width.floor() as u32,
                            (number("max") - number("min") + 1) as usize,
                        )
                    })
                    .collect()
            };

            assert_eq!(widths(1), [26, 56]);
            assert_eq!(widths(2), ENTRY_COLUMNS.map(|(_, width)| width));
            assert_eq!(widths(4), DIFFICULTY_RULE_COLUMNS.map(|(_, width)| width));
        }

        #[test]
        fn 開いたときに全体を再計算する() {
            assert!(
                default_book(vec![]).parts["xl/workbook.xml"].contains(r#"fullCalcOnLoad="1""#)
            );
        }

        #[test]
        fn 工数の丸めは_javascript_の_to_fixed_と同じ() {
            assert_eq!(to_fixed_2(0.125), 0.13);
            assert_eq!(to_fixed_2(1.005), 1.0);
            assert_eq!(to_fixed_2(17.5), 17.5);
        }
    }
}

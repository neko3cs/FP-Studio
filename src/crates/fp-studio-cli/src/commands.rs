//! CLI の引数解析と各コマンドの実行（`main/cli/commands.ts` の移植）。

use std::collections::HashMap;
use std::path::PathBuf;

use serde::Serialize;
use serde_json::Value;

use fp_studio_core::domain::fp::{
    AnalyzeOptions, CreateFunctionEntryInput, CreateProjectInput, DeleteFunctionEntryInput,
    DuplicateProjectInput, FUNCTION_TYPES, FunctionType, ProjectDetail, RenameProjectInput,
    UpdateFunctionEntryInput, UpdateProjectProductivityInput, UpdateSettingsInput, parse_number,
};
use fp_studio_core::domain::{Result, StudioError};
use fp_studio_core::export::build_project_workbook;
use fp_studio_core::repositories::StudioRepository;
use fp_studio_core::services::{StudioService, preview_function_entry};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Action {
    ProjectList,
    ProjectGet,
    ProjectCreate,
    ProjectRename,
    ProjectDuplicate,
    ProjectDelete,
    ProjectSetProductivity,
    ProjectExport,
    FunctionList,
    FunctionAdd,
    FunctionEdit,
    FunctionDelete,
    FunctionPreview,
    SettingsGet,
    SettingsSetDefaultProductivity,
}

struct Command {
    group: &'static str,
    name: &'static str,
    action: Action,
    description: &'static str,
    required: &'static [&'static str],
    optional: &'static [&'static str],
    /// `required` と同じ順の使用例。足りない分はオプション名から作る。
    example: &'static [&'static str],
    writes: bool,
}

const COMMAND: Command = Command {
    group: "",
    name: "",
    action: Action::ProjectList,
    description: "",
    required: &[],
    optional: &[],
    example: &[],
    writes: false,
};

const GROUPS: [&str; 3] = ["project", "function", "settings"];

const COMMANDS: [Command; 15] = [
    Command {
        group: "project",
        name: "list",
        action: Action::ProjectList,
        description: "プロジェクト一覧と各プロジェクトの集計を取得する",
        ..COMMAND
    },
    Command {
        group: "project",
        name: "get",
        action: Action::ProjectGet,
        description: "指定したプロジェクトの詳細・機能一覧・集計を取得する",
        required: &["project-id"],
        ..COMMAND
    },
    Command {
        group: "project",
        name: "create",
        action: Action::ProjectCreate,
        description: "プロジェクトを作成する",
        required: &["name"],
        optional: &["description"],
        example: &["受注管理"],
        writes: true,
    },
    Command {
        group: "project",
        name: "rename",
        action: Action::ProjectRename,
        description: "プロジェクト名を変更する",
        required: &["project-id", "name"],
        example: &["PROJECT_ID", "受注管理"],
        writes: true,
        ..COMMAND
    },
    Command {
        group: "project",
        name: "duplicate",
        action: Action::ProjectDuplicate,
        description: "機能と生産性を含めてプロジェクトを複製する",
        required: &["project-id"],
        writes: true,
        ..COMMAND
    },
    Command {
        group: "project",
        name: "delete",
        action: Action::ProjectDelete,
        description: "プロジェクトと所属する機能を削除する",
        required: &["project-id"],
        writes: true,
        ..COMMAND
    },
    Command {
        group: "project",
        name: "set-productivity",
        action: Action::ProjectSetProductivity,
        description: "プロジェクトの生産性を設定する",
        required: &["project-id", "productivity"],
        example: &["PROJECT_ID", "1.5"],
        writes: true,
        ..COMMAND
    },
    Command {
        group: "project",
        name: "export",
        action: Action::ProjectExport,
        description: "プロジェクトを Excel に出力する",
        required: &["project-id", "output"],
        example: &["PROJECT_ID", "\"受注見積り.xlsx\""],
        ..COMMAND
    },
    Command {
        group: "function",
        name: "list",
        action: Action::FunctionList,
        description: "指定したプロジェクトの機能一覧を取得する",
        required: &["project-id"],
        ..COMMAND
    },
    Command {
        group: "function",
        name: "add",
        action: Action::FunctionAdd,
        description: "機能を登録し、更新後のプロジェクト詳細を返す",
        required: &["project-id", "name", "type", "det", "reference-count"],
        optional: &["note"],
        example: &["PROJECT_ID", "受注登録", "EI", "4", "1"],
        writes: true,
    },
    Command {
        group: "function",
        name: "edit",
        action: Action::FunctionEdit,
        description: "機能の入力項目を置き換え、更新後のプロジェクト詳細を返す",
        required: &[
            "project-id",
            "entry-id",
            "name",
            "type",
            "det",
            "reference-count",
        ],
        optional: &["note"],
        example: &["PROJECT_ID", "ENTRY_ID", "受注登録", "EI", "4", "1"],
        writes: true,
    },
    Command {
        group: "function",
        name: "delete",
        action: Action::FunctionDelete,
        description: "機能を削除し、更新後のプロジェクト詳細を返す",
        required: &["project-id", "entry-id"],
        writes: true,
        ..COMMAND
    },
    Command {
        group: "function",
        name: "preview",
        action: Action::FunctionPreview,
        description: "保存せずに難易度と FP を算出する",
        required: &["type", "det", "reference-count"],
        example: &["EI", "4", "1"],
        ..COMMAND
    },
    Command {
        group: "settings",
        name: "get",
        action: Action::SettingsGet,
        description: "デフォルト生産性と読み取り専用の IFPUG 難易度ルール・重み表を取得する",
        ..COMMAND
    },
    Command {
        group: "settings",
        name: "set-default-productivity",
        action: Action::SettingsSetDefaultProductivity,
        description: "以後に作成するプロジェクトのデフォルト生産性を設定する",
        required: &["productivity"],
        example: &["1.5"],
        writes: true,
        ..COMMAND
    },
];

const OUTPUT_HELP: [&str; 4] = [
    "標準出力: 成功時は JSON（--help はテキスト）。プロジェクト削除の成功は {\"ok\":true}。",
    "標準エラー: 失敗時は {\"error\":\"メッセージ\"}。終了コード: 0 成功、1 操作エラー、2 引数エラー。",
    "確認プロンプトはありません。削除は指定した ID に対して即座に実行されます。",
    "ヘルプ: --help または -h。ハイフンから始まる値は --名前=値 で指定してください。",
];

fn option_help(name: &str) -> &'static str {
    match name {
        "project-id" => "プロジェクト ID（project list の id）",
        "entry-id" => "機能 ID（function list の id）",
        "name" => "名称（空白のみは不可）",
        "description" => "プロジェクトの説明（省略時は空文字）",
        "type" => "Function Type（EI, EO, EQ, ILF, EIF）",
        "det" => "DET（1 以上の整数）",
        "reference-count" => "FTR（EI/EO/EQ）または RET（ILF/EIF）。0 以上の整数",
        "note" => "備考（省略時は空文字）",
        "productivity" => "生産性（人日/FP）。小数第2位に丸めた結果が 0 より大きい数値",
        "output" => "出力先の .xlsx パス（親ディレクトリは作成済みで、ファイルは未作成）",
        _ => "",
    }
}

fn root_help() -> String {
    let mut lines = vec![
        "使用法: fp-studio <project|function|settings> <command> [options]".to_string(),
        "各コマンドのオプションと使用例: fp-studio <group> <command> --help".into(),
        "例: fp-studio project list".into(),
        String::new(),
    ];
    lines.extend(
        COMMANDS
            .iter()
            .map(|c| format!("  {} {}  {}", c.group, c.name, c.description)),
    );
    lines.push(String::new());
    lines.extend(OUTPUT_HELP.map(String::from));
    lines.push(
        "データ保存先は GUI と共通です。FP_STUDIO_APP_DATA_PATH に絶対パスを指定して変更できます。"
            .into(),
    );
    lines.join("\n")
}

fn group_help(group: &str) -> String {
    let mut lines = vec![format!("使用法: fp-studio {group} <command> [options]")];
    lines.extend(
        COMMANDS
            .iter()
            .filter(|c| c.group == group)
            .map(|c| format!("  {}  {}", c.name, c.description)),
    );
    lines.push(format!("詳細: fp-studio {group} <command> --help"));
    lines.push(String::new());
    lines.extend(OUTPUT_HELP.map(String::from));
    lines.join("\n")
}

fn command_help(command: &Command) -> String {
    let prefix = format!("fp-studio {} {}", command.group, command.name);
    let mut usage = vec![prefix.clone()];
    usage.extend(command.required.iter().map(|o| format!("--{o} <値>")));
    usage.extend(command.optional.iter().map(|o| format!("[--{o} <値>]")));
    let mut example = vec![prefix];
    example.extend(command.required.iter().enumerate().map(|(index, option)| {
        let value = command.example.get(index).map_or_else(
            || option.to_uppercase().replace('-', "_"),
            |v| v.to_string(),
        );
        format!("--{option} {value}")
    }));

    let mut lines = vec![
        command.description.to_string(),
        format!("使用法: {}", usage.join(" ")),
    ];
    lines.extend(
        command
            .required
            .iter()
            .map(|o| format!("  --{o}  必須。 {}", option_help(o))),
    );
    lines.extend(
        command
            .optional
            .iter()
            .map(|o| format!("  --{o}  任意。 {}", option_help(o))),
    );
    lines.push(format!("例: {}", example.join(" ")));
    lines.push(String::new());
    lines.extend(OUTPUT_HELP.map(String::from));
    lines.join("\n")
}

pub enum Parsed {
    Help(String),
    Run(Invocation),
}

/// 検証済みの引数を持つ、実行前のコマンド。
pub struct Invocation {
    command: &'static Command,
    values: HashMap<&'static str, String>,
}

/// 実行結果。ファイル出力はトランザクションの外で呼び出し元が行う。
#[derive(Debug)]
pub enum Outcome {
    Json(Value),
    Done,
    Export { output: PathBuf, bytes: Vec<u8> },
}

fn is_help(arg: &str) -> bool {
    arg == "--help" || arg == "-h"
}

/// `(オプション, ヘルプ指定の有無)` を返す。構文の誤りはヘルプ指定があってもエラーにする。
fn parse_options(
    command: &Command,
    args: &[String],
) -> Result<(Vec<(&'static str, String)>, bool)> {
    let mut options = Vec::new();
    let mut help = false;
    let mut rest = args.iter();
    while let Some(arg) = rest.next() {
        if is_help(arg) {
            help = true;
            continue;
        }
        let Some(option) = arg.strip_prefix("--").filter(|option| !option.is_empty()) else {
            if arg == "--" && rest.len() == 0 {
                break;
            }
            return Err(StudioError::new(format!(
                "不明な引数です: {arg}。--help を参照してください。"
            )));
        };
        let (name, inline) = match option.split_once('=') {
            Some((name, value)) => (name, Some(value)),
            None => (option, None),
        };
        let Some(&name) = command
            .required
            .iter()
            .chain(command.optional)
            .find(|known| **known == name)
        else {
            return Err(StudioError::new(format!(
                "不明なオプションです: --{name}。--help を参照してください。"
            )));
        };
        let value = match inline {
            Some(value) => value.to_string(),
            None => match rest.next() {
                Some(value) if value == "-" || !value.starts_with('-') => value.clone(),
                _ => {
                    return Err(StudioError::new(format!(
                        "--{name} の値がありません。ハイフンから始まる値は --{name}=値 で指定してください。"
                    )));
                }
            },
        };
        options.push((name, value));
    }
    Ok((options, help))
}

pub fn parse_command(args: &[String]) -> Result<Parsed> {
    let Some(group) = args.first() else {
        return Ok(Parsed::Help(root_help()));
    };
    if args.len() == 1 && is_help(group) {
        return Ok(Parsed::Help(root_help()));
    }
    if !GROUPS.contains(&group.as_str()) {
        return Err(StudioError::new(format!(
            "不明なコマンドグループ: {group}。--help を参照してください。"
        )));
    }
    let Some(name) = args.get(1) else {
        return Ok(Parsed::Help(group_help(group)));
    };
    if args.len() == 2 && is_help(name) {
        return Ok(Parsed::Help(group_help(group)));
    }
    let command = COMMANDS
        .iter()
        .find(|c| c.group == group && c.name == name)
        .ok_or_else(|| {
            StudioError::new(format!(
                "不明なコマンド: {group} {name}。--help を参照してください。"
            ))
        })?;

    let (options, help) = parse_options(command, &args[2..])?;
    if help {
        return Ok(Parsed::Help(command_help(command)));
    }

    let mut values = HashMap::new();
    for (option, value) in options {
        if values.insert(option, value).is_some() {
            return Err(StudioError::new(format!("--{option} が重複しています。")));
        }
    }
    for option in command.required {
        if values
            .get(option)
            .is_none_or(|value| value.trim().is_empty())
        {
            return Err(StudioError::new(format!("--{option} は必須です。")));
        }
    }
    if values
        .get("type")
        .is_some_and(|value| FunctionType::parse(value).is_none())
    {
        return Err(StudioError::new(format!(
            "--type は {} から指定してください。",
            FUNCTION_TYPES.map(FunctionType::as_str).join(", ")
        )));
    }
    if values.get("output").is_some_and(|value| {
        !PathBuf::from(value)
            .extension()
            .is_some_and(|extension| extension.eq_ignore_ascii_case("xlsx"))
    }) {
        return Err(StudioError::new(
            "--output は .xlsx ファイルを指定してください。",
        ));
    }

    Ok(Parsed::Run(Invocation { command, values }))
}

fn json(value: impl Serialize) -> Result<Outcome> {
    serde_json::to_value(value)
        .map(Outcome::Json)
        .map_err(|error| StudioError::new(error.to_string()))
}

fn get_project<R: StudioRepository>(
    studio: &StudioService<R>,
    project_id: &str,
) -> Result<ProjectDetail> {
    studio
        .get_project_detail(project_id)?
        .ok_or_else(|| StudioError::new("対象のプロジェクトが見つかりません。"))
}

impl Invocation {
    pub fn writes(&self) -> bool {
        self.command.writes
    }

    fn value(&self, name: &str) -> String {
        self.values.get(name).cloned().unwrap_or_default()
    }

    fn number(&self, name: &str) -> f64 {
        parse_number(&self.value(name))
    }

    fn function_type(&self) -> Result<FunctionType> {
        FunctionType::parse(&self.value("type"))
            .ok_or_else(|| StudioError::new("--type は必須です。"))
    }

    fn entry_fields(&self) -> Result<CreateFunctionEntryInput> {
        Ok(CreateFunctionEntryInput {
            project_id: self.value("project-id"),
            name: self.value("name"),
            function_type: self.function_type()?,
            det: self.number("det"),
            reference_count: self.number("reference-count"),
            note: self.value("note"),
        })
    }

    pub fn run<R: StudioRepository>(&self, studio: &StudioService<R>) -> Result<Outcome> {
        let project_id = self.value("project-id");
        match self.command.action {
            Action::ProjectList => json(studio.list_projects()?),
            Action::ProjectGet => json(get_project(studio, &project_id)?),
            Action::ProjectCreate => json(studio.create_project(&CreateProjectInput {
                name: self.value("name"),
                description: self.value("description"),
            })?),
            Action::ProjectRename => json(studio.rename_project(&RenameProjectInput {
                project_id,
                name: self.value("name"),
            })?),
            Action::ProjectDuplicate => {
                json(studio.duplicate_project(&DuplicateProjectInput { project_id })?)
            }
            Action::ProjectDelete => {
                studio.delete_project(&project_id)?;
                Ok(Outcome::Done)
            }
            Action::ProjectSetProductivity => json(studio.update_project_productivity(
                &UpdateProjectProductivityInput {
                    project_id,
                    productivity: self.number("productivity"),
                },
            )?),
            Action::ProjectExport => {
                let output = std::path::absolute(self.value("output"))?;
                let project = get_project(studio, &project_id)?;
                let settings = studio.get_settings()?;
                Ok(Outcome::Export {
                    output,
                    bytes: build_project_workbook(&project, AnalyzeOptions::from(&settings))?,
                })
            }
            Action::FunctionList => json(get_project(studio, &project_id)?.entries),
            Action::FunctionAdd => json(studio.create_function_entry(&self.entry_fields()?)?),
            Action::FunctionEdit => {
                json(studio.update_function_entry(&UpdateFunctionEntryInput {
                    entry_id: self.value("entry-id"),
                    fields: self.entry_fields()?,
                })?)
            }
            Action::FunctionDelete => {
                json(studio.delete_function_entry(&DeleteFunctionEntryInput {
                    project_id,
                    entry_id: self.value("entry-id"),
                })?)
            }
            Action::FunctionPreview => json(preview_function_entry(
                self.function_type()?,
                self.number("det"),
                self.number("reference-count"),
                &studio.get_settings()?,
            )?),
            Action::SettingsGet => json(studio.get_settings()?),
            Action::SettingsSetDefaultProductivity => {
                json(studio.update_settings(&UpdateSettingsInput {
                    default_productivity: Some(self.number("productivity")),
                })?)
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse(args: &[&str]) -> Result<Parsed> {
        let args: Vec<String> = args.iter().map(|arg| arg.to_string()).collect();
        parse_command(&args)
    }

    fn help(args: &[&str]) -> String {
        match parse(args) {
            Ok(Parsed::Help(text)) => text,
            _ => panic!("ヘルプになりません: {args:?}"),
        }
    }

    fn error(args: &[&str]) -> String {
        match parse(args) {
            Err(error) => error.to_string(),
            Ok(_) => panic!("エラーになりません: {args:?}"),
        }
    }

    mod 案内するコマンドの範囲 {
        use super::*;

        #[test]
        fn ルートのヘルプはコマンド一覧を表示する() {
            for args in [&[][..], &["--help"], &["-h"]] {
                assert!(help(args).contains("function preview"));
            }
        }

        #[test]
        fn グループのヘルプはそのグループのコマンドを表示する() {
            let text = help(&["settings", "--help"]);
            assert!(text.contains("set-default-productivity"));
            assert!(!text.contains("function preview"));
        }

        #[test]
        fn 必須オプションの無いコマンドにも使用例がある() {
            assert!(help(&["project", "list", "--help"]).contains("例: fp-studio project list"));
        }

        #[test]
        fn 不明なコマンドはエラーにする() {
            assert!(error(&["missing"]).contains("不明なコマンドグループ"));
            assert!(error(&["project", "missing"]).contains("不明なコマンド"));
        }
    }

    mod サブコマンドのヘルプ {
        use super::*;

        #[test]
        fn 通常のオプションと併用してヘルプを表示できる() {
            for flag in ["--help", "-h"] {
                let text = help(&["function", "add", "--type", "EI", flag]);
                assert!(text.contains("使用法: fp-studio function add"));
                assert!(text.contains("--reference-count"));
            }
        }

        #[test]
        fn 等号で指定した_help_は名前の値として受け取る() {
            let Ok(Parsed::Run(invocation)) = parse(&["project", "create", "--name=--help"]) else {
                panic!("実行になりません");
            };
            assert!(invocation.writes());
            assert_eq!(invocation.value("name"), "--help");
        }

        #[test]
        fn 構文が不正なオプションはヘルプと併用してもエラーになる() {
            assert!(error(&["project", "list", "--typo", "--help"]).contains("--typo"));
        }
    }

    mod コマンドごとの入力制約 {
        use super::*;

        #[test]
        fn 制約に反する入力は操作を組み立てずにエラーを返す() {
            for (args, message) in [
                (&["project", "create"][..], "--name は必須"),
                (
                    &["project", "create", "--name=案件A", "--name=案件B"],
                    "--name が重複",
                ),
                (
                    &[
                        "function",
                        "preview",
                        "--type=不明",
                        "--det=1",
                        "--reference-count=0",
                    ],
                    "--type は EI, EO, EQ, ILF, EIF",
                ),
                (
                    &["project", "export", "--project-id=1", "--output=result.csv"],
                    "--output は .xlsx",
                ),
            ] {
                assert!(error(args).contains(message), "{args:?}");
            }
        }

        #[test]
        fn 値の無いオプションと余分な引数はエラーにする() {
            assert!(error(&["project", "create", "--name"]).contains("--name の値"));
            assert!(error(&["project", "create", "--name", "--help"]).contains("--name の値"));
            assert!(error(&["project", "list", "extra"]).contains("extra"));
        }

        #[test]
        fn 書き込むコマンドだけを書き込みとして扱う() {
            let writing: Vec<_> = COMMANDS
                .iter()
                .filter(|c| !c.writes)
                .map(|c| format!("{} {}", c.group, c.name))
                .collect();
            assert_eq!(
                writing,
                [
                    "project list",
                    "project get",
                    "project export",
                    "function list",
                    "function preview",
                    "settings get"
                ]
            );
        }
    }
}

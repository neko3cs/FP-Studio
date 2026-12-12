//! CLI の実行（`main/cli/index.ts` の移植）。成功は stdout の JSON、失敗は stderr の
//! `{"error": ...}`。終了コードは 0 成功、1 操作エラー、2 引数エラー。

mod commands;

use std::fs::{self, OpenOptions};
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};
use std::process::ExitCode;

use serde_json::json;

use commands::{Invocation, Outcome, Parsed, parse_command};
use fp_studio_core::app_paths;
use fp_studio_core::domain::{Result, StudioError};
use fp_studio_core::services::Studio;

const OPERATION_ERROR: u8 = 1;
const USAGE_ERROR: u8 = 2;

/// 既存のファイルは上書きしない。書き込みに失敗したら作りかけを消す。
fn write_new_file(path: &Path, bytes: &[u8]) -> Result<()> {
    let mut file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(path)
        .map_err(|error| match error.kind() {
            ErrorKind::AlreadyExists => StudioError::new(format!(
                "EEXIST: 出力先のファイルが既に存在します: {}",
                path.display()
            )),
            _ => StudioError::new(format!("{error}: {}", path.display())),
        })?;
    if let Err(error) = file.write_all(bytes) {
        drop(file);
        fs::remove_file(path)?;
        return Err(error.into());
    }
    Ok(())
}

fn execute(invocation: &Invocation, app_data_path: &Path) -> Result<String> {
    let studio = Studio::open(app_data_path)?;
    let outcome = if invocation.writes() {
        studio.write(|service| invocation.run(service))?
    } else {
        studio.read(|service| invocation.run(service))?
    };
    let payload = match outcome {
        Outcome::Json(value) => value,
        Outcome::Done => json!({ "ok": true }),
        // ファイル書き込みは DB のトランザクションの外で行う。
        Outcome::Export { output, bytes } => {
            write_new_file(&output, &bytes)?;
            json!({ "output": output.to_string_lossy() })
        }
    };
    Ok(payload.to_string())
}

/// 引数を解析して実行し、終了コードを返す。ヘルプと引数エラーでは DB を開かない。
fn run(
    args: &[String],
    app_data_path: impl FnOnce() -> Result<PathBuf>,
    stdout: &mut dyn Write,
    stderr: &mut dyn Write,
) -> u8 {
    let result = match parse_command(args) {
        Err(error) => Err((error, USAGE_ERROR)),
        Ok(Parsed::Help(text)) => Ok(text),
        Ok(Parsed::Run(invocation)) => app_data_path()
            .and_then(|path| execute(&invocation, &path))
            .map_err(|error| (error, OPERATION_ERROR)),
    };
    match result {
        // 出力先が閉じられていた場合、知らせる手段は無いので書き込みの失敗は無視する。
        Ok(text) => {
            let _ = writeln!(stdout, "{text}");
            0
        }
        Err((error, code)) => {
            let _ = writeln!(stderr, "{}", json!({ "error": error.message() }));
            code
        }
    }
}

fn main() -> ExitCode {
    let args: std::result::Result<Vec<String>, _> = std::env::args_os()
        .skip(1)
        .map(|arg| arg.into_string())
        .collect();
    let Ok(args) = args else {
        eprintln!(
            "{}",
            json!({ "error": "引数は UTF-8 で指定してください。" })
        );
        return ExitCode::from(USAGE_ERROR);
    };
    ExitCode::from(run(
        &args,
        app_paths::studio_app_data_path,
        &mut std::io::stdout().lock(),
        &mut std::io::stderr().lock(),
    ))
}

#[cfg(test)]
mod tests {
    use serde_json::Value;

    use super::*;

    struct Output {
        code: u8,
        stdout: String,
        stderr: String,
    }

    fn cli(root: &Path, args: &[&str]) -> Output {
        let args: Vec<String> = args.iter().map(|arg| arg.to_string()).collect();
        let (mut stdout, mut stderr) = (Vec::new(), Vec::new());
        let code = run(&args, || Ok(root.to_path_buf()), &mut stdout, &mut stderr);
        Output {
            code,
            stdout: String::from_utf8(stdout).unwrap(),
            stderr: String::from_utf8(stderr).unwrap(),
        }
    }

    fn success(root: &Path, args: &[&str]) -> Value {
        let output = cli(root, args);
        assert_eq!(output.code, 0, "{}", output.stderr);
        assert_eq!(output.stderr, "");
        serde_json::from_str(&output.stdout).unwrap()
    }

    fn failure(root: &Path, args: &[&str], code: u8) -> String {
        let output = cli(root, args);
        assert_eq!(output.code, code, "{}", output.stderr);
        assert_eq!(output.stdout, "");
        let error: Value = serde_json::from_str(&output.stderr).unwrap();
        error["error"].as_str().unwrap().to_string()
    }

    mod 実_sqlite_を使う実行 {
        use super::*;

        #[test]
        fn ヘルプと引数エラーはデータベースを開かない() {
            let root = tempfile::tempdir().unwrap();

            assert!(
                cli(root.path(), &["--help"])
                    .stdout
                    .contains("function preview")
            );
            assert!(failure(root.path(), &["project", "create"], 2).contains("--name"));

            assert!(!root.path().join("FP Studio").exists());
        }

        #[test]
        fn プロジェクトと機能を登録して編集し削除できる() {
            let root = tempfile::tempdir().unwrap();
            let path = root.path();
            let project = success(path, &["project", "create", "--name", "受注システム"]);
            let id = project["id"].as_str().unwrap();

            let added = success(
                path,
                &[
                    "function",
                    "add",
                    "--project-id",
                    id,
                    "--name",
                    "受注登録",
                    "--type",
                    "EI",
                    "--det",
                    "4",
                    "--reference-count",
                    "1",
                ],
            );
            assert_eq!(added["totalFunctionPoints"], 3);
            let entry_id = added["entries"][0]["id"].as_str().unwrap();
            assert_eq!(
                success(path, &["function", "list", "--project-id", id]),
                added["entries"]
            );

            let message = failure(
                path,
                &[
                    "function",
                    "add",
                    "--project-id",
                    id,
                    "--name=不正",
                    "--type=EI",
                    "--det=0",
                    "--reference-count=1",
                ],
                1,
            );
            assert_eq!(message, "DETは1以上の整数で入力してください。");
            assert_eq!(
                success(path, &["project", "get", "--project-id", id]),
                added
            );

            let edited = success(
                path,
                &[
                    "function",
                    "edit",
                    "--project-id",
                    id,
                    "--entry-id",
                    entry_id,
                    "--name",
                    "受注修正",
                    "--type",
                    "EI",
                    "--det",
                    "5",
                    "--reference-count",
                    "2",
                ],
            );
            assert_eq!(edited["totalFunctionPoints"], 4);

            let renamed = success(
                path,
                &[
                    "project",
                    "rename",
                    "--project-id",
                    id,
                    "--name",
                    "受注管理",
                ],
            );
            assert_eq!(renamed["name"], "受注管理");
            let updated = success(
                path,
                &[
                    "project",
                    "set-productivity",
                    "--project-id",
                    id,
                    "--productivity",
                    "1.5",
                ],
            );
            assert_eq!(updated["estimatedEffortDays"], 6);

            let duplicate = success(path, &["project", "duplicate", "--project-id", id]);
            assert_ne!(duplicate["id"], project["id"]);
            assert_eq!(duplicate["entries"].as_array().unwrap().len(), 1);
            let duplicate_id = duplicate["id"].as_str().unwrap();
            assert_eq!(
                success(path, &["project", "delete", "--project-id", duplicate_id]),
                json!({ "ok": true })
            );

            let deleted = success(
                path,
                &[
                    "function",
                    "delete",
                    "--project-id",
                    id,
                    "--entry-id",
                    entry_id,
                ],
            );
            assert_eq!(deleted["totalFunctionPoints"], 0);
            let list = success(path, &["project", "list"]);
            assert_eq!(list.as_array().unwrap().len(), 1);
        }

        #[test]
        fn 設定の取得と更新と試算ができる() {
            let root = tempfile::tempdir().unwrap();
            let path = root.path();

            assert_eq!(
                success(path, &["settings", "get"])["weightTable"]["EI"]["Low"],
                3
            );
            assert_eq!(
                success(
                    path,
                    &[
                        "settings",
                        "set-default-productivity",
                        "--productivity",
                        "2.5"
                    ]
                )["defaultProductivity"],
                2.5
            );
            assert_eq!(
                success(
                    path,
                    &[
                        "function",
                        "preview",
                        "--type",
                        "EI",
                        "--det",
                        "4",
                        "--reference-count",
                        "1"
                    ]
                ),
                json!({ "difficulty": "Low", "functionPoints": 3 })
            );
            assert_eq!(success(path, &["project", "list"]), json!([]));
        }

        #[test]
        fn excel_を書き出し既存ファイルは上書きしない() {
            let root = tempfile::tempdir().unwrap();
            let path = root.path();
            let project = success(path, &["project", "create", "--name", "受注"]);
            let output = path.join("受注見積り.xlsx");
            let args = [
                "project",
                "export",
                "--project-id",
                project["id"].as_str().unwrap(),
                "--output",
                output.to_str().unwrap(),
            ];

            assert_eq!(success(path, &args)["output"], output.to_str().unwrap());
            let first = fs::read(&output).unwrap();
            assert!(first.starts_with(b"PK"));

            assert!(failure(path, &args, 1).contains("EEXIST"));
            assert_eq!(fs::read(&output).unwrap(), first);
        }

        #[test]
        fn 存在しない対象は操作エラーになる() {
            let root = tempfile::tempdir().unwrap();
            assert_eq!(
                failure(
                    root.path(),
                    &["project", "get", "--project-id", "missing"],
                    1
                ),
                "対象のプロジェクトが見つかりません。"
            );
        }

        #[test]
        fn データ格納先を解決できなければ操作エラーになる() {
            let (mut stdout, mut stderr) = (Vec::new(), Vec::new());
            let code = run(
                &["project".into(), "list".into()],
                || Err(StudioError::new("格納先エラー")),
                &mut stdout,
                &mut stderr,
            );
            assert_eq!(code, 1);
            assert_eq!(
                String::from_utf8(stderr).unwrap(),
                "{\"error\":\"格納先エラー\"}\n"
            );
        }
    }
}

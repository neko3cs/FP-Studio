//! ビルドした CLI バイナリを実行する結合テスト。

use std::path::Path;
use std::process::{Command, Output};
use std::sync::mpsc;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use fp_studio_core::database::{self, watcher::DataVersionWatcher};
use fp_studio_core::services::Studio;
use serde_json::{Value, json};

fn run(data: &Path, args: &[&str]) -> Output {
    Command::new(env!("CARGO_BIN_EXE_fp-studio-cli"))
        .args(args)
        .current_dir(data)
        .env("FP_STUDIO_APP_DATA_PATH", data)
        .output()
        .unwrap()
}

fn success(data: &Path, args: &[&str]) -> Value {
    let output = run(data, args);
    assert_eq!(
        output.status.code(),
        Some(0),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    assert!(output.stderr.is_empty());
    serde_json::from_slice(&output.stdout).unwrap()
}

fn failure(data: &Path, args: &[&str], code: i32) -> String {
    let output = run(data, args);
    assert_eq!(output.status.code(), Some(code));
    assert!(output.stdout.is_empty());
    let error: Value = serde_json::from_slice(&output.stderr).unwrap();
    error["error"].as_str().unwrap().to_string()
}

#[test]
fn 空白_引用符_バックスラッシュ_日本語を指定した値のまま保存する() {
    let root = tempfile::tempdir().unwrap();
    let name = "受注 \"A\" \\\"引用\\\" C:\\Folder\\";

    let project = success(root.path(), &["project", "create", "--name", name]);
    let stored = success(
        root.path(),
        &[
            "project",
            "get",
            "--project-id",
            project["id"].as_str().unwrap(),
        ],
    );

    assert_eq!(stored["name"], name);
    assert_eq!(stored["productivity"], 1.25);
}

#[test]
fn ヘルプはテキストを出力してデータを開かない() {
    let root = tempfile::tempdir().unwrap();

    let output = run(root.path(), &["--help"]);

    assert_eq!(output.status.code(), Some(0));
    assert!(
        String::from_utf8(output.stdout)
            .unwrap()
            .contains("project list")
    );
    assert!(!root.path().join("FP Studio").exists());
}

#[test]
fn 引数の誤りは_2_業務上の失敗は_1_で終了する() {
    let root = tempfile::tempdir().unwrap();

    assert!(failure(root.path(), &["project", "create"], 2).contains("--name"));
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
fn excel_の相対パスは呼び出し元の作業ディレクトリを基準にする() {
    let root = tempfile::tempdir().unwrap();
    let project = success(root.path(), &["project", "create", "--name", "受注"]);
    let id = project["id"].as_str().unwrap();

    success(
        root.path(),
        &[
            "project",
            "export",
            "--project-id",
            id,
            "--output",
            "結果 1.xlsx",
        ],
    );

    let bytes = std::fs::read(root.path().join("結果 1.xlsx")).unwrap();
    assert!(bytes.starts_with(b"PK"));
}

#[test]
fn gui_が開いている_db_への同時の書き込みがすべて保存され検知される() {
    let root = tempfile::tempdir().unwrap();
    let gui = Studio::open(root.path()).unwrap();
    let (sender, changed) = mpsc::channel();
    let _watcher = DataVersionWatcher::spawn(
        Arc::new(Mutex::new(database::open(root.path()).unwrap())),
        Duration::from_millis(10),
        move || {
            let _ = sender.send(());
        },
    )
    .unwrap();

    std::thread::scope(|scope| {
        for name in ["A", "B", "C", "D"] {
            let path = root.path();
            scope.spawn(move || success(path, &["project", "create", "--name", name]));
        }
    });

    changed.recv_timeout(Duration::from_secs(5)).unwrap();
    let projects = gui.read(|service| service.list_projects()).unwrap();
    assert_eq!(projects.len(), 4);
    assert_eq!(
        success(root.path(), &["project", "list"])
            .as_array()
            .unwrap()
            .len(),
        4
    );
    assert_eq!(
        success(
            root.path(),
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
}

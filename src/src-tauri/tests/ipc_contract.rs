//! Tauri コマンドの登録と IPC 契約（コマンド名・引数・戻り値の JSON 形）の結合テスト。
//! コマンド名と引数の形は、フロントエンドの `src/commands/` のテストと同じにする。

use std::sync::{Arc, Mutex};

use fp_studio_core::services::Studio;
use fp_studio_core::update::{
    BoxFuture, ExternalOpener, Platform, UpdateEvent, UpdateManager, Updater,
};
use serde_json::{Value, json};
use tauri::ipc::{CallbackFn, InvokeBody};
use tauri::test::{
    INVOKE_KEY, MockRuntime, get_ipc_response, mock_builder, mock_context, noop_assets,
};
use tauri::webview::InvokeRequest;
use tauri::{App, Manager, WebviewWindow, WebviewWindowBuilder};

/// 確認すると常に新しい版が見つかる更新元。
struct FoundUpdater;

impl Updater for FoundUpdater {
    fn check_for_updates<'a>(
        &'a self,
        _: bool,
        on_event: &'a (dyn Fn(UpdateEvent) + Send + Sync),
    ) -> BoxFuture<'a, Result<(), String>> {
        Box::pin(async move {
            on_event(UpdateEvent::Progress {
                percent: 50.0,
                transferred: 1,
                total: 2,
            });
            Ok(())
        })
    }

    fn quit_and_install(&self) -> Result<(), String> {
        Ok(())
    }
}

#[derive(Default)]
struct RecordingOpener(Mutex<Vec<String>>);

impl ExternalOpener for RecordingOpener {
    fn open_external(&self, url: &str) -> Result<(), String> {
        self.0.lock().unwrap().push(url.into());
        Ok(())
    }
}

struct Harness {
    _root: tempfile::TempDir,
    _app: App<MockRuntime>,
    window: WebviewWindow<MockRuntime>,
    opener: Arc<RecordingOpener>,
}

fn harness() -> Harness {
    let root = tempfile::tempdir().unwrap();
    let app = mock_builder()
        .invoke_handler(fp_studio_lib::command_handler())
        .build(mock_context(noop_assets()))
        .unwrap();
    let opener = Arc::new(RecordingOpener::default());
    app.manage(Studio::open(root.path()).unwrap());
    app.manage(Arc::new(UpdateManager::new(
        Arc::new(FoundUpdater),
        Platform::Windows,
        opener.clone(),
        Box::new(Vec::new),
    )));
    let window = WebviewWindowBuilder::new(&app, "main", Default::default())
        .build()
        .unwrap();
    Harness {
        _root: root,
        _app: app,
        window,
        opener,
    }
}

impl Harness {
    fn invoke(&self, command: &str, args: Value) -> Result<Value, Value> {
        let url = if cfg!(windows) {
            "http://tauri.localhost"
        } else {
            "tauri://localhost"
        };
        get_ipc_response(
            &self.window,
            InvokeRequest {
                cmd: command.into(),
                callback: CallbackFn(0),
                error: CallbackFn(1),
                url: url.parse().unwrap(),
                body: InvokeBody::Json(args),
                headers: Default::default(),
                invoke_key: INVOKE_KEY.to_string(),
            },
        )
        .map(|body| body.deserialize().unwrap())
    }

    fn call(&self, command: &str, args: Value) -> Value {
        self.invoke(command, args)
            .unwrap_or_else(|error| panic!("{command}: {error}"))
    }
}

fn keys(value: &Value) -> Vec<&str> {
    let mut keys: Vec<_> = value
        .as_object()
        .unwrap()
        .keys()
        .map(String::as_str)
        .collect();
    keys.sort_unstable();
    keys
}

const SUMMARY_KEYS: [&str; 9] = [
    "createdAt",
    "description",
    "estimatedEffortDays",
    "functionCount",
    "id",
    "name",
    "productivity",
    "totalFunctionPoints",
    "updatedAt",
];

#[test]
fn 業務データのコマンドが登録されキャメルケースの_json_を返す() {
    let app = harness();

    let created = app.call(
        "create_project",
        json!({ "input": { "name": "受注管理", "description": "" } }),
    );
    let project_id = created["id"].clone();
    let mut detail_keys = SUMMARY_KEYS.to_vec();
    detail_keys.push("entries");
    detail_keys.sort_unstable();
    assert_eq!(keys(&created), detail_keys);

    let input = json!({
        "projectId": project_id,
        "name": "受注登録",
        "functionType": "EI",
        "det": 4,
        "referenceCount": 1,
        "note": ""
    });
    let added = app.call("create_function_entry", json!({ "input": input }));
    let entry = &added["entries"][0];
    assert_eq!(
        keys(entry),
        [
            "createdAt",
            "det",
            "difficulty",
            "functionPoints",
            "functionType",
            "id",
            "name",
            "note",
            "projectId",
            "referenceCount",
            "updatedAt"
        ]
    );

    let mut edit = input.clone();
    edit["entryId"] = entry["id"].clone();
    edit["det"] = json!(16);
    let edited = app.call("update_function_entry", json!({ "input": edit }));
    assert_eq!(edited["totalFunctionPoints"], 4);

    let listed = app.call("list_projects", json!({}));
    assert_eq!(keys(&listed[0]), SUMMARY_KEYS);
    let target = json!({ "input": { "projectId": project_id } });
    assert_eq!(app.call("get_project", target.clone()), edited);

    let renamed = app.call(
        "rename_project",
        json!({ "input": { "projectId": project_id, "name": "販売管理" } }),
    );
    assert_eq!(renamed["name"], "販売管理");
    let updated = app.call(
        "update_project_productivity",
        json!({ "input": { "projectId": project_id, "productivity": 2 } }),
    );
    assert_eq!(updated["estimatedEffortDays"], 8);

    let copy = app.call("duplicate_project", target.clone());
    assert_eq!(copy["name"], "販売管理 コピー");

    let deleted = app.call(
        "delete_function_entry",
        json!({ "input": { "projectId": project_id, "entryId": entry["id"] } }),
    );
    assert_eq!(deleted["functionCount"], 0);
    assert_eq!(app.call("delete_project", target.clone()), Value::Null);
    assert_eq!(app.call("get_project", target), Value::Null);
}

#[test]
fn 設定のコマンドがキャメルケースの_json_を返す() {
    let app = harness();

    let settings = app.call("get_settings", json!({}));
    assert_eq!(
        keys(&settings),
        ["defaultProductivity", "difficultyRules", "weightTable"]
    );
    let updated = app.call(
        "update_settings",
        json!({ "input": { "defaultProductivity": 2.5 } }),
    );
    assert_eq!(updated["defaultProductivity"], 2.5);
}

#[test]
fn コマンドの失敗は利用者向けの文字列で返る() {
    let app = harness();

    assert_eq!(
        app.invoke(
            "create_project",
            json!({ "input": { "name": " ", "description": "" } })
        ),
        Err(json!("プロジェクト名は必須です。"))
    );
    // 対象が無いときは保存ダイアログを開く前に失敗する。
    assert_eq!(
        app.invoke(
            "export_project_to_excel",
            json!({ "input": { "projectId": "missing" } })
        ),
        Err(json!("対象のプロジェクトが見つかりません。"))
    );
}

#[test]
fn 更新のコマンドが登録され状態を返す() {
    let app = harness();

    let initial = app.call("get_update_state", json!({}));
    assert_eq!(keys(&initial), ["message", "status"]);
    assert_eq!(initial["status"], "idle");

    app.call("check_for_updates", json!({}));
    let downloading = app.call("get_update_state", json!({}));
    assert_eq!(downloading["status"], "downloading");
    assert_eq!(
        downloading["progress"],
        json!({ "percent": 50, "transferred": 1, "total": 2 })
    );

    app.call("open_release_page", json!({}));
    assert_eq!(
        *app.opener.0.lock().unwrap(),
        ["https://github.com/neko3cs/FP-Studio/releases/latest"]
    );

    app.call("install_update", json!({}));
    assert_eq!(app.call("get_update_state", json!({}))["status"], "error");
}

#[test]
fn 未登録のコマンドは呼び出せない() {
    assert!(harness().invoke("update_weights", json!({})).is_err());
}

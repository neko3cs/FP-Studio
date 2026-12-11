//! FP Studio のバックエンド。依存方向は `commands` / `cli` → `services` → `repositories` →
//! `database` で、`domain` はどの層にも依存しない。

pub mod app_paths;
pub mod cli;
pub mod commands;
pub mod database;
pub mod domain;
pub mod export;
pub mod repositories;
pub mod services;
pub mod update;

use std::sync::Arc;

use tauri::{App, AppHandle, Emitter, Manager};

use database::watcher::{DataVersionWatcher, POLL_INTERVAL};
use services::Studio;

pub const DATA_CHANGED_EVENT: &str = "studio:data-changed";

fn focus_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        // 前面に出せなくても、起動済みのアプリはそのまま使える。
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn setup(app: &mut App) -> Result<(), Box<dyn std::error::Error>> {
    let studio = Studio::open(&app_paths::studio_app_data_path()?)?;
    let handle = app.handle().clone();
    let watcher = DataVersionWatcher::spawn(studio.connection(), POLL_INTERVAL, move || {
        // 通知に失敗しても、次の変更で再び通知する。
        let _ = handle.emit(DATA_CHANGED_EVENT, ());
    })?;
    app.manage(studio);
    app.manage(watcher);

    let updates = Arc::new(update::create_update_manager(app.handle()));
    app.manage(updates.clone());
    tauri::async_runtime::spawn(async move { updates.check_for_updates().await });
    Ok(())
}

pub fn run() {
    tauri::Builder::default()
        // 二重起動の抑止は、ほかのプラグインより先に登録する。
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            focus_main_window(app);
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(setup)
        .invoke_handler(tauri::generate_handler![
            commands::studio::list_projects,
            commands::studio::get_project,
            commands::studio::create_project,
            commands::studio::duplicate_project,
            commands::studio::rename_project,
            commands::studio::delete_project,
            commands::studio::create_function_entry,
            commands::studio::update_function_entry,
            commands::studio::delete_function_entry,
            commands::studio::update_project_productivity,
            commands::studio::get_settings,
            commands::studio::update_settings,
            commands::studio::export_project_to_excel,
            commands::update::get_update_state,
            commands::update::check_for_updates,
            commands::update::install_update,
            commands::update::open_release_page,
        ])
        .run(tauri::generate_context!())
        .expect("FP Studio の起動に失敗しました");
}

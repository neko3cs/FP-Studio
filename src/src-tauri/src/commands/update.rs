//! 自動更新のコマンド。

use std::sync::Arc;

use tauri::State;

use fp_studio_core::update::{UpdateManager, UpdateState};

type Manager<'a> = State<'a, Arc<UpdateManager>>;

#[tauri::command]
pub fn get_update_state(manager: Manager<'_>) -> UpdateState {
    manager.state()
}

#[tauri::command]
pub async fn check_for_updates(manager: Manager<'_>) -> Result<(), String> {
    manager.check_for_updates().await;
    Ok(())
}

#[tauri::command(async)]
pub fn install_update(manager: Manager<'_>) {
    manager.install_update();
}

#[tauri::command(async)]
pub fn open_release_page(manager: Manager<'_>) -> Result<(), String> {
    manager.open_release_page()
}

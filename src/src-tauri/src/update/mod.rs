//! 自動更新。状態機械は `update_manager`、ここは Tauri プラグインを使う実装。業務データに触れない。

pub mod update_manager;

use std::sync::{Arc, Mutex, PoisonError};

use tauri::{AppHandle, Emitter};
use tauri_plugin_opener::OpenerExt;
use tauri_plugin_updater::{Update, UpdaterExt};

use update_manager::{BoxFuture, ExternalOpener, Platform, UpdateEvent, UpdateWindow, Updater};
pub use update_manager::{UpdateManager, UpdateState};

pub const STATE_CHANGED_EVENT: &str = "studio:update-state-changed";

/// ダウンロード済みで、インストール待ちの更新。
type PendingUpdate = Mutex<Option<(Update, Vec<u8>)>>;

struct TauriUpdater {
    app: AppHandle,
    pending: PendingUpdate,
}

impl Updater for TauriUpdater {
    fn check_for_updates<'a>(
        &'a self,
        auto_download: bool,
        on_event: &'a (dyn Fn(UpdateEvent) + Send + Sync),
    ) -> BoxFuture<'a, Result<(), String>> {
        Box::pin(async move {
            on_event(UpdateEvent::Checking);
            let updater = self.app.updater().map_err(|error| error.to_string())?;
            let Some(update) = updater.check().await.map_err(|error| error.to_string())? else {
                on_event(UpdateEvent::NotAvailable);
                return Ok(());
            };
            let version = update.version.clone();
            on_event(UpdateEvent::Available {
                version: version.clone(),
            });
            if !auto_download {
                return Ok(());
            }

            let mut transferred = 0u64;
            let bytes = update
                .download(
                    |chunk, total| {
                        transferred += chunk as u64;
                        let total = total.unwrap_or(0);
                        let percent = if total == 0 {
                            0.0
                        } else {
                            transferred as f64 / total as f64 * 100.0
                        };
                        on_event(UpdateEvent::Progress {
                            percent,
                            transferred,
                            total,
                        });
                    },
                    || {},
                )
                .await
                .map_err(|error| error.to_string())?;
            *self.pending.lock().unwrap_or_else(PoisonError::into_inner) = Some((update, bytes));
            on_event(UpdateEvent::Downloaded { version });
            Ok(())
        })
    }

    fn quit_and_install(&self) -> Result<(), String> {
        let pending = self.pending.lock().unwrap_or_else(PoisonError::into_inner);
        let Some((update, bytes)) = pending.as_ref() else {
            return Err("アップデートはまだダウンロードされていません。".into());
        };
        update.install(bytes).map_err(|error| error.to_string())?;
        self.app.restart()
    }
}

struct SystemBrowser {
    app: AppHandle,
}

impl ExternalOpener for SystemBrowser {
    fn open_external(&self, url: &str) -> Result<(), String> {
        self.app
            .opener()
            .open_url(url, None::<&str>)
            .map_err(|error| error.to_string())
    }
}

/// Tauri のイベントは全ウィンドウへ配信され、閉じたウィンドウには届かない。
struct AllWindows {
    app: AppHandle,
}

impl UpdateWindow for AllWindows {
    fn is_destroyed(&self) -> bool {
        false
    }

    fn send_state(&self, state: &UpdateState) {
        // 通知に失敗しても、画面は get_update_state で現在の状態を取得できる。
        let _ = self.app.emit(STATE_CHANGED_EVENT, state);
    }
}

pub fn create_update_manager(app: &AppHandle) -> UpdateManager {
    let windows_app = app.clone();
    UpdateManager::new(
        Arc::new(TauriUpdater {
            app: app.clone(),
            pending: Mutex::new(None),
        }),
        Platform::current(),
        Arc::new(SystemBrowser { app: app.clone() }),
        Box::new(move || {
            vec![Box::new(AllWindows {
                app: windows_app.clone(),
            }) as Box<dyn UpdateWindow>]
        }),
    )
}

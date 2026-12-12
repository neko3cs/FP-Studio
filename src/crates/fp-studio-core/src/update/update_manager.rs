//! アップデート状態の保持と遷移（`main/update-manager.ts` の移植）。

use std::future::Future;
use std::pin::Pin;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use serde::Serialize;

use crate::domain::fp::serialize_number;

const RELEASES_BASE_URL: &str = "https://github.com/neko3cs/FP-Studio/releases";
const RELEASE_TAG_PREFIX: &str = "release-";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum UpdateStatus {
    Idle,
    Checking,
    Available,
    Downloading,
    Ready,
    Manual,
    Error,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct UpdateProgress {
    #[serde(serialize_with = "serialize_number")]
    pub percent: f64,
    pub transferred: u64,
    pub total: u64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct UpdateState {
    pub status: UpdateStatus,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub progress: Option<UpdateProgress>,
}

impl UpdateState {
    fn new(status: UpdateStatus, message: impl Into<String>) -> Self {
        Self {
            status,
            message: Some(message.into()),
            version: None,
            progress: None,
        }
    }

    fn with_version(self, version: String) -> Self {
        Self {
            version: Some(version),
            ..self
        }
    }
}

/// アップデータ実装が通知する出来事。
#[derive(Debug, Clone)]
pub enum UpdateEvent {
    Checking,
    Available {
        version: String,
    },
    NotAvailable,
    Progress {
        percent: f64,
        transferred: u64,
        total: u64,
    },
    Downloaded {
        version: String,
    },
    Error(Option<String>),
}

pub type BoxFuture<'a, T> = Pin<Box<dyn Future<Output = T> + Send + 'a>>;

pub trait Updater: Send + Sync {
    /// 更新を確認し、`auto_download` なら取得まで行う。経過は `on_event` へ通知する。
    fn check_for_updates<'a>(
        &'a self,
        auto_download: bool,
        on_event: &'a (dyn Fn(UpdateEvent) + Send + Sync),
    ) -> BoxFuture<'a, Result<(), String>>;

    fn quit_and_install(&self) -> Result<(), String>;
}

pub trait ExternalOpener: Send + Sync {
    fn open_external(&self, url: &str) -> Result<(), String>;
}

pub trait UpdateWindow {
    fn is_destroyed(&self) -> bool;
    fn send_state(&self, state: &UpdateState);
}

pub type WindowProvider = Box<dyn Fn() -> Vec<Box<dyn UpdateWindow>> + Send + Sync>;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Platform {
    MacOs,
    Windows,
    Linux,
}

impl Platform {
    pub fn current() -> Self {
        if cfg!(target_os = "macos") {
            Self::MacOs
        } else if cfg!(windows) {
            Self::Windows
        } else {
            Self::Linux
        }
    }
}

pub struct UpdateManager {
    state: Mutex<UpdateState>,
    updater: Arc<dyn Updater>,
    platform: Platform,
    opener: Arc<dyn ExternalOpener>,
    windows: WindowProvider,
}

fn encode_uri_component(value: &str) -> String {
    value
        .bytes()
        .map(|byte| {
            if byte.is_ascii_alphanumeric() || b"-_.!~*'()".contains(&byte) {
                char::from(byte).to_string()
            } else {
                format!("%{byte:02X}")
            }
        })
        .collect()
}

impl UpdateManager {
    pub fn new(
        updater: Arc<dyn Updater>,
        platform: Platform,
        opener: Arc<dyn ExternalOpener>,
        windows: WindowProvider,
    ) -> Self {
        Self {
            state: Mutex::new(UpdateState::new(
                UpdateStatus::Idle,
                "アップデートが利用可能かどうか確認できます。",
            )),
            updater,
            platform,
            opener,
            windows,
        }
    }

    // macOS は未署名ビルドのため自動更新できない（ADR-009）。検知だけ行う。
    fn is_manual_update_platform(&self) -> bool {
        self.platform == Platform::MacOs
    }

    fn lock_state(&self) -> MutexGuard<'_, UpdateState> {
        self.state.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub fn state(&self) -> UpdateState {
        self.lock_state().clone()
    }

    fn set_state(&self, state: UpdateState) {
        *self.lock_state() = state.clone();
        for window in (self.windows)() {
            send_to(window.as_ref(), &state);
        }
    }

    pub fn send_state_to_window(&self, window: &dyn UpdateWindow) {
        send_to(window, &self.state());
    }

    pub fn handle_event(&self, event: UpdateEvent) {
        let state = match event {
            UpdateEvent::Checking => {
                UpdateState::new(UpdateStatus::Checking, "アップデートを確認しています…")
            }
            UpdateEvent::Available { version } if self.is_manual_update_platform() => {
                UpdateState::new(
                    UpdateStatus::Manual,
                    format!(
                        "バージョン {version} が利用可能です。macOS 版はリリースページから手動でダウンロードしてください。"
                    ),
                )
                .with_version(version)
            }
            UpdateEvent::Available { version } => UpdateState::new(
                UpdateStatus::Available,
                format!("バージョン {version} をダウンロードしています…"),
            )
            .with_version(version),
            UpdateEvent::NotAvailable => UpdateState::new(UpdateStatus::Idle, "最新版です。"),
            UpdateEvent::Progress {
                percent,
                transferred,
                total,
            } => {
                let percent = ((percent * 10.0).round() / 10.0).min(100.0);
                UpdateState {
                    progress: Some(UpdateProgress {
                        percent,
                        transferred,
                        total,
                    }),
                    ..UpdateState::new(
                        UpdateStatus::Downloading,
                        format!("{percent}% ダウンロード完了"),
                    )
                }
            }
            UpdateEvent::Downloaded { version } => UpdateState::new(
                UpdateStatus::Ready,
                format!("バージョン {version} のインストール準備ができました。"),
            )
            .with_version(version),
            UpdateEvent::Error(message) => UpdateState::new(
                UpdateStatus::Error,
                message.unwrap_or_else(|| "アップデートの確認に失敗しました。".into()),
            ),
        };
        self.set_state(state);
    }

    pub async fn check_for_updates(&self) {
        let on_event = |event| self.handle_event(event);
        let result = self
            .updater
            .check_for_updates(!self.is_manual_update_platform(), &on_event)
            .await;
        if let Err(message) = result {
            self.set_state(UpdateState::new(UpdateStatus::Error, message));
        }
    }

    pub fn install_update(&self) {
        if self.state().status != UpdateStatus::Ready {
            self.set_state(UpdateState::new(
                UpdateStatus::Error,
                "アップデートはまだダウンロードされていません。",
            ));
            return;
        }
        if let Err(message) = self.updater.quit_and_install() {
            self.set_state(UpdateState::new(UpdateStatus::Error, message));
        }
    }

    pub fn open_release_page(&self) -> Result<(), String> {
        let url = match self.state().version {
            Some(version) => format!(
                "{RELEASES_BASE_URL}/tag/{RELEASE_TAG_PREFIX}{}",
                encode_uri_component(&version)
            ),
            None => format!("{RELEASES_BASE_URL}/latest"),
        };
        self.opener.open_external(&url)
    }
}

fn send_to(window: &dyn UpdateWindow, state: &UpdateState) {
    if !window.is_destroyed() {
        window.send_state(state);
    }
}

#[cfg(test)]
mod tests {
    use pollster::block_on;
    use serde_json::json;

    use super::*;

    #[derive(Default)]
    struct FakeUpdater {
        auto_download: Mutex<Vec<bool>>,
        installs: Mutex<u32>,
        failure: Option<String>,
    }

    impl Updater for FakeUpdater {
        fn check_for_updates<'a>(
            &'a self,
            auto_download: bool,
            _: &'a (dyn Fn(UpdateEvent) + Send + Sync),
        ) -> BoxFuture<'a, Result<(), String>> {
            Box::pin(async move {
                self.auto_download.lock().unwrap().push(auto_download);
                self.failure.clone().map_or(Ok(()), Err)
            })
        }

        fn quit_and_install(&self) -> Result<(), String> {
            *self.installs.lock().unwrap() += 1;
            Ok(())
        }
    }

    #[derive(Default)]
    struct FakeOpener {
        urls: Mutex<Vec<String>>,
    }

    impl ExternalOpener for FakeOpener {
        fn open_external(&self, url: &str) -> Result<(), String> {
            self.urls.lock().unwrap().push(url.into());
            Ok(())
        }
    }

    #[derive(Clone, Default)]
    struct FakeWindow {
        destroyed: bool,
        sent: Arc<Mutex<Vec<UpdateState>>>,
    }

    impl UpdateWindow for FakeWindow {
        fn is_destroyed(&self) -> bool {
            self.destroyed
        }

        fn send_state(&self, state: &UpdateState) {
            self.sent.lock().unwrap().push(state.clone());
        }
    }

    struct Harness {
        updater: Arc<FakeUpdater>,
        opener: Arc<FakeOpener>,
        manager: UpdateManager,
    }

    fn harness_with(platform: Platform, updater: FakeUpdater, windows: Vec<FakeWindow>) -> Harness {
        let updater = Arc::new(updater);
        let opener = Arc::new(FakeOpener::default());
        let manager = UpdateManager::new(
            updater.clone(),
            platform,
            opener.clone(),
            Box::new(move || {
                windows
                    .iter()
                    .map(|window| Box::new(window.clone()) as Box<dyn UpdateWindow>)
                    .collect()
            }),
        );
        Harness {
            updater,
            opener,
            manager,
        }
    }

    fn harness(platform: Platform) -> Harness {
        harness_with(platform, FakeUpdater::default(), vec![])
    }

    fn available() -> UpdateEvent {
        UpdateEvent::Available {
            version: "0.4.0".into(),
        }
    }

    mod macos_の手動更新 {
        use super::*;

        #[test]
        fn 自動ダウンロードを無効にして確認する() {
            let h = harness(Platform::MacOs);
            block_on(h.manager.check_for_updates());
            assert_eq!(*h.updater.auto_download.lock().unwrap(), [false]);
        }

        #[test]
        fn 新しいバージョンが見つかると_manual_になり通知する() {
            let window = FakeWindow::default();
            let h = harness_with(
                Platform::MacOs,
                FakeUpdater::default(),
                vec![window.clone()],
            );

            h.manager.handle_event(available());

            assert_eq!(
                serde_json::to_value(h.manager.state()).unwrap(),
                json!({
                    "status": "manual",
                    "version": "0.4.0",
                    "message": "バージョン 0.4.0 が利用可能です。macOS 版はリリースページから手動でダウンロードしてください。"
                })
            );
            assert_eq!(*window.sent.lock().unwrap(), [h.manager.state()]);
        }

        #[test]
        fn 検出済みバージョンのリリースページを開く() {
            let h = harness(Platform::MacOs);
            h.manager.handle_event(available());

            h.manager.open_release_page().unwrap();

            assert_eq!(
                *h.opener.urls.lock().unwrap(),
                ["https://github.com/neko3cs/FP-Studio/releases/tag/release-0.4.0"]
            );
        }

        #[test]
        fn バージョン未取得なら_latest_のリリースページを開く() {
            let h = harness(Platform::MacOs);
            h.manager.open_release_page().unwrap();
            assert_eq!(
                *h.opener.urls.lock().unwrap(),
                ["https://github.com/neko3cs/FP-Studio/releases/latest"]
            );
        }
    }

    mod 自動更新対応_os {
        use super::*;

        #[test]
        fn 自動ダウンロードを有効にして確認する() {
            for platform in [Platform::Windows, Platform::Linux] {
                let h = harness(platform);
                block_on(h.manager.check_for_updates());
                assert_eq!(*h.updater.auto_download.lock().unwrap(), [true]);
            }
        }

        #[test]
        fn available_から_ready_まで進みインストールする() {
            let h = harness(Platform::Windows);

            h.manager.handle_event(UpdateEvent::Checking);
            assert_eq!(h.manager.state().status, UpdateStatus::Checking);

            h.manager.handle_event(available());
            assert_eq!(
                h.manager.state(),
                UpdateState::new(
                    UpdateStatus::Available,
                    "バージョン 0.4.0 をダウンロードしています…"
                )
                .with_version("0.4.0".into())
            );

            h.manager.handle_event(UpdateEvent::Progress {
                percent: 120.0,
                transferred: 100,
                total: 100,
            });
            assert_eq!(
                serde_json::to_value(h.manager.state()).unwrap(),
                json!({
                    "status": "downloading",
                    "message": "100% ダウンロード完了",
                    "progress": { "percent": 100, "transferred": 100, "total": 100 }
                })
            );

            h.manager.handle_event(UpdateEvent::Downloaded {
                version: "0.4.0".into(),
            });
            assert_eq!(
                h.manager.state(),
                UpdateState::new(
                    UpdateStatus::Ready,
                    "バージョン 0.4.0 のインストール準備ができました。"
                )
                .with_version("0.4.0".into())
            );

            h.manager.install_update();
            assert_eq!(*h.updater.installs.lock().unwrap(), 1);
        }

        #[test]
        fn 最新版なら_idle_に戻る() {
            let h = harness(Platform::Windows);
            h.manager.handle_event(UpdateEvent::NotAvailable);
            assert_eq!(
                h.manager.state(),
                UpdateState::new(UpdateStatus::Idle, "最新版です。")
            );
        }
    }

    mod エラーとウィンドウ通知 {
        use super::*;

        #[test]
        fn ready_以外でのインストール要求は_error_にする() {
            let h = harness(Platform::Windows);

            h.manager.install_update();

            assert_eq!(*h.updater.installs.lock().unwrap(), 0);
            assert_eq!(
                h.manager.state(),
                UpdateState::new(
                    UpdateStatus::Error,
                    "アップデートはまだダウンロードされていません。"
                )
            );
        }

        #[test]
        fn 確認に失敗すると_error_になる() {
            let updater = FakeUpdater {
                failure: Some("ネットワークエラー".into()),
                ..Default::default()
            };
            let h = harness_with(Platform::Windows, updater, vec![]);

            block_on(h.manager.check_for_updates());

            assert_eq!(
                h.manager.state(),
                UpdateState::new(UpdateStatus::Error, "ネットワークエラー")
            );
        }

        #[test]
        fn エラー通知で_error_になる() {
            let h = harness(Platform::Windows);
            h.manager
                .handle_event(UpdateEvent::Error(Some("検証失敗".into())));
            assert_eq!(
                h.manager.state(),
                UpdateState::new(UpdateStatus::Error, "検証失敗")
            );

            h.manager.handle_event(UpdateEvent::Error(None));
            assert_eq!(
                h.manager.state(),
                UpdateState::new(UpdateStatus::Error, "アップデートの確認に失敗しました。")
            );
        }

        #[test]
        fn ダウンロード進捗を小数第1位に丸めて通知する() {
            let h = harness(Platform::Windows);
            h.manager.handle_event(UpdateEvent::Progress {
                percent: 12.34,
                transferred: 123,
                total: 1000,
            });
            let state = h.manager.state();
            assert_eq!(state.status, UpdateStatus::Downloading);
            assert_eq!(state.message.as_deref(), Some("12.3% ダウンロード完了"));
            assert_eq!(
                state.progress,
                Some(UpdateProgress {
                    percent: 12.3,
                    transferred: 123,
                    total: 1000,
                })
            );
        }

        #[test]
        fn 破棄済みウィンドウには通知しない() {
            let destroyed = FakeWindow {
                destroyed: true,
                ..Default::default()
            };
            let active = FakeWindow::default();
            let h = harness(Platform::Windows);

            h.manager.send_state_to_window(&destroyed);
            h.manager.send_state_to_window(&active);

            assert!(destroyed.sent.lock().unwrap().is_empty());
            assert_eq!(*active.sent.lock().unwrap(), [h.manager.state()]);
        }
    }
}

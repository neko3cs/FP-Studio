//! GitHub Releases の最新版確認。利用者のデータは送らない（ADR-006）。
//! 取得とインストールは行わず、リリースページへ案内する。

use std::process::Command;
use std::sync::Arc;

use fp_studio_core::update::{
    BoxFuture, ExternalOpener, Platform, UpdateEvent, UpdateManager, UpdateState, UpdateWindow,
    Updater,
};
use futures::channel::mpsc::UnboundedSender;

const LATEST_RELEASE_URL: &str = "https://api.github.com/repos/neko3cs/FP-Studio/releases/latest";
const CHECK_FAILED: &str = "アップデートの確認に失敗しました。";

struct GitHubUpdater;

impl Updater for GitHubUpdater {
    fn check_for_updates<'a>(
        &'a self,
        _auto_download: bool,
        on_event: &'a (dyn Fn(UpdateEvent) + Send + Sync),
    ) -> BoxFuture<'a, Result<(), String>> {
        // 呼び出し側はバックグラウンドのスレッドで実行するので、ここは同期で待つ。
        Box::pin(async move {
            on_event(UpdateEvent::Checking);
            let output = Command::new("curl")
                .args(["--fail", "--silent", "--location", "--max-time", "15"])
                .args(["--header", "Accept: application/vnd.github+json"])
                .args(["--user-agent", "fp-studio"])
                .arg(LATEST_RELEASE_URL)
                .output()
                .map_err(|_| CHECK_FAILED.to_string())?;
            if !output.status.success() {
                return Err(CHECK_FAILED.to_string());
            }
            on_event(release_event(&output.stdout, env!("CARGO_PKG_VERSION"))?);
            Ok(())
        })
    }

    fn quit_and_install(&self) -> Result<(), String> {
        Err("このバージョンは自動インストールに対応していません。".to_string())
    }
}

fn parse_version(text: &str) -> Option<[u64; 3]> {
    let mut parts = text.split('.').map(|part| part.parse().ok());
    let version = [parts.next()??, parts.next()??, parts.next()??];
    parts.next().is_none().then_some(version)
}

fn release_event(body: &[u8], current: &str) -> Result<UpdateEvent, String> {
    let release: serde_json::Value =
        serde_json::from_slice(body).map_err(|_| CHECK_FAILED.to_string())?;
    let version = release["tag_name"]
        .as_str()
        .and_then(|tag| tag.strip_prefix("release-"))
        .ok_or(CHECK_FAILED)?;
    let latest = parse_version(version).ok_or(CHECK_FAILED)?;
    Ok(if Some(latest) > parse_version(current) {
        UpdateEvent::Available {
            version: version.to_string(),
        }
    } else {
        UpdateEvent::NotAvailable
    })
}

struct Browser;

impl ExternalOpener for Browser {
    fn open_external(&self, url: &str) -> Result<(), String> {
        open::that_detached(url).map_err(|error| error.to_string())
    }
}

struct ChannelWindow(UnboundedSender<UpdateState>);

impl UpdateWindow for ChannelWindow {
    fn is_destroyed(&self) -> bool {
        self.0.is_closed()
    }

    fn send_state(&self, state: &UpdateState) {
        // 受け手が閉じていれば通知する先が無い。
        let _ = self.0.unbounded_send(state.clone());
    }
}

/// 状態の変化を `sender` へ送る更新マネージャー。
pub fn update_manager(sender: UnboundedSender<UpdateState>) -> Arc<UpdateManager> {
    Arc::new(UpdateManager::new(
        Arc::new(GitHubUpdater),
        // 手動ダウンロードの案内にする。
        Platform::MacOs,
        Arc::new(Browser),
        Box::new(move || vec![Box::new(ChannelWindow(sender.clone()))]),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    mod 最新版の判定 {
        use super::*;

        fn event(tag: &str) -> Result<UpdateEvent, String> {
            release_event(format!(r#"{{"tag_name":"{tag}"}}"#).as_bytes(), "0.4.0")
        }

        #[test]
        fn 新しいバージョンがあれば知らせる() {
            for tag in ["release-0.4.1", "release-0.10.0", "release-1.0.0"] {
                assert!(
                    matches!(event(tag), Ok(UpdateEvent::Available { .. })),
                    "{tag}"
                );
            }
        }

        #[test]
        fn 同じか古いバージョンは最新版とみなす() {
            for tag in ["release-0.4.0", "release-0.3.9"] {
                assert!(matches!(event(tag), Ok(UpdateEvent::NotAvailable)), "{tag}");
            }
        }

        #[test]
        fn 読み取れない応答は確認の失敗にする() {
            for tag in ["v1.0.0", "release-1.0", "release-x.y.z"] {
                assert_eq!(event(tag).unwrap_err(), CHECK_FAILED, "{tag}");
            }
            assert!(release_event(b"not json", "0.4.0").is_err());
        }
    }
}

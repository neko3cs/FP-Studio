//! 自動更新の状態管理。更新フィードや OS への操作はトレイトの実装側が持つ。

pub mod update_manager;

pub use update_manager::{
    BoxFuture, ExternalOpener, Platform, UpdateEvent, UpdateManager, UpdateProgress, UpdateState,
    UpdateStatus, UpdateWindow, Updater, WindowProvider,
};

/// 開発用ビルドでは、公開されていないフィードへの問い合わせを避けるため起動時に確認しない。
pub fn checks_for_updates_on_startup(debug_build: bool) -> bool {
    !debug_build
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn 起動時の自動確認はリリースビルドだけで行う() {
        assert!(checks_for_updates_on_startup(false));
        assert!(!checks_for_updates_on_startup(true));
    }
}

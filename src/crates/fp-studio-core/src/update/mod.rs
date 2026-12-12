//! 自動更新の状態機械。取得・インストール・ブラウザ起動・画面通知は、
//! アプリ側がトレイトを実装して差し込む。業務データに触れない。

mod update_manager;

pub use update_manager::{
    BoxFuture, ExternalOpener, Platform, UpdateEvent, UpdateManager, UpdateProgress, UpdateState,
    UpdateStatus, UpdateWindow, Updater, WindowProvider,
};

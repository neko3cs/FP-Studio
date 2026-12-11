//! Tauri コマンド。業務ルールを持たず、サービス層へ渡すだけにする。
//! 唯一の例外が Excel 出力で、保存ダイアログとファイル書き込みをここで行う。

pub mod studio;
pub mod update;

//! 永続化。SQL の知識はここに閉じ、業務上の判断をしない。

pub mod settings_parsing;
pub mod studio_repository;

pub use studio_repository::{SqliteStudioRepository, StudioRepository};

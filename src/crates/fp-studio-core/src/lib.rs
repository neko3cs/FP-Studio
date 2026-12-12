//! FP Studio の UI 非依存コア。依存方向は `fp-studio-cli` / `fp-studio` → `services` →
//! `repositories` → `database` で、`domain` はどの層にも依存しない。

pub mod app_paths;
pub mod database;
pub mod domain;
pub mod export;
pub mod repositories;
pub mod services;
pub mod update;

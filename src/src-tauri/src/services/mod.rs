//! 検証・業務ルール・組み立て。SQL は書かない。

pub mod studio_service;

use std::path::Path;
use std::sync::{Arc, Mutex};

pub use studio_service::{StudioService, preview_function_entry};

use crate::database::{self, SharedConnection};
use crate::domain::Result;
use crate::repositories::SqliteStudioRepository;

pub type SqliteStudioService<'a> = StudioService<SqliteStudioRepository<'a>>;

/// 開いた DB に対する操作の入り口。GUI と CLI は操作全体をここで1トランザクションにする。
#[derive(Clone)]
pub struct Studio {
    connection: SharedConnection,
}

impl Studio {
    pub fn open(app_data_path: &Path) -> Result<Self> {
        Ok(Self {
            connection: Arc::new(Mutex::new(database::open(app_data_path)?)),
        })
    }

    pub fn connection(&self) -> SharedConnection {
        self.connection.clone()
    }

    pub fn read<T>(
        &self,
        operation: impl FnOnce(&SqliteStudioService<'_>) -> Result<T>,
    ) -> Result<T> {
        let connection = database::lock(&self.connection);
        let service = StudioService::new(SqliteStudioRepository::new(&connection));
        database::read_transaction(&connection, || operation(&service))
    }

    pub fn write<T>(
        &self,
        operation: impl FnOnce(&SqliteStudioService<'_>) -> Result<T>,
    ) -> Result<T> {
        let connection = database::lock(&self.connection);
        let service = StudioService::new(SqliteStudioRepository::new(&connection));
        database::write_transaction(&connection, || operation(&service))
    }
}

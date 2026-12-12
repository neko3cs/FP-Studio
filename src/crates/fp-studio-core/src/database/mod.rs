//! SQLite の接続・初期化・トランザクション。

pub mod migration;
pub mod watcher;

use std::path::Path;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use rusqlite::{Connection, ErrorCode, Transaction, TransactionBehavior, params};

use crate::app_paths;
use crate::domain::fp::DEFAULT_PRODUCTIVITY;
use crate::domain::{Result, StudioError, now_iso};

const BUSY_TIMEOUT: Duration = Duration::from_secs(5);

impl From<rusqlite::Error> for StudioError {
    fn from(error: rusqlite::Error) -> Self {
        StudioError::new(error.to_string())
    }
}

/// プロセス内で共有する接続。`data_version` は他の接続のコミットだけで変わるため、
/// 変更監視は書き込みと同じ接続を使う（ADR-011）。
pub type SharedConnection = Arc<Mutex<Connection>>;

/// 接続を借りる。パニックで汚れたロックも使い続ける（トランザクションは drop で取り消し済み）。
pub fn lock(connection: &SharedConnection) -> MutexGuard<'_, Connection> {
    connection.lock().unwrap_or_else(PoisonError::into_inner)
}

fn enable_wal(connection: &Connection) -> Result<()> {
    let deadline = Instant::now() + BUSY_TIMEOUT;
    loop {
        match connection.pragma_update_and_check(None, "journal_mode", "WAL", |_| Ok(())) {
            Ok(()) => return Ok(()),
            // 新規の2接続が同時に WAL へ切り替えると、待たずに BUSY が返ることがある。
            Err(error)
                if error.sqlite_error_code() == Some(ErrorCode::DatabaseBusy)
                    && Instant::now() < deadline =>
            {
                std::thread::sleep(Duration::from_millis(25));
            }
            Err(error) => return Err(error.into()),
        }
    }
}

fn connect(database_file: &Path) -> Result<Connection> {
    let connection = Connection::open(database_file)?;
    connection.busy_timeout(BUSY_TIMEOUT)?;
    enable_wal(&connection)?;
    connection.pragma_update(None, "foreign_keys", true)?;
    Ok(connection)
}

/// スキーマの用意・移行と初期値の投入を、1つの書き込みトランザクションで行う。
fn bootstrap(connection: &Connection, app_directory: &Path) -> Result<()> {
    write_transaction(connection, || {
        migration::ensure_schema(connection, app_directory)?;
        connection.execute(
            "INSERT INTO settings (key, value, updated_at) VALUES (?1, ?2, ?3)
             ON CONFLICT(key) DO NOTHING",
            params![
                "defaultProductivity",
                DEFAULT_PRODUCTIVITY.to_string(),
                now_iso()
            ],
        )?;
        Ok(())
    })
}

/// データ格納先の DB を開き、使える状態にする。
pub fn open(app_data_path: &Path) -> Result<Connection> {
    let directory = app_paths::ensure_studio_app_directory(app_data_path)?;
    let connection = connect(&app_paths::database_file_path(app_data_path)?)?;
    bootstrap(&connection, &directory)?;
    Ok(connection)
}

fn transaction<T>(
    connection: &Connection,
    behavior: TransactionBehavior,
    work: impl FnOnce() -> Result<T>,
) -> Result<T> {
    // 途中で返る場合は drop でロールバックされる。
    let transaction = Transaction::new_unchecked(connection, behavior)?;
    let value = work()?;
    transaction.commit()?;
    Ok(value)
}

/// 複数の読み取りを同じ時点のデータにそろえる。
pub fn read_transaction<T>(connection: &Connection, work: impl FnOnce() -> Result<T>) -> Result<T> {
    transaction(connection, TransactionBehavior::Deferred, work)
}

/// `BEGIN IMMEDIATE` で書き込みを直列化する。
pub fn write_transaction<T>(
    connection: &Connection,
    work: impl FnOnce() -> Result<T>,
) -> Result<T> {
    transaction(connection, TransactionBehavior::Immediate, work)
}

struct Savepoint<'a> {
    connection: &'a Connection,
    released: bool,
}

impl Drop for Savepoint<'_> {
    fn drop(&mut self) {
        if !self.released {
            // drop からはエラーを返せない。外側のトランザクションがあればそちらでも取り消される。
            let _ = self
                .connection
                .execute_batch("ROLLBACK TO nested; RELEASE nested");
        }
    }
}

/// 外側のトランザクションの有無を問わず、`work` の書き込みをまとめて確定または取り消す。
pub fn savepoint<T>(connection: &Connection, work: impl FnOnce() -> Result<T>) -> Result<T> {
    connection.execute_batch("SAVEPOINT nested")?;
    let mut guard = Savepoint {
        connection,
        released: false,
    };
    let value = work()?;
    connection.execute_batch("RELEASE nested")?;
    guard.released = true;
    Ok(value)
}

pub fn data_version(connection: &Connection) -> Result<i64> {
    Ok(connection.pragma_query_value(None, "data_version", |row| row.get(0))?)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pragma<T: rusqlite::types::FromSql>(connection: &Connection, name: &str) -> T {
        connection
            .pragma_query_value(None, name, |row| row.get(0))
            .unwrap()
    }

    fn setting(connection: &Connection) -> String {
        connection
            .query_row(
                "SELECT value FROM settings WHERE key = 'defaultProductivity'",
                [],
                |row| row.get(0),
            )
            .unwrap()
    }

    mod 接続と初期化 {
        use super::*;

        #[test]
        fn walと外部キーを有効にして初期値を投入する() {
            let root = tempfile::tempdir().unwrap();
            let connection = open(root.path()).unwrap();

            assert_eq!(pragma::<String>(&connection, "journal_mode"), "wal");
            assert_eq!(pragma::<i64>(&connection, "foreign_keys"), 1);
            assert_eq!(setting(&connection), "1.25");
            assert!(root.path().join("FP Studio").join("FP Studio.db").is_file());
        }

        #[test]
        fn 開き直しても保存済みのデフォルト生産性を上書きしない() {
            let root = tempfile::tempdir().unwrap();
            open(root.path())
                .unwrap()
                .execute("UPDATE settings SET value = '2.5'", [])
                .unwrap();

            assert_eq!(setting(&open(root.path()).unwrap()), "2.5");
        }

        #[test]
        fn 複数の接続が同時に初回起動してもすべて成功する() {
            let root = tempfile::tempdir().unwrap();
            std::thread::scope(|scope| {
                let handles: Vec<_> = (0..4)
                    .map(|_| scope.spawn(|| open(root.path()).map(drop)))
                    .collect();
                for handle in handles {
                    handle.join().unwrap().unwrap();
                }
            });
        }
    }

    mod トランザクション {
        use super::*;

        fn insert(connection: &Connection, key: &str) -> Result<()> {
            connection.execute("INSERT INTO settings VALUES (?1, 'v', 't')", [key])?;
            Ok(())
        }

        fn count(connection: &Connection) -> i64 {
            connection
                .query_row("SELECT COUNT(*) FROM settings", [], |row| row.get(0))
                .unwrap()
        }

        #[test]
        fn 書き込みの途中で失敗したらすべて取り消す() {
            let root = tempfile::tempdir().unwrap();
            let connection = open(root.path()).unwrap();

            let result: Result<()> = write_transaction(&connection, || {
                insert(&connection, "a")?;
                Err(StudioError::new("失敗"))
            });

            assert!(result.is_err());
            assert_eq!(count(&connection), 1);
        }

        #[test]
        fn 入れ子の失敗はその範囲だけを取り消す() {
            let root = tempfile::tempdir().unwrap();
            let connection = open(root.path()).unwrap();

            write_transaction(&connection, || {
                insert(&connection, "a")?;
                let nested: Result<()> = savepoint(&connection, || {
                    insert(&connection, "b")?;
                    Err(StudioError::new("失敗"))
                });
                assert!(nested.is_err());
                savepoint(&connection, || insert(&connection, "c"))
            })
            .unwrap();

            assert_eq!(count(&connection), 3);
        }
    }
}

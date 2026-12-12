//! スキーマの作成と版数が変わったときの移行（`main/database/migration.ts` の移植）。

use std::collections::HashMap;
use std::fs;
use std::path::Path;

use rusqlite::types::Value;
use rusqlite::{Connection, OptionalExtension, params, params_from_iter};
use serde_json::{Map, Value as Json, json};

use crate::domain::fp::parse_number;
use crate::domain::{Result, StudioError, now_iso};

pub const CURRENT_SCHEMA_VERSION: &str = "1.1.0";

const CREATE_TABLES_SQL: &str = "
  CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    productivity REAL NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS function_entries (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    function_type TEXT NOT NULL,
    det INTEGER NOT NULL,
    reference_count INTEGER NOT NULL,
    difficulty TEXT NOT NULL,
    function_points INTEGER NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS schema_version (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    version TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
";

const PROJECT_COLUMNS: [&str; 6] = [
    "id",
    "name",
    "description",
    "created_at",
    "updated_at",
    "productivity",
];
const FUNCTION_ENTRY_COLUMNS: [&str; 11] = [
    "id",
    "project_id",
    "name",
    "function_type",
    "det",
    "reference_count",
    "difficulty",
    "function_points",
    "note",
    "created_at",
    "updated_at",
];
const SETTING_COLUMNS: [&str; 3] = ["key", "value", "updated_at"];

type Row = HashMap<String, Value>;

struct ExportedTables {
    projects: Vec<Row>,
    function_entries: Vec<Row>,
    settings: Vec<Row>,
}

fn table_exists(connection: &Connection, table: &str) -> Result<bool> {
    Ok(connection
        .query_row(
            "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?1",
            [table],
            |_| Ok(()),
        )
        .optional()?
        .is_some())
}

fn fetch_rows(connection: &Connection, table: &str) -> Result<Vec<Row>> {
    if !table_exists(connection, table)? {
        return Ok(Vec::new());
    }
    let mut statement = connection.prepare(&format!("SELECT * FROM {table}"))?;
    let names: Vec<String> = statement.column_names().map(String::from).collect();
    let rows = statement
        .query_map([], |row| {
            names
                .iter()
                .enumerate()
                .map(|(index, name)| Ok((name.clone(), row.get::<_, Value>(index)?)))
                .collect::<rusqlite::Result<Row>>()
        })?
        .collect::<rusqlite::Result<_>>()?;
    Ok(rows)
}

fn to_json(value: &Value) -> Json {
    match value {
        Value::Null => Json::Null,
        Value::Integer(number) => json!(number),
        Value::Real(number) => json!(number),
        Value::Text(text) => json!(text),
        Value::Blob(bytes) => json!(bytes),
    }
}

fn rows_to_json(rows: &[Row]) -> Json {
    rows.iter()
        .map(|row| {
            row.iter()
                .map(|(name, value)| (name.clone(), to_json(value)))
                .collect::<Map<_, _>>()
        })
        .map(Json::Object)
        .collect()
}

fn write_backup(
    app_directory: &Path,
    from_version: Option<&str>,
    tables: &ExportedTables,
) -> Result<()> {
    let backup = json!({
        "fromVersion": from_version,
        "exportedAt": now_iso(),
        "tables": {
            "projects": rows_to_json(&tables.projects),
            "function_entries": rows_to_json(&tables.function_entries),
            "settings": rows_to_json(&tables.settings),
        }
    });
    let directory = app_directory.join("migration-backups");
    fs::create_dir_all(&directory)?;
    let path = directory.join(format!(
        "migration-backup-{}.json",
        chrono::Utc::now().timestamp_millis()
    ));
    let text = serde_json::to_string_pretty(&backup)
        .map_err(|error| StudioError::new(error.to_string()))?;
    fs::write(path, text)?;
    Ok(())
}

fn text_of(value: Option<&Value>) -> Value {
    Value::Text(match value {
        None => "undefined".into(),
        Some(Value::Null) => "null".into(),
        Some(Value::Integer(number)) => number.to_string(),
        Some(Value::Real(number)) => number.to_string(),
        Some(Value::Text(text)) => text.clone(),
        Some(Value::Blob(bytes)) => String::from_utf8_lossy(bytes).into_owned(),
    })
}

/// 旧データの生産性は、数値か数値として読める文字列なら引き継ぎ、それ以外は 1 にする。
fn productivity_of(value: Option<&Value>) -> Value {
    let parsed = match value {
        Some(Value::Integer(number)) => *number as f64,
        Some(Value::Real(number)) => *number,
        Some(Value::Text(text)) => parse_number(text),
        _ => f64::NAN,
    };
    Value::Real(if parsed.is_finite() { parsed } else { 1.0 })
}

fn insert_row(
    connection: &Connection,
    table: &str,
    columns: &[&str],
    values: Vec<Value>,
) -> Result<()> {
    let placeholders = vec!["?"; columns.len()].join(", ");
    connection
        .prepare_cached(&format!(
            "INSERT INTO {table} ({}) VALUES ({placeholders})",
            columns.join(", ")
        ))?
        .execute(params_from_iter(values))?;
    Ok(())
}

/// 旧データに列が無い場合は失敗させ、呼び出し元のトランザクションで取り消す。
fn insert_as_is(connection: &Connection, table: &str, columns: &[&str], row: &Row) -> Result<()> {
    let values = columns
        .iter()
        .map(|column| {
            row.get(*column).cloned().ok_or_else(|| {
                StudioError::new(format!("移行元の {table} に列 {column} がありません。"))
            })
        })
        .collect::<Result<_>>()?;
    insert_row(connection, table, columns, values)
}

fn import_tables(connection: &Connection, tables: &ExportedTables) -> Result<()> {
    for row in &tables.projects {
        let values = PROJECT_COLUMNS
            .iter()
            .map(|&column| match column {
                "productivity" => productivity_of(row.get(column)),
                _ => text_of(row.get(column)),
            })
            .collect();
        insert_row(connection, "projects", &PROJECT_COLUMNS, values)?;
    }
    for row in &tables.function_entries {
        insert_as_is(connection, "function_entries", &FUNCTION_ENTRY_COLUMNS, row)?;
    }
    for row in &tables.settings {
        insert_as_is(connection, "settings", &SETTING_COLUMNS, row)?;
    }
    Ok(())
}

fn read_schema_version(connection: &Connection) -> Result<Option<String>> {
    Ok(connection
        .query_row(
            "SELECT version FROM schema_version WHERE id = 1",
            [],
            |row| row.get(0),
        )
        .optional()?)
}

/// テーブルを用意し、版数が違えば JSON へ退避してから作り直す。
/// 呼び出し元が書き込みトランザクションで囲むこと。
pub fn ensure_schema(connection: &Connection, app_directory: &Path) -> Result<()> {
    connection.execute_batch(CREATE_TABLES_SQL)?;
    let stored = read_schema_version(connection)?;
    if stored.as_deref() == Some(CURRENT_SCHEMA_VERSION) {
        return Ok(());
    }

    let tables = ExportedTables {
        projects: fetch_rows(connection, "projects")?,
        function_entries: fetch_rows(connection, "function_entries")?,
        settings: fetch_rows(connection, "settings")?,
    };
    let has_data = !(tables.projects.is_empty()
        && tables.function_entries.is_empty()
        && tables.settings.is_empty());

    if has_data || stored.is_some() {
        write_backup(app_directory, stored.as_deref(), &tables)?;
        connection.execute_batch(
            "DROP TABLE IF EXISTS function_entries;
             DROP TABLE IF EXISTS projects;
             DROP TABLE IF EXISTS settings;
             DROP TABLE IF EXISTS schema_version;",
        )?;
        connection.execute_batch(CREATE_TABLES_SQL)?;
        import_tables(connection, &tables)?;
    }

    connection.execute(
        "INSERT INTO schema_version (id, version, updated_at) VALUES (1, ?1, ?2)
         ON CONFLICT(id) DO UPDATE SET version = excluded.version, updated_at = excluded.updated_at",
        params![CURRENT_SCHEMA_VERSION, now_iso()],
    )?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use std::path::PathBuf;

    use super::*;
    use crate::database;

    fn backups(root: &Path) -> Vec<PathBuf> {
        fs::read_dir(root.join("FP Studio").join("migration-backups"))
            .map(|entries| entries.map(|entry| entry.unwrap().path()).collect())
            .unwrap_or_default()
    }

    fn text(connection: &Connection, sql: &str) -> String {
        connection.query_row(sql, [], |row| row.get(0)).unwrap()
    }

    fn raw_connection(root: &Path) -> Connection {
        let directory = root.join("FP Studio");
        fs::create_dir_all(&directory).unwrap();
        Connection::open(directory.join("FP Studio.db")).unwrap()
    }

    /// 版数を持たず、生産性を文字列で保存していた旧形式。
    fn create_legacy_database(root: &Path, entry_columns: &str, entry_values: &str) {
        raw_connection(root)
            .execute_batch(&format!(
                "CREATE TABLE projects (id TEXT PRIMARY KEY, name TEXT, description TEXT,
                   created_at TEXT, updated_at TEXT, productivity TEXT);
                 INSERT INTO projects VALUES ('p1', '旧案件', '説明', 't1', 't2', '2.5');
                 INSERT INTO projects VALUES ('p2', '壊れた生産性', '', 't1', 't2', 'abc');
                 CREATE TABLE function_entries ({entry_columns});
                 INSERT INTO function_entries VALUES ({entry_values});
                 CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT);
                 INSERT INTO settings VALUES ('defaultProductivity', '3', 't1');"
            ))
            .unwrap();
    }

    const ENTRY_COLUMNS: &str = "id, project_id, name, function_type, det, reference_count,
        difficulty, function_points, note, created_at, updated_at";
    const ENTRY_VALUES: &str = "'e1', 'p1', '機能', 'EI', 5, 2, 'Average', 4, 'メモ', 't1', 't2'";

    mod スキーマ初期化 {
        use super::*;

        #[test]
        fn 空のdbには4テーブルと版数を作りバックアップは作らない() {
            let root = tempfile::tempdir().unwrap();
            let connection = database::open(root.path()).unwrap();

            assert_eq!(
                text(
                    &connection,
                    "SELECT group_concat(name) FROM
                       (SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name)"
                ),
                "function_entries,projects,schema_version,settings"
            );
            assert_eq!(
                text(&connection, "SELECT version FROM schema_version"),
                "1.1.0"
            );
            assert!(backups(root.path()).is_empty());
        }

        #[test]
        fn 版数が同じなら移行しない() {
            let root = tempfile::tempdir().unwrap();
            drop(database::open(root.path()).unwrap());
            drop(database::open(root.path()).unwrap());

            assert!(backups(root.path()).is_empty());
        }
    }

    mod スキーマ移行 {
        use super::*;

        #[test]
        fn 旧データをjsonへ退避してから同じ内容を再投入する() {
            let root = tempfile::tempdir().unwrap();
            create_legacy_database(root.path(), ENTRY_COLUMNS, ENTRY_VALUES);

            let connection = database::open(root.path()).unwrap();

            let files = backups(root.path());
            assert_eq!(files.len(), 1);
            let backup: Json =
                serde_json::from_str(&fs::read_to_string(&files[0]).unwrap()).unwrap();
            assert_eq!(backup["fromVersion"], Json::Null);
            assert_eq!(backup["tables"]["projects"][0]["productivity"], "2.5");
            assert_eq!(backup["tables"]["function_entries"][0]["det"], 5);

            assert_eq!(
                text(
                    &connection,
                    "SELECT group_concat(productivity) FROM
                       (SELECT productivity FROM projects ORDER BY id)"
                ),
                "2.5,1.0"
            );
            assert_eq!(
                text(&connection, "SELECT note FROM function_entries"),
                "メモ"
            );
            assert_eq!(text(&connection, "SELECT value FROM settings"), "3");
            assert_eq!(
                text(&connection, "SELECT version FROM schema_version"),
                "1.1.0"
            );
        }

        #[test]
        fn 記録された版数が古ければデータが無くても移行する() {
            let root = tempfile::tempdir().unwrap();
            database::open(root.path())
                .unwrap()
                .execute_batch("DELETE FROM settings; UPDATE schema_version SET version = '1.0.0'")
                .unwrap();

            let connection = database::open(root.path()).unwrap();

            let files = backups(root.path());
            assert_eq!(files.len(), 1);
            assert!(
                fs::read_to_string(&files[0])
                    .unwrap()
                    .contains(r#""fromVersion": "1.0.0""#)
            );
            assert_eq!(
                text(&connection, "SELECT version FROM schema_version"),
                "1.1.0"
            );
        }

        #[test]
        fn 再投入に失敗したらdbの変更をすべて取り消す() {
            let root = tempfile::tempdir().unwrap();
            // note 列の無い旧データは再投入できない。
            create_legacy_database(
                root.path(),
                "id, project_id, name, function_type, det, reference_count,
                 difficulty, function_points, created_at, updated_at",
                "'e1', 'p1', '機能', 'EI', 5, 2, 'Average', 4, 't1', 't2'",
            );

            let error = database::open(root.path()).unwrap_err();

            assert!(error.message().contains("note"));
            let connection = raw_connection(root.path());
            assert_eq!(
                text(
                    &connection,
                    "SELECT productivity FROM projects WHERE id = 'p1'"
                ),
                "2.5"
            );
            assert!(!table_exists(&connection, "schema_version").unwrap());
        }

        #[test]
        fn 数値型の生産性をそのまま引き継ぐ() {
            assert_eq!(productivity_of(Some(&Value::Integer(2))), Value::Real(2.0));
            assert_eq!(productivity_of(Some(&Value::Real(1.25))), Value::Real(1.25));
        }

        #[test]
        fn 版数未記録でもプロジェクトだけあれば移行する() {
            let root = tempfile::tempdir().unwrap();
            let connection = raw_connection(root.path());
            connection
                .execute_batch(
                    "CREATE TABLE projects (
                        id TEXT PRIMARY KEY,
                        name TEXT NOT NULL,
                        description TEXT NOT NULL DEFAULT '',
                        created_at TEXT NOT NULL,
                        updated_at TEXT NOT NULL,
                        productivity REAL NOT NULL DEFAULT 1
                    );
                    INSERT INTO projects (id, name, description, created_at, updated_at, productivity)
                    VALUES ('p1', '案件', '', 't1', 't2', 1.5);",
                )
                .unwrap();
            drop(connection);

            let connection = database::open(root.path()).unwrap();
            assert_eq!(backups(root.path()).len(), 1);
            assert_eq!(
                text(&connection, "SELECT version FROM schema_version"),
                "1.1.0"
            );
        }

        #[test]
        fn 版数未記録でも設定だけあれば移行する() {
            let root = tempfile::tempdir().unwrap();
            let connection = raw_connection(root.path());
            connection
                .execute_batch(
                    "CREATE TABLE settings (
                        key TEXT PRIMARY KEY,
                        value TEXT NOT NULL,
                        updated_at TEXT NOT NULL
                    );
                    INSERT INTO settings (key, value, updated_at)
                    VALUES ('defaultProductivity', '2', 't1');",
                )
                .unwrap();
            drop(connection);

            let connection = database::open(root.path()).unwrap();
            assert_eq!(backups(root.path()).len(), 1);
            assert_eq!(
                text(&connection, "SELECT version FROM schema_version"),
                "1.1.0"
            );
        }
    }
}

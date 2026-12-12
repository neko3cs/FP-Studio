//! プロジェクト・機能・設定の読み書き（`main/repositories/studio-repository.ts` の移植）。

use rusqlite::types::{Type, Value};
use rusqlite::{Connection, OptionalExtension, Row, params};

use super::settings_parsing::build_studio_settings;
use crate::database;
use crate::domain::Result;
use crate::domain::fp::{
    ComplexityLevel, FunctionEntry, FunctionType, ProjectRecord, StudioSettings, parse_number,
};
use crate::domain::now_iso;

pub trait StudioRepository {
    /// 更新日時の降順。
    fn list_projects(&self) -> Result<Vec<ProjectRecord>>;
    fn get_project(&self, project_id: &str) -> Result<Option<ProjectRecord>>;
    fn create_project(&self, project: &ProjectRecord) -> Result<()>;
    fn update_project_timestamp(&self, project_id: &str, updated_at: &str) -> Result<()>;
    fn rename_project(&self, project_id: &str, name: &str, updated_at: &str) -> Result<()>;
    fn set_project_productivity(
        &self,
        project_id: &str,
        productivity: f64,
        updated_at: &str,
    ) -> Result<()>;
    /// 属する機能は外部キーの `ON DELETE CASCADE` で消える。
    fn delete_project(&self, project_id: &str) -> Result<()>;
    /// 作成日時の降順。
    fn list_function_entries(&self, project_id: &str) -> Result<Vec<FunctionEntry>>;
    fn create_function_entry(&self, entry: &FunctionEntry) -> Result<()>;
    fn update_function_entry(&self, entry: &FunctionEntry) -> Result<()>;
    fn delete_function_entry(&self, entry_id: &str) -> Result<()>;
    fn get_settings(&self) -> Result<StudioSettings>;
    fn set_default_productivity(&self, value: f64) -> Result<()>;
    /// `work` の中の書き込みを1つのトランザクションにまとめる。`work` が失敗したらすべて取り消す。
    fn transaction<T>(&self, work: impl FnOnce() -> Result<T>) -> Result<T>;
}

pub struct SqliteStudioRepository<'a> {
    connection: &'a Connection,
}

impl<'a> SqliteStudioRepository<'a> {
    pub fn new(connection: &'a Connection) -> Self {
        Self { connection }
    }
}

const PROJECT_SELECT: &str =
    "SELECT id, name, description, created_at, updated_at, productivity FROM projects";

fn project_from_row(row: &Row<'_>) -> rusqlite::Result<ProjectRecord> {
    Ok(ProjectRecord {
        id: row.get(0)?,
        name: row.get(1)?,
        description: row.get(2)?,
        created_at: row.get(3)?,
        updated_at: row.get(4)?,
        productivity: match row.get::<_, Value>(5)? {
            Value::Null => None,
            Value::Integer(number) => Some(number as f64),
            Value::Real(number) => Some(number),
            Value::Text(text) => Some(parse_number(&text)),
            Value::Blob(_) => Some(f64::NAN),
        },
    })
}

fn parsed_column<T>(
    row: &Row<'_>,
    index: usize,
    parse: fn(&str) -> Option<T>,
) -> rusqlite::Result<T> {
    let text: String = row.get(index)?;
    parse(&text).ok_or_else(|| {
        rusqlite::Error::FromSqlConversionFailure(
            index,
            Type::Text,
            format!("未知の値です: {text}").into(),
        )
    })
}

fn entry_from_row(row: &Row<'_>) -> rusqlite::Result<FunctionEntry> {
    Ok(FunctionEntry {
        id: row.get(0)?,
        project_id: row.get(1)?,
        name: row.get(2)?,
        function_type: parsed_column(row, 3, FunctionType::parse)?,
        det: row.get(4)?,
        reference_count: row.get(5)?,
        difficulty: parsed_column(row, 6, ComplexityLevel::parse)?,
        function_points: row.get(7)?,
        note: row.get(8)?,
        created_at: row.get(9)?,
        updated_at: row.get(10)?,
    })
}

impl StudioRepository for SqliteStudioRepository<'_> {
    fn list_projects(&self) -> Result<Vec<ProjectRecord>> {
        let mut statement = self
            .connection
            .prepare(&format!("{PROJECT_SELECT} ORDER BY updated_at DESC"))?;
        let projects = statement
            .query_map([], project_from_row)?
            .collect::<rusqlite::Result<_>>()?;
        Ok(projects)
    }

    fn get_project(&self, project_id: &str) -> Result<Option<ProjectRecord>> {
        Ok(self
            .connection
            .query_row(
                &format!("{PROJECT_SELECT} WHERE id = ?1"),
                [project_id],
                project_from_row,
            )
            .optional()?)
    }

    fn create_project(&self, project: &ProjectRecord) -> Result<()> {
        self.connection.execute(
            "INSERT INTO projects (id, name, description, created_at, updated_at, productivity)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![
                project.id,
                project.name,
                project.description,
                project.created_at,
                project.updated_at,
                project.productivity
            ],
        )?;
        Ok(())
    }

    fn update_project_timestamp(&self, project_id: &str, updated_at: &str) -> Result<()> {
        self.connection.execute(
            "UPDATE projects SET updated_at = ?2 WHERE id = ?1",
            params![project_id, updated_at],
        )?;
        Ok(())
    }

    fn rename_project(&self, project_id: &str, name: &str, updated_at: &str) -> Result<()> {
        self.connection.execute(
            "UPDATE projects SET name = ?2, updated_at = ?3 WHERE id = ?1",
            params![project_id, name, updated_at],
        )?;
        Ok(())
    }

    fn set_project_productivity(
        &self,
        project_id: &str,
        productivity: f64,
        updated_at: &str,
    ) -> Result<()> {
        self.connection.execute(
            "UPDATE projects SET productivity = ?2, updated_at = ?3 WHERE id = ?1",
            params![project_id, productivity, updated_at],
        )?;
        Ok(())
    }

    fn delete_project(&self, project_id: &str) -> Result<()> {
        self.connection
            .execute("DELETE FROM projects WHERE id = ?1", [project_id])?;
        Ok(())
    }

    fn list_function_entries(&self, project_id: &str) -> Result<Vec<FunctionEntry>> {
        let mut statement = self.connection.prepare(
            "SELECT id, project_id, name, function_type, det, reference_count, difficulty,
                    function_points, note, created_at, updated_at
             FROM function_entries WHERE project_id = ?1 ORDER BY created_at DESC",
        )?;
        let entries = statement
            .query_map([project_id], entry_from_row)?
            .collect::<rusqlite::Result<_>>()?;
        Ok(entries)
    }

    fn create_function_entry(&self, entry: &FunctionEntry) -> Result<()> {
        self.connection.execute(
            "INSERT INTO function_entries (id, project_id, name, function_type, det,
                reference_count, difficulty, function_points, note, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
            params![
                entry.id,
                entry.project_id,
                entry.name,
                entry.function_type.as_str(),
                entry.det,
                entry.reference_count,
                entry.difficulty.as_str(),
                entry.function_points,
                entry.note,
                entry.created_at,
                entry.updated_at
            ],
        )?;
        Ok(())
    }

    fn update_function_entry(&self, entry: &FunctionEntry) -> Result<()> {
        self.connection.execute(
            "UPDATE function_entries SET name = ?2, function_type = ?3, det = ?4,
                reference_count = ?5, difficulty = ?6, function_points = ?7, note = ?8,
                updated_at = ?9
             WHERE id = ?1",
            params![
                entry.id,
                entry.name,
                entry.function_type.as_str(),
                entry.det,
                entry.reference_count,
                entry.difficulty.as_str(),
                entry.function_points,
                entry.note,
                entry.updated_at
            ],
        )?;
        Ok(())
    }

    fn delete_function_entry(&self, entry_id: &str) -> Result<()> {
        self.connection
            .execute("DELETE FROM function_entries WHERE id = ?1", [entry_id])?;
        Ok(())
    }

    fn get_settings(&self) -> Result<StudioSettings> {
        let mut statement = self.connection.prepare("SELECT key, value FROM settings")?;
        let rows = statement
            .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))?
            .collect::<rusqlite::Result<Vec<(String, String)>>>()?;
        Ok(build_studio_settings(&rows))
    }

    fn set_default_productivity(&self, value: f64) -> Result<()> {
        self.connection.execute(
            "INSERT INTO settings (key, value, updated_at) VALUES ('defaultProductivity', ?1, ?2)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
            params![value.to_string(), now_iso()],
        )?;
        Ok(())
    }

    fn transaction<T>(&self, work: impl FnOnce() -> Result<T>) -> Result<T> {
        database::savepoint(self.connection, work)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::StudioError;

    fn open() -> (tempfile::TempDir, Connection) {
        let root = tempfile::tempdir().unwrap();
        let connection = database::open(root.path()).unwrap();
        (root, connection)
    }

    fn project(id: &str, updated_at: &str) -> ProjectRecord {
        ProjectRecord {
            id: id.into(),
            name: format!("案件{id}"),
            description: "説明".into(),
            created_at: "2026-01-01T00:00:00.000Z".into(),
            updated_at: updated_at.into(),
            productivity: Some(1.5),
        }
    }

    fn entry(id: &str, project_id: &str, created_at: &str) -> FunctionEntry {
        FunctionEntry {
            id: id.into(),
            project_id: project_id.into(),
            name: "顧客登録".into(),
            function_type: FunctionType::EI,
            det: 5.0,
            reference_count: 2.0,
            difficulty: ComplexityLevel::Average,
            function_points: 4.0,
            note: "メモ".into(),
            created_at: created_at.into(),
            updated_at: created_at.into(),
        }
    }

    mod プロジェクトの読み書き {
        use super::*;

        #[test]
        fn 保存した内容を読み戻し更新を反映する() {
            let (_root, connection) = open();
            let repository = SqliteStudioRepository::new(&connection);
            repository.create_project(&project("1", "a")).unwrap();
            assert_eq!(
                repository.get_project("1").unwrap(),
                Some(project("1", "a"))
            );
            assert_eq!(repository.get_project("missing").unwrap(), None);

            repository.rename_project("1", "新名称", "b").unwrap();
            repository.set_project_productivity("1", 2.25, "c").unwrap();
            let stored = repository.get_project("1").unwrap().unwrap();
            assert_eq!(stored.name, "新名称");
            assert_eq!(stored.productivity, Some(2.25));
            assert_eq!(stored.updated_at, "c");

            repository.update_project_timestamp("1", "d").unwrap();
            assert_eq!(
                repository.get_project("1").unwrap().unwrap().updated_at,
                "d"
            );
        }

        #[test]
        fn 一覧は更新日時の降順() {
            let (_root, connection) = open();
            let repository = SqliteStudioRepository::new(&connection);
            for (id, updated_at) in [("old", "1"), ("new", "3"), ("middle", "2")] {
                repository.create_project(&project(id, updated_at)).unwrap();
            }

            let ids: Vec<_> = repository
                .list_projects()
                .unwrap()
                .into_iter()
                .map(|p| p.id)
                .collect();
            assert_eq!(ids, ["new", "middle", "old"]);
        }

        #[test]
        fn 削除すると属する機能も消える() {
            let (_root, connection) = open();
            let repository = SqliteStudioRepository::new(&connection);
            repository.create_project(&project("1", "a")).unwrap();
            repository.create_project(&project("2", "a")).unwrap();
            repository
                .create_function_entry(&entry("e1", "1", "a"))
                .unwrap();
            repository
                .create_function_entry(&entry("e2", "2", "a"))
                .unwrap();

            repository.delete_project("1").unwrap();

            assert!(repository.list_function_entries("1").unwrap().is_empty());
            assert_eq!(repository.list_function_entries("2").unwrap().len(), 1);
        }

        #[test]
        fn 存在しないプロジェクトの機能は保存できない() {
            let (_root, connection) = open();
            let repository = SqliteStudioRepository::new(&connection);

            assert!(
                repository
                    .create_function_entry(&entry("e1", "missing", "a"))
                    .is_err()
            );
        }
    }

    mod 機能の読み書き {
        use super::*;

        #[test]
        fn 一覧は作成日時の降順() {
            let (_root, connection) = open();
            let repository = SqliteStudioRepository::new(&connection);
            repository.create_project(&project("1", "a")).unwrap();
            for (id, created_at) in [("old", "1"), ("new", "3"), ("middle", "2")] {
                repository
                    .create_function_entry(&entry(id, "1", created_at))
                    .unwrap();
            }

            let ids: Vec<_> = repository
                .list_function_entries("1")
                .unwrap()
                .into_iter()
                .map(|e| e.id)
                .collect();
            assert_eq!(ids, ["new", "middle", "old"]);
        }

        #[test]
        fn 更新は作成日時を変えず削除は対象だけを消す() {
            let (_root, connection) = open();
            let repository = SqliteStudioRepository::new(&connection);
            repository.create_project(&project("1", "a")).unwrap();
            repository
                .create_function_entry(&entry("e1", "1", "a"))
                .unwrap();
            let updated = FunctionEntry {
                name: "更新後".into(),
                function_type: FunctionType::ILF,
                det: 60.0,
                reference_count: 6.0,
                difficulty: ComplexityLevel::High,
                function_points: 15.0,
                note: String::new(),
                created_at: "ignored".into(),
                updated_at: "b".into(),
                ..entry("e1", "1", "a")
            };

            repository.update_function_entry(&updated).unwrap();

            assert_eq!(
                repository.list_function_entries("1").unwrap(),
                [FunctionEntry {
                    created_at: "a".into(),
                    ..updated
                }]
            );
            repository.delete_function_entry("e1").unwrap();
            assert!(repository.list_function_entries("1").unwrap().is_empty());
        }
    }

    mod 設定とトランザクション {
        use super::*;

        #[test]
        fn デフォルト生産性を上書き保存する() {
            let (_root, connection) = open();
            let repository = SqliteStudioRepository::new(&connection);

            repository.set_default_productivity(2.5).unwrap();
            repository.set_default_productivity(3.0).unwrap();

            assert_eq!(repository.get_settings().unwrap().default_productivity, 3.0);
        }

        #[test]
        fn 途中で失敗した書き込みは残らない() {
            let (_root, connection) = open();
            let repository = SqliteStudioRepository::new(&connection);

            let result: Result<()> = repository.transaction(|| {
                repository.create_project(&project("1", "a"))?;
                Err(StudioError::new("失敗"))
            });

            assert!(result.is_err());
            assert!(repository.list_projects().unwrap().is_empty());
        }
    }
}

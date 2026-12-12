//! データ格納先の解決（`main/app-paths.ts` の移植）。GUI と CLI が同じ場所を使う。

use std::ffi::OsString;
use std::fs;
use std::path::{Path, PathBuf};

use crate::domain::{Result, StudioError};

pub const STUDIO_APP_DIRECTORY_NAME: &str = "FP Studio";
pub const STUDIO_DATABASE_FILE_NAME: &str = "FP Studio.db";
pub const APP_DATA_PATH_VARIABLE: &str = "FP_STUDIO_APP_DATA_PATH";

fn non_empty_variable(name: &str) -> Option<PathBuf> {
    std::env::var_os(name)
        .filter(|value| !value.is_empty())
        .map(PathBuf::from)
}

/// Electron の `app.getPath('appData')` と同じ場所。
/// Linux の Tauri 既定（`XDG_DATA_HOME`）は使わない。既存の DB が見えなくなるため。
pub fn default_app_data_path() -> Result<PathBuf> {
    let home = || {
        std::env::home_dir().ok_or_else(|| StudioError::new("ホームディレクトリを特定できません。"))
    };
    if cfg!(windows) {
        match non_empty_variable("APPDATA") {
            Some(path) => Ok(path),
            None => Ok(home()?.join("AppData").join("Roaming")),
        }
    } else if cfg!(target_os = "macos") {
        Ok(home()?.join("Library").join("Application Support"))
    } else {
        match non_empty_variable("XDG_CONFIG_HOME") {
            Some(path) => Ok(path),
            None => Ok(home()?.join(".config")),
        }
    }
}

/// `configured`（環境変数の値）があれば優先する。相対パスは拒否する。
pub fn resolve_app_data_path(default_path: &Path, configured: Option<OsString>) -> Result<PathBuf> {
    match configured.filter(|value| !value.is_empty()) {
        None => Ok(default_path.to_path_buf()),
        Some(value) => {
            let path = PathBuf::from(value);
            if path.is_absolute() {
                Ok(path)
            } else {
                Err(StudioError::new(
                    "FP_STUDIO_APP_DATA_PATH は絶対パスで指定してください。",
                ))
            }
        }
    }
}

/// 環境変数を反映した、このプロセスが使うデータ格納先。
pub fn studio_app_data_path() -> Result<PathBuf> {
    resolve_app_data_path(
        &default_app_data_path()?,
        std::env::var_os(APP_DATA_PATH_VARIABLE),
    )
}

pub fn studio_app_directory(app_data_path: &Path) -> PathBuf {
    app_data_path.join(STUDIO_APP_DIRECTORY_NAME)
}

pub fn ensure_studio_app_directory(app_data_path: &Path) -> Result<PathBuf> {
    let directory = studio_app_directory(app_data_path);
    fs::create_dir_all(&directory)?;
    Ok(directory)
}

pub fn database_file_path(app_data_path: &Path) -> Result<PathBuf> {
    Ok(ensure_studio_app_directory(app_data_path)?.join(STUDIO_DATABASE_FILE_NAME))
}

#[cfg(test)]
mod tests {
    use super::*;

    mod gui_と_cli_の格納先指定 {
        use super::*;

        #[test]
        fn 環境変数が未設定か空のときは既定のパスを返す() {
            let default_path = std::env::temp_dir().join("default-appdata");
            for configured in [None, Some(OsString::new())] {
                assert_eq!(
                    resolve_app_data_path(&default_path, configured).unwrap(),
                    default_path
                );
            }
        }

        #[test]
        fn 環境変数の絶対パスを優先する() {
            let configured = std::env::temp_dir().join("custom-appdata");
            assert_eq!(
                resolve_app_data_path(
                    &std::env::temp_dir().join("default-appdata"),
                    Some(configured.clone().into_os_string())
                )
                .unwrap(),
                configured
            );
        }

        #[test]
        fn 相対パスを拒否する() {
            let relative = Path::new("relative").join("appdata");
            let error =
                resolve_app_data_path(&std::env::temp_dir(), Some(relative.into_os_string()))
                    .unwrap_err();
            assert_eq!(
                error.message(),
                "FP_STUDIO_APP_DATA_PATH は絶対パスで指定してください。"
            );
        }
    }

    mod アプリ保存先の組み立てと作成 {
        use super::*;

        #[test]
        fn アプリ保存先のパスを組み立てる() {
            let base = Path::new("/tmp/appdata");
            assert_eq!(studio_app_directory(base), base.join("FP Studio"));
            assert_eq!(STUDIO_APP_DIRECTORY_NAME, "FP Studio");
            assert_eq!(STUDIO_DATABASE_FILE_NAME, "FP Studio.db");
        }

        #[test]
        fn 保存先を作成する() {
            let root = tempfile::tempdir().unwrap();
            let directory = ensure_studio_app_directory(root.path()).unwrap();
            assert_eq!(directory, root.path().join("FP Studio"));
            assert!(directory.is_dir());
        }

        #[test]
        fn ネストしたパスでも再帰的かつ冪等に作成する() {
            let root = tempfile::tempdir().unwrap();
            let app_data = root.path().join("nested").join("appdata");
            let first = ensure_studio_app_directory(&app_data).unwrap();
            let second = ensure_studio_app_directory(&app_data).unwrap();
            assert_eq!(first, app_data.join("FP Studio"));
            assert_eq!(second, first);
            assert!(first.is_dir());
        }

        #[test]
        fn dbファイル名にfp_studio_dbを使う() {
            let root = tempfile::tempdir().unwrap();
            assert_eq!(
                database_file_path(root.path()).unwrap(),
                root.path().join("FP Studio").join("FP Studio.db")
            );
        }

        #[test]
        fn 環境変数と既定のデータ格納先を絶対パスで解決する() {
            assert!(non_empty_variable("PATH").is_some_and(|path| !path.as_os_str().is_empty()));
            assert!(non_empty_variable("FP_STUDIO_NON_EXISTENT_TEST_VAR_99999").is_none());
            assert!(default_app_data_path().unwrap().is_absolute());
            assert!(studio_app_data_path().unwrap().is_absolute());
        }
    }
}

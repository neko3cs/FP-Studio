//! プロジェクト・機能・設定・Excel 出力のコマンド。引数は `StudioApi` と同じ `input` オブジェクト。

use tauri::{AppHandle, Runtime, State, WebviewWindow};
use tauri_plugin_dialog::DialogExt;

use fp_studio_core::domain::StudioError;
use fp_studio_core::domain::fp::{
    AnalyzeOptions, CreateFunctionEntryInput, CreateProjectInput, DeleteFunctionEntryInput,
    DeleteProjectInput, DuplicateProjectInput, ExportProjectInput, GetProjectInput, ProjectDetail,
    ProjectSummary, RenameProjectInput, StudioSettings, UpdateFunctionEntryInput,
    UpdateProjectProductivityInput, UpdateSettingsInput,
};
use fp_studio_core::export::{build_project_workbook, default_export_file_name};
use fp_studio_core::services::Studio;

type CommandResult<T> = Result<T, String>;

fn message(error: StudioError) -> String {
    error.to_string()
}

#[tauri::command(async)]
pub fn list_projects(studio: State<'_, Studio>) -> CommandResult<Vec<ProjectSummary>> {
    studio
        .read(|service| service.list_projects())
        .map_err(message)
}

#[tauri::command(async)]
pub fn get_project(
    studio: State<'_, Studio>,
    input: GetProjectInput,
) -> CommandResult<Option<ProjectDetail>> {
    studio
        .read(|service| service.get_project_detail(&input.project_id))
        .map_err(message)
}

#[tauri::command(async)]
pub fn create_project(
    studio: State<'_, Studio>,
    input: CreateProjectInput,
) -> CommandResult<ProjectDetail> {
    studio
        .write(|service| service.create_project(&input))
        .map_err(message)
}

#[tauri::command(async)]
pub fn duplicate_project(
    studio: State<'_, Studio>,
    input: DuplicateProjectInput,
) -> CommandResult<ProjectDetail> {
    studio
        .write(|service| service.duplicate_project(&input))
        .map_err(message)
}

#[tauri::command(async)]
pub fn rename_project(
    studio: State<'_, Studio>,
    input: RenameProjectInput,
) -> CommandResult<ProjectDetail> {
    studio
        .write(|service| service.rename_project(&input))
        .map_err(message)
}

#[tauri::command(async)]
pub fn delete_project(studio: State<'_, Studio>, input: DeleteProjectInput) -> CommandResult<()> {
    studio
        .write(|service| service.delete_project(&input.project_id))
        .map_err(message)
}

#[tauri::command(async)]
pub fn create_function_entry(
    studio: State<'_, Studio>,
    input: CreateFunctionEntryInput,
) -> CommandResult<ProjectDetail> {
    studio
        .write(|service| service.create_function_entry(&input))
        .map_err(message)
}

#[tauri::command(async)]
pub fn update_function_entry(
    studio: State<'_, Studio>,
    input: UpdateFunctionEntryInput,
) -> CommandResult<ProjectDetail> {
    studio
        .write(|service| service.update_function_entry(&input))
        .map_err(message)
}

#[tauri::command(async)]
pub fn delete_function_entry(
    studio: State<'_, Studio>,
    input: DeleteFunctionEntryInput,
) -> CommandResult<ProjectDetail> {
    studio
        .write(|service| service.delete_function_entry(&input))
        .map_err(message)
}

#[tauri::command(async)]
pub fn update_project_productivity(
    studio: State<'_, Studio>,
    input: UpdateProjectProductivityInput,
) -> CommandResult<ProjectDetail> {
    studio
        .write(|service| service.update_project_productivity(&input))
        .map_err(message)
}

#[tauri::command(async)]
pub fn get_settings(studio: State<'_, Studio>) -> CommandResult<StudioSettings> {
    studio
        .read(|service| service.get_settings())
        .map_err(message)
}

#[tauri::command(async)]
pub fn update_settings(
    studio: State<'_, Studio>,
    input: UpdateSettingsInput,
) -> CommandResult<StudioSettings> {
    studio
        .write(|service| service.update_settings(&input))
        .map_err(message)
}

/// 保存ダイアログを開く前に、ブックの内容と既定ファイル名を同じ読み取りで用意する。
fn prepare_export(studio: &Studio, project_id: &str) -> CommandResult<(Vec<u8>, String)> {
    studio
        .read(|service| {
            let project = service
                .get_project_detail(project_id)?
                .ok_or_else(|| StudioError::new("対象のプロジェクトが見つかりません。"))?;
            let settings = service.get_settings()?;
            Ok((
                build_project_workbook(&project, AnalyzeOptions::from(&settings))?,
                default_export_file_name(&project.summary.name),
            ))
        })
        .map_err(message)
}

#[tauri::command]
pub async fn export_project_to_excel<R: Runtime>(
    app: AppHandle<R>,
    window: WebviewWindow<R>,
    studio: State<'_, Studio>,
    input: ExportProjectInput,
) -> CommandResult<()> {
    let (workbook, file_name) = prepare_export(&studio, &input.project_id)?;
    // async コマンドはメインスレッド外で動くため、ダイアログの完了を待てる。
    let selected = app
        .dialog()
        .file()
        .set_parent(&window)
        .set_title("Excelへエクスポート")
        .set_file_name(file_name)
        .add_filter("Excel Workbook", &["xlsx"])
        .blocking_save_file();
    let Some(selected) = selected else {
        return Ok(());
    };
    let path = selected.into_path().map_err(|error| error.to_string())?;
    std::fs::write(path, workbook).map_err(|error| error.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn studio() -> (tempfile::TempDir, Studio) {
        let root = tempfile::tempdir().unwrap();
        let studio = Studio::open(root.path()).unwrap();
        (root, studio)
    }

    mod excel_出力の準備 {
        use super::*;

        #[test]
        fn ブックの内容と既定ファイル名を返す() {
            let (_root, studio) = studio();
            let project = studio
                .write(|service| {
                    service.create_project(&CreateProjectInput {
                        name: "受注管理".into(),
                        description: String::new(),
                    })
                })
                .unwrap();

            let (workbook, file_name) = prepare_export(&studio, &project.summary.id).unwrap();

            assert!(workbook.starts_with(b"PK"));
            assert!(file_name.starts_with("受注管理-"));
        }

        #[test]
        fn 対象が無ければダイアログを開く前にエラーにする() {
            let (_root, studio) = studio();
            assert_eq!(
                prepare_export(&studio, "missing").unwrap_err(),
                "対象のプロジェクトが見つかりません。"
            );
        }
    }
}

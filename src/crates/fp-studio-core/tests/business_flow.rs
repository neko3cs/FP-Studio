//! 業務要件の流れ（作成 → 計測 → 調整 → 複製 → 出力）を、再起動を挟んで通しで確かめる。

use fp_studio_core::domain::fp::{
    AnalyzeOptions, CreateFunctionEntryInput, CreateProjectInput, DuplicateProjectInput,
    FunctionType, UpdateProjectProductivityInput, UpdateSettingsInput,
};
use fp_studio_core::export::build_project_workbook;
use fp_studio_core::services::Studio;

#[test]
fn 登録した見積りは再起動後も残り調整と複製と出力ができる() {
    let root = tempfile::tempdir().unwrap();
    let studio = Studio::open(root.path()).unwrap();
    let project = studio
        .write(|service| {
            service.create_project(&CreateProjectInput {
                name: "販売管理".into(),
                description: "受注から請求まで".into(),
            })
        })
        .unwrap();
    let id = project.summary.id;
    for (name, function_type, det, reference_count) in [
        ("受注登録", FunctionType::EI, 12.0, 2.0),
        ("顧客マスタ", FunctionType::ILF, 30.0, 3.0),
    ] {
        studio
            .write(|service| {
                service.create_function_entry(&CreateFunctionEntryInput {
                    project_id: id.clone(),
                    name: name.into(),
                    function_type,
                    det,
                    reference_count,
                    note: "根拠".into(),
                })
            })
            .unwrap();
    }
    drop(studio);

    let studio = Studio::open(root.path()).unwrap();
    studio
        .write(|service| {
            service.update_settings(&UpdateSettingsInput {
                default_productivity: Some(2.0),
            })
        })
        .unwrap();
    let adjusted = studio
        .write(|service| {
            service.update_project_productivity(&UpdateProjectProductivityInput {
                project_id: id.clone(),
                productivity: 1.5,
            })
        })
        .unwrap();
    assert_eq!(adjusted.summary.totals.total_function_points, 14.0);
    assert_eq!(adjusted.summary.totals.estimated_effort_days, 21.0);

    let copy = studio
        .write(|service| {
            service.duplicate_project(&DuplicateProjectInput {
                project_id: id.clone(),
            })
        })
        .unwrap();
    assert_eq!(copy.summary.totals.total_function_points, 14.0);
    assert_eq!(copy.summary.productivity, 1.5);

    let workbook = studio
        .read(|service| {
            build_project_workbook(&copy, AnalyzeOptions::from(&service.get_settings()?))
        })
        .unwrap();
    assert!(workbook.starts_with(b"PK"));
}

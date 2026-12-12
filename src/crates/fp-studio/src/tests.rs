//! GPUI アプリ画面と状態遷移の結合テスト。

use std::path::PathBuf;
use std::rc::Rc;

use fluentui_tokens::ThemeMode;
use fp_studio_core::domain::fp::{ComplexityLevel, CreateProjectInput, FunctionType};
use fp_studio_core::services::Studio;
use futures::FutureExt;
use gpui::{Entity, TestAppContext, VisualTestContext};
use tempfile::TempDir;

use crate::app::{Dialog, FpStudio, View};
use crate::platform::Services;

fn test_services(export_path: Option<PathBuf>) -> Services {
    Services {
        save_dialog: Rc::new(move |_| {
            let path = export_path.clone();
            async move { path }.boxed_local()
        }),
    }
}

fn open_app(
    cx: &mut TestAppContext,
    services: Services,
) -> (TempDir, Entity<FpStudio>, &mut VisualTestContext) {
    let dir = TempDir::new().expect("一時ディレクトリを作成できる");
    let studio = Studio::open(dir.path()).expect("テスト用 DB を開ける");
    cx.update(|cx| gpui_fluentui::init(cx, ThemeMode::Light));
    let (app, visual) =
        cx.add_window_view(|window, cx| FpStudio::new(studio, services, window, cx));
    (dir, app, visual)
}

#[gpui::test]
fn プロジェクトを作成し名前変更と複製と削除ができる(
    cx: &mut TestAppContext,
) {
    let (_dir, app, visual) = open_app(cx, test_services(None));

    app.update(visual, |app, cx| {
        assert!(app.projects.is_empty());
        assert!(app.selected.is_none());

        app.inputs
            .project_name
            .update(cx, |input, cx| input.set_value("販売管理システム", cx));
        app.inputs
            .project_description
            .update(cx, |input, cx| input.set_value("刷新案件", cx));
        assert!(app.can_create_project(cx));
        app.create_project(cx);

        assert_eq!(app.projects.len(), 1);
        let selected = app
            .selected
            .as_ref()
            .expect("作成したプロジェクトが選択される");
        assert_eq!(selected.summary.name, "販売管理システム");
        assert_eq!(selected.summary.description, "刷新案件");
        let first_id = selected.summary.id.clone();

        app.open_rename_dialog(&first_id, cx);
        assert!(matches!(app.dialog, Some(Dialog::RenameProject { .. })));
        app.inputs
            .rename
            .update(cx, |input, cx| input.set_value("販売管理システム v2", cx));
        app.rename_project(cx);
        assert_eq!(
            app.selected.as_ref().map(|p| p.summary.name.as_str()),
            Some("販売管理システム v2")
        );

        app.duplicate_project(&first_id, cx);
        assert_eq!(app.projects.len(), 2);
        let duplicated_id = app.selected_id().expect("複製先が選択される").to_string();
        assert_ne!(duplicated_id, first_id);

        app.delete_project(&duplicated_id, cx);
        assert_eq!(app.projects.len(), 1);
        assert_eq!(app.selected_id(), Some(first_id.as_str()));
    });
}

#[gpui::test]
fn 機能を追加と編集と削除できリアルタイムプレビューと集計が連動する(
    cx: &mut TestAppContext,
) {
    let (_dir, app, visual) = open_app(cx, test_services(None));

    app.update(visual, |app, cx| {
        app.inputs
            .project_name
            .update(cx, |input, cx| input.set_value("顧客管理", cx));
        app.create_project(cx);

        // 既定値 (EI, DET=4, FTR=1) のリアルタイムプレビューを確認
        let preview = app.preview(cx).expect("既定値でプレビューできる");
        assert_eq!(preview.difficulty, ComplexityLevel::Low);
        assert_eq!(preview.function_points, 3.0);

        // 機能を追加 (ILF, DET=20, RET=2 → Average = 10 FP)
        app.inputs
            .entry_name
            .update(cx, |input, cx| input.set_value("顧客マスタ", cx));
        app.inputs.function_type.update(cx, |select, cx| {
            select.set_selected(Some(FunctionType::ILF.as_str()), cx);
        });
        app.inputs
            .det
            .update(cx, |input, cx| input.set_value("20", cx));
        app.inputs
            .reference_count
            .update(cx, |input, cx| input.set_value("2", cx));
        app.inputs
            .note
            .update(cx, |input, cx| input.set_value("主要マスタ", cx));
        assert!(app.can_submit_entry(cx));
        app.submit_entry(cx);

        let detail = app.selected.as_ref().expect("プロジェクトが選択されている");
        assert_eq!(detail.entries.len(), 1);
        assert_eq!(detail.summary.totals.total_function_points, 10.0);
        let entry = detail.entries[0].clone();
        assert_eq!(entry.difficulty, ComplexityLevel::Average);
        assert_eq!(entry.function_points, 10.0);

        // 機能を編集 (DET=51 → High = 15 FP)
        app.start_editing_entry(&entry, cx);
        assert_eq!(app.editing_entry_id.as_deref(), Some(entry.id.as_str()));
        app.inputs
            .det
            .update(cx, |input, cx| input.set_value("51", cx));
        app.submit_entry(cx);

        let updated = app.selected.as_ref().expect("プロジェクトが選択されている");
        assert_eq!(updated.summary.totals.total_function_points, 15.0);
        assert_eq!(updated.entries[0].difficulty, ComplexityLevel::High);

        // 機能を削除
        app.delete_entry(&entry.id, cx);
        let after_delete = app.selected.as_ref().expect("プロジェクトが選択されている");
        assert!(after_delete.entries.is_empty());
        assert_eq!(after_delete.summary.totals.total_function_points, 0.0);
    });
}

#[gpui::test]
fn 生産性とデフォルト生産性を更新できる(cx: &mut TestAppContext) {
    let (_dir, app, visual) = open_app(cx, test_services(None));

    app.update(visual, |app, cx| {
        app.inputs
            .project_name
            .update(cx, |input, cx| input.set_value("生産性テスト", cx));
        app.create_project(cx);

        app.inputs
            .productivity
            .update(cx, |input, cx| input.set_value("2.5", cx));
        assert!(app.can_submit_productivity(cx));
        app.update_productivity(cx);
        assert_eq!(
            app.selected.as_ref().map(|p| p.summary.productivity),
            Some(2.5)
        );

        app.show_view(View::Settings, cx);
        assert_eq!(app.view, View::Settings);
        app.inputs
            .default_productivity
            .update(cx, |input, cx| input.set_value("1.75", cx));
        assert!(app.can_submit_default_productivity(cx));
        app.update_default_productivity(cx);
        assert_eq!(app.settings.default_productivity, 1.75);
    });
}

#[gpui::test]
fn 外部からの_db_変更を検知して画面を再読込する(cx: &mut TestAppContext) {
    let (dir, app, visual) = open_app(cx, test_services(None));

    // 別接続（CLI 相当）からプロジェクトを追加
    let external = Studio::open(dir.path()).expect("別接続で DB を開ける");
    external
        .write(|service| {
            service.create_project(&CreateProjectInput {
                name: "CLI追加案件".into(),
                description: "外部更新".into(),
            })
        })
        .expect("外部からプロジェクトを作成できる");

    app.update(visual, |app, cx| {
        app.external_data_changed(cx);
        assert_eq!(app.projects.len(), 1);
        assert_eq!(app.projects[0].name, "CLI追加案件");
    });
}

#[gpui::test]
fn excel_エクスポートは選択パスへ出力しキャンセル時はエラーにしない(
    cx: &mut TestAppContext,
) {
    let out_dir = TempDir::new().expect("出力先の一時ディレクトリを作成できる");
    let out_path = out_dir.path().join("export.xlsx");

    let (_dir, app, visual) = open_app(cx, test_services(Some(out_path.clone())));
    let project_id = app.update(visual, |app, cx| {
        app.inputs
            .project_name
            .update(cx, |input, cx| input.set_value("出力案件", cx));
        app.create_project(cx);
        let id = app.selected_id().expect("選択済み").to_string();
        app.export_project(&id, cx);
        id
    });
    visual.run_until_parked();

    assert!(out_path.exists());
    app.read_with(visual, |app, _| {
        assert!(app.error_message().is_none());
    });

    // キャンセル時はファイルを作成せずエラーにもならない
    let (_dir2, app2, visual2) = open_app(cx, test_services(None));
    app2.update(visual2, |app, cx| {
        app.inputs
            .project_name
            .update(cx, |input, cx| input.set_value("キャンセル案件", cx));
        app.create_project(cx);
        let id = app.selected_id().expect("選択済み").to_string();
        assert!(!project_id.is_empty());
        app.export_project(&id, cx);
    });
    visual2.run_until_parked();
    app2.read_with(visual2, |app, _| {
        assert!(app.error_message().is_none());
    });
}

#[gpui::test]
fn プロジェクト画面と設定画面をライトとダークの両方で描画できる(
    cx: &mut TestAppContext,
) {
    let (_dir, app, visual) = open_app(cx, test_services(None));

    app.update(visual, |app, cx| {
        app.inputs
            .project_name
            .update(cx, |input, cx| input.set_value("描画テスト", cx));
        app.create_project(cx);
    });
    visual
        .refresh()
        .expect("ライトのプロジェクト画面を描画できる");

    app.update(visual, |app, cx| {
        app.show_view(View::Settings, cx);
        gpui_fluentui::set_mode(cx, ThemeMode::Dark);
    });
    visual.refresh().expect("ダークの設定画面を描画できる");
}

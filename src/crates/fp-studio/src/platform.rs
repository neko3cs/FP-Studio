//! OS との境界。テストでは差し替える。

use std::path::PathBuf;
use std::rc::Rc;

use fluentui_tokens::ThemeMode;
use futures::FutureExt;
use futures::future::LocalBoxFuture;
use gpui::WindowAppearance;

/// 既定のファイル名を受け取り、保存先を返す。キャンセルなら `None`。
pub type SaveDialog = Rc<dyn Fn(String) -> LocalBoxFuture<'static, Option<PathBuf>>>;

#[derive(Clone)]
pub struct Services {
    pub save_dialog: SaveDialog,
}

impl Services {
    pub fn native() -> Self {
        Self {
            // 同期版はイベントループを入れ子にして GPUI を再入させるため、非同期版を使う。
            save_dialog: Rc::new(|file_name| {
                async move {
                    rfd::AsyncFileDialog::new()
                        .set_title("Excelへエクスポート")
                        .set_file_name(file_name)
                        .add_filter("Excel Workbook", &["xlsx"])
                        .save_file()
                        .await
                        .map(|file| file.path().to_path_buf())
                }
                .boxed_local()
            }),
        }
    }
}

pub fn theme_mode(appearance: WindowAppearance) -> ThemeMode {
    match appearance {
        WindowAppearance::Dark | WindowAppearance::VibrantDark => ThemeMode::Dark,
        WindowAppearance::Light | WindowAppearance::VibrantLight => ThemeMode::Light,
    }
}

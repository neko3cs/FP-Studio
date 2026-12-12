//! FP Studio のデスクトップアプリ。

// リリースビルドの Windows でコンソールを開かない。
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod app;
mod forms;
mod platform;
#[cfg(test)]
mod tests;
mod update;
mod views;

use fp_studio_core::app_paths::studio_app_data_path;
use fp_studio_core::services::Studio;
use gpui::{
    App, AppContext, Bounds, KeyBinding, TitlebarOptions, WindowBounds, WindowOptions, actions, px,
    size,
};

use crate::app::FpStudio;
use crate::platform::{Services, theme_mode};
use crate::views::startup_error::StartupError;

actions!(fp_studio, [Quit]);

fn window_options(cx: &App) -> WindowOptions {
    WindowOptions {
        window_bounds: Some(WindowBounds::Windowed(Bounds::centered(
            None,
            size(px(1440.), px(900.)),
            cx,
        ))),
        window_min_size: Some(size(px(1200.), px(760.))),
        titlebar: Some(TitlebarOptions {
            title: Some("FP Studio".into()),
            ..Default::default()
        }),
        ..Default::default()
    }
}

fn main() {
    gpui_platform::application().run(|cx: &mut App| {
        gpui_fluentui::init(cx, theme_mode(cx.window_appearance()));
        cx.bind_keys([KeyBinding::new(
            if cfg!(target_os = "macos") {
                "cmd-q"
            } else {
                "ctrl-q"
            },
            Quit,
            None,
        )]);
        cx.on_action(|_: &Quit, cx| cx.quit());
        cx.on_window_closed(|cx, _| {
            if cx.windows().is_empty() {
                cx.quit();
            }
        })
        .detach();

        let studio = studio_app_data_path().and_then(|path| Studio::open(&path));
        let options = window_options(cx);
        cx.spawn(async move |cx| {
            let opened = match studio {
                Ok(studio) => cx
                    .open_window(options, |window, cx| {
                        cx.new(|cx| {
                            let mut app = FpStudio::new(studio, Services::native(), window, cx);
                            app.follow_system_appearance(window, cx);
                            app.watch_external_changes(cx);
                            // 開発起動では更新を確認しない。
                            if !cfg!(debug_assertions) {
                                app.start_update_check(cx);
                            }
                            app
                        })
                    })
                    .await
                    .map(|_| ()),
                Err(error) => {
                    let message = error.to_string();
                    cx.open_window(options, move |_, cx| cx.new(|_| StartupError::new(message)))
                        .await
                        .map(|_| ())
                }
            };
            if let Err(error) = opened {
                eprintln!("ウィンドウを開けませんでした: {error}");
                cx.update(|cx| cx.quit());
            }
        })
        .detach();
        cx.activate(true);
    });
}

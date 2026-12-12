use gpui::{
    AnyElement, App, Context, Render, TestAppContext, VisualTestContext, Window, div, prelude::*,
};

use crate::ThemeMode;

pub fn init_theme(cx: &mut TestAppContext) {
    cx.update(|cx| crate::init(cx, ThemeMode::Light));
}

type Build = Box<dyn Fn(&mut Window, &mut App) -> AnyElement>;

struct Host {
    build: Build,
}

impl Render for Host {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        div()
            .size_full()
            .flex()
            .flex_col()
            .items_start()
            .child((self.build)(window, cx))
    }
}

/// 要素をテスト用ウィンドウに描画する。
pub fn render(
    cx: &mut TestAppContext,
    build: impl Fn(&mut Window, &mut App) -> AnyElement + 'static,
) -> &mut VisualTestContext {
    let (_, cx) = cx.add_window_view(|_, _| Host {
        build: Box::new(build),
    });
    cx.run_until_parked();
    cx
}

//! DB を開けなかったときの画面。

use gpui::{Context, IntoElement, Render, Window, div, prelude::*};
use gpui_fluentui::theme::{color, pixels};
use gpui_fluentui::{FluentTheme, MessageBar, MessageBarIntent};

pub struct StartupError {
    message: String,
}

impl StartupError {
    pub fn new(message: String) -> Self {
        Self { message }
    }
}

impl Render for StartupError {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let t = FluentTheme::global(cx).tokens;
        div()
            .size_full()
            .p(pixels(t.spacing_horizontal_xxl))
            .bg(color(t.color_neutral_background_2))
            .child(MessageBar::new(
                "startup-error",
                MessageBarIntent::Error,
                self.message.clone(),
            ))
    }
}

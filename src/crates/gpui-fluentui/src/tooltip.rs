//! ツールチップ。

use gpui::{AnyView, App, Context, IntoElement, Render, SharedString, Window, div, prelude::*, px};

use crate::theme::{FluentTheme, box_shadow, color, pixels};

/// `.tooltip(Tooltip::text("説明"))` の形で、id を持つ要素に付ける。
pub struct Tooltip {
    text: SharedString,
}

impl Tooltip {
    pub fn text(
        text: impl Into<SharedString>,
    ) -> impl Fn(&mut Window, &mut App) -> AnyView + 'static {
        let text = text.into();
        move |_, cx| cx.new(|_| Tooltip { text: text.clone() }).into()
    }
}

impl Render for Tooltip {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = FluentTheme::global(cx);
        let t = theme.tokens;
        div()
            .max_w(px(240.))
            .px(pixels(t.spacing_horizontal_m_nudge))
            .py(pixels(t.spacing_vertical_s_nudge))
            .rounded(pixels(t.border_radius_medium))
            .bg(color(t.color_neutral_background_1))
            .shadow(box_shadow(t.shadow_8))
            .font_family(theme.font_family.clone())
            .text_size(pixels(t.font_size_base_200))
            .line_height(pixels(t.line_height_base_200))
            .text_color(color(t.color_neutral_foreground_1))
            .child(self.text.clone())
    }
}

//! Fluent のサーフェスを持つコンテナ。

use gpui::{
    AnyElement, App, IntoElement, Refineable, RenderOnce, StyleRefinement, Window, div, prelude::*,
};

use crate::theme::{FluentTheme, box_shadow, color, pixels};

/// 子要素を縦に並べるカード。`Styled` のメソッドで既定の見た目を上書きできる。
#[derive(IntoElement, Default)]
pub struct Card {
    style: StyleRefinement,
    children: Vec<AnyElement>,
}

impl Card {
    pub fn new() -> Self {
        Self::default()
    }
}

impl Styled for Card {
    fn style(&mut self) -> &mut StyleRefinement {
        &mut self.style
    }
}

impl ParentElement for Card {
    fn extend(&mut self, elements: impl IntoIterator<Item = AnyElement>) {
        self.children.extend(elements);
    }
}

impl RenderOnce for Card {
    fn render(self, _: &mut Window, cx: &mut App) -> impl IntoElement {
        let t = FluentTheme::global(cx).tokens;
        let mut card = div()
            .flex()
            .flex_col()
            .gap(pixels(t.spacing_vertical_m))
            .p(pixels(t.spacing_horizontal_m))
            .rounded(pixels(t.border_radius_large))
            .border_1()
            .border_color(color(t.color_neutral_stroke_2))
            .bg(color(t.color_neutral_background_1))
            .shadow(box_shadow(t.shadow_4));
        card.style().refine(&self.style);
        card.children(self.children)
    }
}

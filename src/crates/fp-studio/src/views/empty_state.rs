//! プロジェクトが無いときの案内。

use gpui::{Context, IntoElement, div, prelude::*, px};
use gpui_fluentui::theme::{color, pixels};
use gpui_fluentui::{Text, TextVariant};

use super::tokens;
use crate::app::FpStudio;

impl FpStudio {
    pub(super) fn render_empty_state(&self, cx: &mut Context<Self>) -> impl IntoElement {
        let t = tokens(cx);
        div()
            .debug_selector(|| "empty-project-state".into())
            .size_full()
            .flex()
            .flex_col()
            .items_center()
            .justify_center()
            .gap(pixels(t.spacing_vertical_m))
            .p(pixels(t.spacing_horizontal_xxl))
            .child(
                Text::new("最初のプロジェクトを作成してください").variant(TextVariant::Title3),
            )
            .child(
                div()
                    .max_w(px(400.))
                    .text_center()
                    .text_color(color(t.color_neutral_foreground_3))
                    .child(
                        "左側の「新規作成」からプロジェクトを作成すると、IFPUG 標準の UFP 計測・概算工数算出・Excel 出力を始められます。",
                    ),
            )
    }
}

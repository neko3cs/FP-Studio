//! プロジェクト名と集計の3指標。

use fp_studio_core::domain::fp::ProjectDetail;
use gpui::{Context, IntoElement, div, prelude::*, px};
use gpui_fluentui::theme::{color, pixels};
use gpui_fluentui::{Text, TextVariant};

use super::{surface, tokens};
use crate::app::FpStudio;

impl FpStudio {
    pub(super) fn render_summary(
        &self,
        project: &ProjectDetail,
        cx: &mut Context<Self>,
    ) -> impl IntoElement {
        let t = tokens(cx);
        let summary = &project.summary;
        let description = if summary.description.is_empty() {
            "説明なし".to_string()
        } else {
            summary.description.replace('\n', " ")
        };
        let metric = |label: &'static str, value: String, accent: bool| {
            surface(t)
                .flex_none()
                .min_w(px(120.))
                .items_end()
                .px(pixels(t.spacing_horizontal_m))
                .py(pixels(t.spacing_vertical_s))
                .child(
                    Text::new(label)
                        .variant(TextVariant::Caption1)
                        .color(color(t.color_neutral_foreground_3)),
                )
                .child(
                    Text::new(value)
                        .variant(TextVariant::Subtitle2)
                        .color(color(if accent {
                            t.color_brand_foreground_1
                        } else {
                            t.color_neutral_foreground_1
                        })),
                )
        };

        div()
            .flex_none()
            .flex()
            .items_center()
            .gap(pixels(t.spacing_horizontal_m))
            .child(
                div()
                    .flex_1()
                    .min_w_0()
                    .child(
                        Text::new(summary.name.clone())
                            .variant(TextVariant::Title3)
                            .truncate(),
                    )
                    .child(
                        Text::new(description)
                            .variant(TextVariant::Caption1)
                            .color(color(t.color_neutral_foreground_3))
                            .truncate(),
                    ),
            )
            .child(metric(
                "合計 UFP",
                summary.totals.total_function_points.to_string(),
                true,
            ))
            .child(metric(
                "概算工数",
                format!("{} 人日", summary.totals.estimated_effort_days),
                false,
            ))
            .child(metric(
                "機能数",
                summary.totals.function_count.to_string(),
                false,
            ))
    }
}

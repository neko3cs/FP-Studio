//! プロジェクト生産性の編集と Excel 出力。

use fp_studio_core::domain::fp::ProjectDetail;
use gpui::{Context, IntoElement, div, prelude::*, px};
use gpui_fluentui::theme::{color, pixels};
use gpui_fluentui::{
    Badge, BadgeAppearance, BadgeColor, Button, ButtonAppearance, Field, Text, TextInput,
    TextVariant,
};

use super::{surface, tokens};
use crate::app::FpStudio;

impl FpStudio {
    pub(super) fn render_productivity(
        &self,
        project: &ProjectDetail,
        cx: &mut Context<Self>,
    ) -> impl IntoElement {
        let t = tokens(cx);
        let open = self.productivity_open;
        let project_id = project.summary.id.clone();

        surface(t)
            .flex_none()
            .child(
                div()
                    .flex()
                    .items_center()
                    .justify_between()
                    .px(pixels(t.spacing_horizontal_l))
                    .py(pixels(t.spacing_vertical_s))
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .gap(pixels(t.spacing_horizontal_m))
                            .child(
                                Text::new("プロジェクト生産性").variant(TextVariant::Body1Strong),
                            )
                            .child(
                                Badge::new(format!(
                                    "{} 人日 / FP",
                                    self.inputs.productivity.read(cx).value()
                                ))
                                .appearance(BadgeAppearance::Tint)
                                .color(BadgeColor::Subtle),
                            ),
                    )
                    .child(
                        div()
                            .flex()
                            .gap(pixels(t.spacing_horizontal_s))
                            .child(
                                Button::new("export-excel-button", "Excelへエクスポート")
                                    .disabled(self.is_busy)
                                    .on_click(cx.listener(move |this, _, _, cx| {
                                        this.export_project(&project_id, cx);
                                    })),
                            )
                            .child(
                                Button::new(
                                    "project-productivity-accordion-button",
                                    if open { "閉じる ▴" } else { "編集 ▾" },
                                )
                                .appearance(ButtonAppearance::Subtle)
                                .on_click(cx.listener(
                                    |this, _, _, cx| {
                                        this.productivity_open = !this.productivity_open;
                                        cx.notify();
                                    },
                                )),
                            ),
                    ),
            )
            .when(open, |this| {
                this.child(
                    div()
                        .flex()
                        .items_end()
                        .gap(pixels(t.spacing_horizontal_m))
                        .px(pixels(t.spacing_horizontal_l))
                        .py(pixels(t.spacing_vertical_m))
                        .border_t_1()
                        .border_color(color(t.color_neutral_stroke_2))
                        .child(
                            div().w(px(260.)).child(
                                Field::new("このプロジェクトの生産性 (人日 / FP)")
                                    .child(TextInput::new(&self.inputs.productivity)),
                            ),
                        )
                        .child(
                            Button::new("project-productivity-save-button", "値を更新")
                                .appearance(ButtonAppearance::Primary)
                                .disabled(!self.can_submit_productivity(cx))
                                .on_click(
                                    cx.listener(|this, _, _, cx| this.update_productivity(cx)),
                                ),
                        ),
                )
            })
    }
}

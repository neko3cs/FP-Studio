//! 設定ビュー。難易度ルールと重みは参照のみ（ADR-007）。

use fp_studio_core::domain::fp::{COMPLEXITY_LEVELS, FUNCTION_TYPES, reference_label};
use gpui::{Context, IntoElement, div, prelude::*, px};
use gpui_fluentui::theme::{color, pixels};
use gpui_fluentui::{
    Badge, BadgeAppearance, BadgeColor, Button, ButtonAppearance, Field, Table, TableCell,
    TableHeader, TableHeaderCell, TableRow, Text, TextInput, TextVariant,
};

use super::{surface, tokens};
use crate::app::FpStudio;

impl FpStudio {
    pub(super) fn render_settings(&self, cx: &mut Context<Self>) -> impl IntoElement {
        let t = tokens(cx);
        let caption = |text: &'static str| {
            Text::new(text)
                .variant(TextVariant::Caption1)
                .color(color(t.color_neutral_foreground_3))
        };
        let section = || {
            surface(t)
                .flex_none()
                .gap(pixels(t.spacing_vertical_m))
                .p(pixels(t.spacing_horizontal_l))
        };
        let read_only_header = |title: &'static str, description: &'static str| {
            div()
                .flex()
                .items_center()
                .justify_between()
                .child(
                    div()
                        .child(Text::new(title).variant(TextVariant::Subtitle2))
                        .child(caption(description)),
                )
                .child(
                    Badge::new("読み取り専用")
                        .appearance(BadgeAppearance::Tint)
                        .color(BadgeColor::Subtle),
                )
        };

        let rule_rows = self
            .settings
            .difficulty_rules
            .iter()
            .enumerate()
            .map(|(index, rule)| {
                let label = format!(
                    "{}（{}）",
                    rule.function_type.as_str(),
                    reference_label(rule.function_type)
                );
                [
                    rule.det[0],
                    rule.det[1],
                    rule.reference[0],
                    rule.reference[1],
                ]
                .into_iter()
                .fold(
                    TableRow::new(("difficulty-rule", index)).child(TableCell::new().child(label)),
                    |row, value| row.child(TableCell::new().child(value.to_string())),
                )
            });
        let rule_header = [
            "機能種別",
            "DET 最小",
            "DET 最大",
            "参照数 最小",
            "参照数 最大",
        ]
        .into_iter()
        .fold(TableHeader::new(), |header, label| {
            header.child(TableHeaderCell::new(label))
        });

        let weight_rows = FUNCTION_TYPES
            .into_iter()
            .enumerate()
            .map(|(index, function_type)| {
                COMPLEXITY_LEVELS.into_iter().fold(
                    TableRow::new(("weight", index))
                        .child(TableCell::new().child(function_type.as_str())),
                    |row, level| {
                        let weight = self.settings.weight_table.get(function_type, level);
                        row.child(TableCell::new().child(weight.to_string()))
                    },
                )
            });
        let weight_header = COMPLEXITY_LEVELS.into_iter().fold(
            TableHeader::new().child(TableHeaderCell::new("機能種別")),
            |header, level| header.child(TableHeaderCell::new(level.as_str())),
        );

        div()
            .id("settings-scroller")
            .flex_1()
            .min_h_0()
            .overflow_y_scroll()
            .flex()
            .flex_col()
            .items_center()
            .px(pixels(t.spacing_horizontal_xxl))
            .py(pixels(t.spacing_vertical_xl))
            .child(
                div()
                    .flex_none()
                    .w_full()
                    .max_w(px(880.))
                    .flex()
                    .flex_col()
                    .gap(pixels(t.spacing_vertical_l))
                    .child(
                        div()
                            .child(Text::new("設定").variant(TextVariant::Title2))
                            .child(
                                Text::new(
                                    "デフォルト生産性の設定と、IFPUG の難易度ルールと重みの参照値です。",
                                )
                                .color(color(t.color_neutral_foreground_3)),
                            ),
                    )
                    .child(
                        section()
                            .child(
                                div()
                                    .child(
                                        Text::new("デフォルト生産性")
                                            .variant(TextVariant::Subtitle2),
                                    )
                                    .child(caption(
                                        "以後に新規作成するプロジェクトの生産性になります。既存のプロジェクトは変わりません。",
                                    )),
                            )
                            .child(
                                div()
                                    .flex()
                                    .items_end()
                                    .gap(pixels(t.spacing_horizontal_m))
                                    .child(div().w(px(240.)).child(
                                        Field::new("デフォルト生産性 (人日 / FP)").child(
                                            TextInput::new(&self.inputs.default_productivity),
                                        ),
                                    ))
                                    .child(
                                        Button::new("default-productivity-save-button", "値を更新")
                                            .appearance(ButtonAppearance::Primary)
                                            .disabled(!self.can_submit_default_productivity(cx))
                                            .on_click(cx.listener(|this, _, _, cx| {
                                                this.update_default_productivity(cx);
                                            })),
                                    ),
                            ),
                    )
                    .child(
                        section()
                            .child(read_only_header("難易度ルール", "IFPUG 標準ルール"))
                            .child(Table::new().child(rule_header).children(rule_rows)),
                    )
                    .child(
                        section()
                            .child(read_only_header("重み", "IFPUG デフォルト重み"))
                            .child(Table::new().child(weight_header).children(weight_rows)),
                    ),
            )
    }
}

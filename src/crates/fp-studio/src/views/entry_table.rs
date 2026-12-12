//! 登録済み機能の一覧。

use std::slice;

use fp_studio_core::domain::fp::{FunctionEntry, ProjectDetail, build_project_totals};
use gpui::{AnyElement, Context, IntoElement, SharedString, div, prelude::*, px};
use gpui_fluentui::theme::{color, pixels};
use gpui_fluentui::{
    Badge, BadgeAppearance, BadgeColor, Button, ButtonAppearance, ButtonSize, Dialog, Table,
    TableCell, TableHeader, TableHeaderCell, TableRow, Text, TextVariant, Tooltip,
};

use super::{difficulty_color, surface, tokens};
use crate::app::{Dialog as OpenDialog, FpStudio};

const TYPE_WIDTH: f32 = 72.;
const NUMBER_WIDTH: f32 = 64.;
const REFERENCE_WIDTH: f32 = 96.;
const DIFFICULTY_WIDTH: f32 = 96.;
const EFFORT_WIDTH: f32 = 80.;
const NOTE_WIDTH: f32 = 72.;
const ACTION_WIDTH: f32 = 130.;

impl FpStudio {
    pub(super) fn render_entry_table(
        &self,
        project: &ProjectDetail,
        cx: &mut Context<Self>,
    ) -> AnyElement {
        let t = tokens(cx);
        if project.entries.is_empty() {
            return surface(t)
                .debug_selector(|| "function-entry-empty".into())
                .flex_1()
                .min_h(px(80.))
                .items_center()
                .justify_center()
                .text_color(color(t.color_neutral_foreground_3))
                .child("まだ機能が登録されていません。上のフォームから最初の FP エントリを追加してください。")
                .into_any_element();
        }

        let header = [
            ("Type", TYPE_WIDTH),
            ("DET", NUMBER_WIDTH),
            ("FTR / RET", REFERENCE_WIDTH),
            ("難易度", DIFFICULTY_WIDTH),
            ("FP", NUMBER_WIDTH),
            ("工数", EFFORT_WIDTH),
            ("備考", NOTE_WIDTH),
            ("操作", ACTION_WIDTH),
        ]
        .into_iter()
        .fold(
            TableHeader::new().child(TableHeaderCell::new("機能名")),
            |header, (label, width)| header.child(TableHeaderCell::new(label).width(px(width))),
        );
        let rows: Vec<_> = project
            .entries
            .iter()
            .map(|entry| self.render_entry_row(entry, project.summary.productivity, cx))
            .collect();

        surface(t)
            .flex_1()
            .min_h(px(140.))
            .overflow_hidden()
            .child(
                div()
                    .flex()
                    .items_center()
                    .gap(pixels(t.spacing_horizontal_s))
                    .px(pixels(t.spacing_horizontal_l))
                    .py(pixels(t.spacing_vertical_s))
                    .child(Text::new("登録済み機能").variant(TextVariant::Body1Strong))
                    .child(
                        Badge::new(format!("{} 件", project.entries.len()))
                            .appearance(BadgeAppearance::Tint)
                            .color(BadgeColor::Subtle),
                    ),
            )
            .child(Table::new().child(header))
            .child(
                div()
                    .id("function-entry-table-body")
                    .flex_1()
                    .min_h_0()
                    .overflow_y_scroll()
                    .child(Table::new().children(rows)),
            )
            .into_any_element()
    }

    fn render_entry_row(
        &self,
        entry: &FunctionEntry,
        productivity: f64,
        cx: &mut Context<Self>,
    ) -> TableRow {
        let t = tokens(cx);
        let effort =
            build_project_totals(slice::from_ref(entry), productivity).estimated_effort_days;
        let cell = |width: f32| TableCell::new().width(px(width));
        let note = if entry.note.is_empty() {
            div()
                .text_color(color(t.color_neutral_foreground_4))
                .child("—")
                .into_any_element()
        } else {
            let (name, text) = (entry.name.clone(), entry.note.clone());
            div()
                .id(SharedString::from(format!("note-tooltip-{}", entry.id)))
                .tooltip(Tooltip::text(entry.note.clone()))
                .child(
                    Button::new(
                        SharedString::from(format!("function-entry-note-detail-{}", entry.id)),
                        "詳細",
                    )
                    .appearance(ButtonAppearance::Subtle)
                    .size(ButtonSize::Small)
                    .on_click(cx.listener(move |this, _, _, cx| {
                        let dialog = OpenDialog::Note {
                            name: name.clone(),
                            note: text.clone(),
                        };
                        this.open_dialog(dialog, cx);
                    })),
                )
                .into_any_element()
        };
        let edited = entry.clone();
        let deleted_id = entry.id.clone();

        TableRow::new(SharedString::from(format!("function-entry-{}", entry.id)))
            .child(
                TableCell::new().child(
                    Text::new(entry.name.clone())
                        .variant(TextVariant::Body1Strong)
                        .truncate(),
                ),
            )
            .child(
                cell(TYPE_WIDTH).child(
                    Badge::new(entry.function_type.as_str())
                        .appearance(BadgeAppearance::Outline)
                        .color(BadgeColor::Informative),
                ),
            )
            .child(cell(NUMBER_WIDTH).child(entry.det.to_string()))
            .child(cell(REFERENCE_WIDTH).child(entry.reference_count.to_string()))
            .child(
                cell(DIFFICULTY_WIDTH).child(
                    Badge::new(entry.difficulty.as_str())
                        .appearance(BadgeAppearance::Tint)
                        .color(difficulty_color(entry.difficulty)),
                ),
            )
            .child(
                cell(NUMBER_WIDTH).child(
                    Text::new(entry.function_points.to_string())
                        .variant(TextVariant::Body1Strong)
                        .color(color(t.color_brand_foreground_1)),
                ),
            )
            .child(cell(EFFORT_WIDTH).child(format!("{effort} 人日")))
            .child(cell(NOTE_WIDTH).child(note))
            .child(
                cell(ACTION_WIDTH)
                    .child(
                        Button::new(
                            SharedString::from(format!("edit-entry-{}", entry.id)),
                            "編集",
                        )
                        .appearance(ButtonAppearance::Subtle)
                        .size(ButtonSize::Small)
                        .disabled(self.is_busy)
                        .on_click(cx.listener(move |this, _, _, cx| {
                            this.start_editing_entry(&edited, cx);
                        })),
                    )
                    .child(
                        Button::new(
                            SharedString::from(format!("delete-entry-{}", entry.id)),
                            "削除",
                        )
                        .appearance(ButtonAppearance::Subtle)
                        .size(ButtonSize::Small)
                        .disabled(self.is_busy)
                        .on_click(cx.listener(move |this, _, _, cx| {
                            this.delete_entry(&deleted_id, cx);
                        })),
                    ),
            )
    }

    pub(super) fn note_dialog(&self, name: &str, note: &str, cx: &mut Context<Self>) -> Dialog {
        Dialog::new("function-note-dialog", format!("{name} の備考"))
            .child(note.to_string())
            .action(self.close_button("function-note-dialog-close", "閉じる", cx))
    }
}

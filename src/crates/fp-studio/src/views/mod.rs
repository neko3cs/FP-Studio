//! 画面の組み立て。

mod empty_state;
mod entry_form;
mod entry_table;
mod navigation;
mod productivity_panel;
mod settings_panel;
mod sidebar;
pub mod startup_error;
mod summary_cards;
mod update_card;

use fluentui_tokens::FluentTokens;
use fp_studio_core::domain::fp::ComplexityLevel;
use gpui::{Context, Div, IntoElement, Render, Window, div, prelude::*};
use gpui_fluentui::theme::{box_shadow, color, pixels};
use gpui_fluentui::{BadgeColor, FluentTheme, MessageBar, MessageBarIntent};

use crate::app::{FpStudio, View};

fn tokens(cx: &Context<FpStudio>) -> &'static FluentTokens {
    FluentTheme::global(cx).tokens
}

/// 枠と影を持つ白いセクション。
fn surface(t: &FluentTokens) -> Div {
    div()
        .flex()
        .flex_col()
        .rounded(pixels(t.border_radius_large))
        .border_1()
        .border_color(color(t.color_neutral_stroke_2))
        .bg(color(t.color_neutral_background_1))
        .shadow(box_shadow(t.shadow_2))
}

fn difficulty_color(difficulty: ComplexityLevel) -> BadgeColor {
    match difficulty {
        ComplexityLevel::Low => BadgeColor::Success,
        ComplexityLevel::Average => BadgeColor::Warning,
        ComplexityLevel::High => BadgeColor::Danger,
    }
}

impl FpStudio {
    fn render_projects(&mut self, cx: &mut Context<Self>) -> impl IntoElement {
        let t = tokens(cx);
        let main = match &self.selected {
            Some(project) => div()
                .size_full()
                .flex()
                .flex_col()
                .gap(pixels(t.spacing_vertical_m))
                .px(pixels(t.spacing_horizontal_xl))
                .py(pixels(t.spacing_vertical_l))
                .child(self.render_summary(project, cx))
                .child(self.render_productivity(project, cx))
                .child(self.render_entry_form(project, cx))
                .child(self.render_entry_table(project, cx))
                .into_any_element(),
            None => self.render_empty_state(cx).into_any_element(),
        };
        div()
            .flex_1()
            .min_h_0()
            .flex()
            .child(self.render_sidebar(cx))
            .child(
                div()
                    .flex_1()
                    .min_w_0()
                    .h_full()
                    .overflow_hidden()
                    .child(main),
            )
    }
}

impl Render for FpStudio {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = FluentTheme::global(cx);
        let t = theme.tokens;
        let font_family = theme.font_family.clone();
        let body = match self.view {
            View::Projects => self.render_projects(cx).into_any_element(),
            View::Settings => self.render_settings(cx).into_any_element(),
        };
        let error = self.error_message().map(|message| {
            div()
                .debug_selector(|| "app-error-message".into())
                .px(pixels(t.spacing_horizontal_l))
                .py(pixels(t.spacing_vertical_s))
                .border_b_1()
                .border_color(color(t.color_neutral_stroke_2))
                .child(MessageBar::new(
                    "app-error",
                    MessageBarIntent::Error,
                    message.to_string(),
                ))
        });

        div()
            .size_full()
            .flex()
            .relative()
            .overflow_hidden()
            .font_family(font_family)
            .text_size(pixels(t.font_size_base_300))
            .line_height(pixels(t.line_height_base_300))
            .bg(color(t.color_neutral_background_2))
            .text_color(color(t.color_neutral_foreground_1))
            .child(self.render_navigation(cx))
            .child(
                div()
                    .flex_1()
                    .min_w_0()
                    .h_full()
                    .flex()
                    .flex_col()
                    .children(error)
                    .child(body),
            )
            .children(self.render_update_card(cx))
            .children(self.render_project_menu(cx))
            .children(self.render_dialog(cx))
    }
}

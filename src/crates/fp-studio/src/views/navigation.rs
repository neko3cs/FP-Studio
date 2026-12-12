//! 左端のナビゲーション。

use fluentui_tokens::ThemeMode;
use gpui::{Context, IntoElement, div, prelude::*, px};
use gpui_fluentui::theme::{color, pixels};
use gpui_fluentui::{Button, ButtonAppearance, FluentTheme, Text, TextVariant, Tooltip, set_mode};

use super::tokens;
use crate::app::{FpStudio, View};

const OPEN_WIDTH: f32 = 200.;
const COLLAPSED_WIDTH: f32 = 56.;

impl FpStudio {
    pub(super) fn render_navigation(&self, cx: &mut Context<Self>) -> impl IntoElement {
        let t = tokens(cx);
        let open = self.nav_open;
        let dark = FluentTheme::global(cx).mode == ThemeMode::Dark;
        let item = |view: View, id: &'static str, icon: &'static str, label: &'static str| {
            let active = self.view == view;
            div()
                .id(("nav-item", view as usize))
                .flex()
                .flex_col()
                .when(!open, |this| this.tooltip(Tooltip::text(label)))
                .child(
                    Button::new(
                        id,
                        if open {
                            format!("{icon}  {label}")
                        } else {
                            icon.to_string()
                        },
                    )
                    .appearance(if active {
                        ButtonAppearance::Primary
                    } else {
                        ButtonAppearance::Subtle
                    })
                    .on_click(cx.listener(move |this, _, _, cx| this.show_view(view, cx))),
                )
        };
        let projects = item(View::Projects, "side-menu-projects", "📁", "プロジェクト");
        let settings = item(View::Settings, "side-menu-settings", "⚙", "設定");
        let (theme_icon, theme_label, next_mode) = if dark {
            ("☀", "ライトに切り替え", ThemeMode::Light)
        } else {
            ("🌙", "ダークに切り替え", ThemeMode::Dark)
        };

        div()
            .flex_none()
            .h_full()
            .w(px(if open { OPEN_WIDTH } else { COLLAPSED_WIDTH }))
            .flex()
            .flex_col()
            .gap(pixels(t.spacing_vertical_m))
            .px(pixels(t.spacing_horizontal_s))
            .py(pixels(t.spacing_vertical_m))
            .bg(color(t.color_neutral_background_3))
            .border_r_1()
            .border_color(color(t.color_neutral_stroke_2))
            .child(
                div()
                    .flex()
                    .items_center()
                    .justify_between()
                    .when(open, |this| {
                        this.child(Text::new("FP Studio").variant(TextVariant::Body1Strong))
                    })
                    .child(
                        div()
                            .id("side-menu-toggle-wrapper")
                            .tooltip(Tooltip::text(if open {
                                "メニューを折りたたむ"
                            } else {
                                "メニューを展開する"
                            }))
                            .child(
                                Button::new("side-menu-toggle", "☰")
                                    .appearance(ButtonAppearance::Subtle)
                                    .on_click(cx.listener(|this, _, _, cx| {
                                        this.nav_open = !this.nav_open;
                                        cx.notify();
                                    })),
                            ),
                    ),
            )
            .child(
                div()
                    .flex()
                    .flex_col()
                    .gap(pixels(t.spacing_vertical_xs))
                    .child(projects)
                    .child(settings),
            )
            .child(div().flex_1())
            .child(
                div()
                    .id("theme-toggle-wrapper")
                    .flex()
                    .flex_col()
                    .tooltip(Tooltip::text(theme_label))
                    .child(
                        Button::new(
                            "theme-toggle",
                            if open {
                                format!("{theme_icon}  {theme_label}")
                            } else {
                                theme_icon.to_string()
                            },
                        )
                        .appearance(ButtonAppearance::Subtle)
                        .on_click(move |_, _, cx| set_mode(cx, next_mode)),
                    ),
            )
    }
}

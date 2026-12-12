//! 状態や分類を示すバッジ。

use fluentui_tokens::{FluentTokens, RgbaColor};
use gpui::{App, IntoElement, RenderOnce, SharedString, Window, div, prelude::*, px};

use crate::theme::{FluentTheme, color, font_weight, pixels};

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum BadgeAppearance {
    #[default]
    Filled,
    Tint,
    Outline,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum BadgeColor {
    #[default]
    Brand,
    Subtle,
    Success,
    Warning,
    Danger,
    Informative,
}

#[derive(Debug, Clone, Copy, PartialEq)]
struct BadgeColors {
    background: RgbaColor,
    foreground: RgbaColor,
    border: RgbaColor,
}

fn badge_colors(appearance: BadgeAppearance, tone: BadgeColor, t: &FluentTokens) -> BadgeColors {
    // (塗りの背景, 塗りの文字, 淡い背景, 淡い背景上の文字, 枠線)
    let (solid, on_solid, tint, on_tint, stroke) = match tone {
        BadgeColor::Brand => (
            t.color_brand_background,
            t.color_neutral_foreground_on_brand,
            t.color_brand_background_2,
            t.color_brand_foreground_2,
            t.color_brand_stroke_1,
        ),
        BadgeColor::Subtle => (
            t.color_neutral_background_1,
            t.color_neutral_foreground_1,
            t.color_neutral_background_1,
            t.color_neutral_foreground_3,
            t.color_neutral_stroke_2,
        ),
        BadgeColor::Success => (
            t.color_status_success_background_3,
            t.color_neutral_foreground_on_brand,
            t.color_status_success_background_1,
            t.color_status_success_foreground_1,
            t.color_status_success_border_2,
        ),
        BadgeColor::Warning => (
            t.color_status_warning_background_3,
            t.color_neutral_foreground_1_static,
            t.color_status_warning_background_1,
            t.color_status_warning_foreground_1,
            t.color_status_warning_border_2,
        ),
        BadgeColor::Danger => (
            t.color_status_danger_background_3,
            t.color_neutral_foreground_on_brand,
            t.color_status_danger_background_1,
            t.color_status_danger_foreground_1,
            t.color_status_danger_border_2,
        ),
        BadgeColor::Informative => (
            t.color_neutral_background_5,
            t.color_neutral_foreground_3,
            t.color_neutral_background_4,
            t.color_neutral_foreground_3,
            t.color_neutral_stroke_2,
        ),
    };
    let transparent = RgbaColor::TRANSPARENT;
    match appearance {
        BadgeAppearance::Filled => BadgeColors {
            background: solid,
            foreground: on_solid,
            border: transparent,
        },
        BadgeAppearance::Tint => BadgeColors {
            background: tint,
            foreground: on_tint,
            border: stroke,
        },
        BadgeAppearance::Outline => BadgeColors {
            background: transparent,
            foreground: on_tint,
            border: stroke,
        },
    }
}

#[derive(IntoElement)]
pub struct Badge {
    label: SharedString,
    appearance: BadgeAppearance,
    color: BadgeColor,
}

impl Badge {
    pub fn new(label: impl Into<SharedString>) -> Self {
        Self {
            label: label.into(),
            appearance: BadgeAppearance::default(),
            color: BadgeColor::default(),
        }
    }

    pub fn appearance(mut self, appearance: BadgeAppearance) -> Self {
        self.appearance = appearance;
        self
    }

    pub fn color(mut self, color: BadgeColor) -> Self {
        self.color = color;
        self
    }
}

impl RenderOnce for Badge {
    fn render(self, _: &mut Window, cx: &mut App) -> impl IntoElement {
        let theme = FluentTheme::global(cx);
        let t = theme.tokens;
        let colors = badge_colors(self.appearance, self.color, t);
        div()
            .flex()
            .flex_none()
            .items_center()
            .justify_center()
            .h(px(20.))
            .min_w(px(20.))
            .px(pixels(t.spacing_horizontal_s_nudge))
            .rounded(pixels(t.border_radius_circular))
            .border_1()
            .border_color(color(colors.border))
            .bg(color(colors.background))
            .font_family(theme.font_family.clone())
            .text_size(pixels(t.font_size_base_200))
            .line_height(pixels(t.line_height_base_200))
            .font_weight(font_weight(t.font_weight_semibold))
            .text_color(color(colors.foreground))
            .child(self.label)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    mod 配色 {
        use super::*;

        #[test]
        fn filled_は塗りで枠線を持たない() {
            let t = FluentTokens::web_light();
            let colors = badge_colors(BadgeAppearance::Filled, BadgeColor::Brand, t);
            assert_eq!(colors.background, t.color_brand_background);
            assert_eq!(colors.border, RgbaColor::TRANSPARENT);
        }

        #[test]
        fn outline_は背景が透明で枠線を持つ() {
            let t = FluentTokens::web_light();
            let colors = badge_colors(BadgeAppearance::Outline, BadgeColor::Danger, t);
            assert_eq!(colors.background, RgbaColor::TRANSPARENT);
            assert_eq!(colors.border, t.color_status_danger_border_2);
            assert_eq!(colors.foreground, t.color_status_danger_foreground_1);
        }
    }
}

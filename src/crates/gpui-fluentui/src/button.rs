//! ボタン。

use std::rc::Rc;

use fluentui_tokens::{FluentTokens, RgbaColor};
use gpui::{
    App, ClickEvent, ElementId, IntoElement, KeyBinding, RenderOnce, SharedString, Window, div,
    prelude::*,
};

use crate::theme::{FluentTheme, color, font_weight, pixels};

type ClickHandler = Rc<dyn Fn(&ClickEvent, &mut Window, &mut App)>;

pub(crate) fn bind_keys(cx: &mut App) {
    cx.bind_keys([
        KeyBinding::new("tab", crate::input::FocusNext, Some("FluentButton")),
        KeyBinding::new(
            "shift-tab",
            crate::input::FocusPrevious,
            Some("FluentButton"),
        ),
    ]);
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum ButtonAppearance {
    Primary,
    #[default]
    Secondary,
    Subtle,
    Transparent,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum ButtonSize {
    Small,
    #[default]
    Medium,
    Large,
}

/// 状態ごとの配色。
#[derive(Debug, Clone, Copy, PartialEq)]
pub(crate) struct ButtonColors {
    pub background: RgbaColor,
    pub background_hover: RgbaColor,
    pub background_pressed: RgbaColor,
    pub foreground: RgbaColor,
    pub border: RgbaColor,
}

pub(crate) fn button_colors(
    appearance: ButtonAppearance,
    disabled: bool,
    t: &FluentTokens,
) -> ButtonColors {
    let transparent = RgbaColor::TRANSPARENT;
    let mut colors = match appearance {
        ButtonAppearance::Primary => ButtonColors {
            background: t.color_brand_background,
            background_hover: t.color_brand_background_hover,
            background_pressed: t.color_brand_background_pressed,
            foreground: t.color_neutral_foreground_on_brand,
            border: transparent,
        },
        ButtonAppearance::Secondary => ButtonColors {
            background: t.color_neutral_background_1,
            background_hover: t.color_neutral_background_1_hover,
            background_pressed: t.color_neutral_background_1_pressed,
            foreground: t.color_neutral_foreground_1,
            border: t.color_neutral_stroke_1,
        },
        ButtonAppearance::Subtle => ButtonColors {
            background: t.color_subtle_background,
            background_hover: t.color_subtle_background_hover,
            background_pressed: t.color_subtle_background_pressed,
            foreground: t.color_neutral_foreground_2,
            border: transparent,
        },
        ButtonAppearance::Transparent => ButtonColors {
            background: transparent,
            background_hover: transparent,
            background_pressed: transparent,
            foreground: t.color_neutral_foreground_2,
            border: transparent,
        },
    };
    if disabled {
        let background = match appearance {
            ButtonAppearance::Primary | ButtonAppearance::Secondary => {
                t.color_neutral_background_disabled
            }
            ButtonAppearance::Subtle | ButtonAppearance::Transparent => transparent,
        };
        colors = ButtonColors {
            background,
            background_hover: background,
            background_pressed: background,
            foreground: t.color_neutral_foreground_disabled,
            border: if appearance == ButtonAppearance::Secondary {
                t.color_neutral_stroke_disabled
            } else {
                transparent
            },
        };
    }
    colors
}

/// クリックと、フォーカス中の Enter / Space で `on_click` を呼ぶボタン。
#[derive(IntoElement)]
pub struct Button {
    id: ElementId,
    label: SharedString,
    appearance: ButtonAppearance,
    size: ButtonSize,
    disabled: bool,
    on_click: Option<ClickHandler>,
}

impl Button {
    pub fn new(id: impl Into<ElementId>, label: impl Into<SharedString>) -> Self {
        Self {
            id: id.into(),
            label: label.into(),
            appearance: ButtonAppearance::default(),
            size: ButtonSize::default(),
            disabled: false,
            on_click: None,
        }
    }

    pub fn appearance(mut self, appearance: ButtonAppearance) -> Self {
        self.appearance = appearance;
        self
    }

    pub fn size(mut self, size: ButtonSize) -> Self {
        self.size = size;
        self
    }

    pub fn disabled(mut self, disabled: bool) -> Self {
        self.disabled = disabled;
        self
    }

    pub fn on_click(
        mut self,
        handler: impl Fn(&ClickEvent, &mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_click = Some(Rc::new(handler));
        self
    }
}

impl RenderOnce for Button {
    fn render(self, _: &mut Window, cx: &mut App) -> impl IntoElement {
        let theme = FluentTheme::global(cx);
        let t = theme.tokens;
        let colors = button_colors(self.appearance, self.disabled, t);
        let (height, padding, font_size, line_height) = match self.size {
            ButtonSize::Small => (
                24.,
                t.spacing_horizontal_s,
                t.font_size_base_200,
                t.line_height_base_200,
            ),
            ButtonSize::Medium => (
                32.,
                t.spacing_horizontal_m,
                t.font_size_base_300,
                t.line_height_base_300,
            ),
            ButtonSize::Large => (
                40.,
                t.spacing_horizontal_l,
                t.font_size_base_400,
                t.line_height_base_400,
            ),
        };
        let focus_color = color(t.color_stroke_focus_2);
        let selector = self.id.to_string();

        div()
            .id(self.id)
            .debug_selector(move || selector)
            .flex()
            .flex_none()
            .items_center()
            .justify_center()
            .h(pixels(height))
            .px(pixels(padding))
            .rounded(pixels(t.border_radius_medium))
            .border_1()
            .border_color(color(colors.border))
            .bg(color(colors.background))
            .font_family(theme.font_family.clone())
            .text_size(pixels(font_size))
            .line_height(pixels(line_height))
            .font_weight(font_weight(t.font_weight_semibold))
            .text_color(color(colors.foreground))
            .map(|this| {
                if self.disabled {
                    return this.cursor_not_allowed();
                }
                this.key_context("FluentButton")
                    .tab_index(0)
                    .cursor_pointer()
                    .hover(|style| style.bg(color(colors.background_hover)))
                    .active(|style| style.bg(color(colors.background_pressed)))
                    .focus_visible(|style| style.border_color(focus_color))
                    .on_action(|_: &crate::input::FocusNext, window, cx| window.focus_next(cx))
                    .on_action(|_: &crate::input::FocusPrevious, window, cx| window.focus_prev(cx))
                    .when_some(self.on_click, |this, handler| {
                        this.on_click(move |event, window, cx| handler(event, window, cx))
                    })
            })
            .child(self.label)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::{init_theme, render};
    use gpui::{Modifiers, TestAppContext};
    use std::cell::Cell;

    mod 配色 {
        use super::*;

        #[test]
        fn primary_はブランド色を使う() {
            let t = FluentTokens::web_light();
            let colors = button_colors(ButtonAppearance::Primary, false, t);
            assert_eq!(colors.background, t.color_brand_background);
            assert_eq!(colors.foreground, t.color_neutral_foreground_on_brand);
        }

        #[test]
        fn 無効なボタンはホバーと押下で色が変わらない() {
            let t = FluentTokens::web_light();
            for appearance in [
                ButtonAppearance::Primary,
                ButtonAppearance::Secondary,
                ButtonAppearance::Subtle,
                ButtonAppearance::Transparent,
            ] {
                let colors = button_colors(appearance, true, t);
                assert_eq!(colors.background, colors.background_hover);
                assert_eq!(colors.background, colors.background_pressed);
                assert_eq!(colors.foreground, t.color_neutral_foreground_disabled);
            }
        }
    }

    mod クリック {
        use super::*;

        fn click_count(cx: &mut TestAppContext, disabled: bool) -> usize {
            init_theme(cx);
            let count = Rc::new(Cell::new(0));
            let counter = count.clone();
            let cx = render(cx, move |_, _| {
                let counter = counter.clone();
                Button::new("save", "保存")
                    .disabled(disabled)
                    .on_click(move |_, _, _| counter.set(counter.get() + 1))
                    .into_any_element()
            });
            let bounds = cx.debug_bounds("save").expect("ボタンが描画される");
            cx.simulate_click(bounds.center(), Modifiers::none());
            count.get()
        }

        #[gpui::test]
        fn クリックすると_on_click_を呼ぶ(cx: &mut TestAppContext) {
            assert_eq!(click_count(cx, false), 1);
        }

        #[gpui::test]
        fn 無効なボタンは_on_click_を呼ばない(cx: &mut TestAppContext) {
            assert_eq!(click_count(cx, true), 0);
        }
    }
}

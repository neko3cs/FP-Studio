//! 操作結果や注意を伝える帯。

use std::rc::Rc;

use fluentui_tokens::{FluentTokens, RgbaColor};
use gpui::{App, ElementId, IntoElement, RenderOnce, SharedString, Window, div, prelude::*};

use crate::button::{Button, ButtonAppearance, ButtonSize};
use crate::theme::{FluentTheme, color, pixels};

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum MessageBarIntent {
    #[default]
    Info,
    Success,
    Warning,
    Error,
}

impl MessageBarIntent {
    fn icon(self) -> &'static str {
        match self {
            Self::Info => "ℹ",
            Self::Success => "✓",
            Self::Warning => "⚠",
            Self::Error => "⛔",
        }
    }

    /// (背景, 枠線, アイコン)
    fn colors(self, t: &FluentTokens) -> (RgbaColor, RgbaColor, RgbaColor) {
        match self {
            Self::Info => (
                t.color_neutral_background_3,
                t.color_neutral_stroke_1,
                t.color_neutral_foreground_3,
            ),
            Self::Success => (
                t.color_status_success_background_1,
                t.color_status_success_border_1,
                t.color_status_success_foreground_1,
            ),
            Self::Warning => (
                t.color_status_warning_background_1,
                t.color_status_warning_border_1,
                t.color_status_warning_foreground_1,
            ),
            Self::Error => (
                t.color_status_danger_background_1,
                t.color_status_danger_border_1,
                t.color_status_danger_foreground_1,
            ),
        }
    }
}

type DismissHandler = Rc<dyn Fn(&mut Window, &mut App)>;

#[derive(IntoElement)]
pub struct MessageBar {
    id: ElementId,
    intent: MessageBarIntent,
    message: SharedString,
    on_dismiss: Option<DismissHandler>,
}

impl MessageBar {
    pub fn new(
        id: impl Into<ElementId>,
        intent: MessageBarIntent,
        message: impl Into<SharedString>,
    ) -> Self {
        Self {
            id: id.into(),
            intent,
            message: message.into(),
            on_dismiss: None,
        }
    }

    /// 閉じるボタンを表示する。
    pub fn on_dismiss(mut self, handler: impl Fn(&mut Window, &mut App) + 'static) -> Self {
        self.on_dismiss = Some(Rc::new(handler));
        self
    }
}

impl RenderOnce for MessageBar {
    fn render(self, _: &mut Window, cx: &mut App) -> impl IntoElement {
        let theme = FluentTheme::global(cx);
        let t = theme.tokens;
        let (background, border, icon) = self.intent.colors(t);
        div()
            .id(self.id)
            .flex()
            .items_center()
            .gap(pixels(t.spacing_horizontal_s))
            .w_full()
            .px(pixels(t.spacing_horizontal_m))
            .py(pixels(t.spacing_vertical_s_nudge))
            .rounded(pixels(t.border_radius_medium))
            .border_1()
            .border_color(color(border))
            .bg(color(background))
            .font_family(theme.font_family.clone())
            .text_size(pixels(t.font_size_base_300))
            .line_height(pixels(t.line_height_base_300))
            .text_color(color(t.color_neutral_foreground_1))
            .child(div().text_color(color(icon)).child(self.intent.icon()))
            .child(div().flex_1().min_w_0().child(self.message))
            .when_some(self.on_dismiss, |this, dismiss| {
                this.child(
                    Button::new("message-bar-dismiss", "✕")
                        .appearance(ButtonAppearance::Transparent)
                        .size(ButtonSize::Small)
                        .on_click(move |_, window, cx| dismiss(window, cx)),
                )
            })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::{init_theme, render};
    use gpui::{Modifiers, TestAppContext};
    use std::cell::Cell;

    mod 閉じるボタン {
        use super::*;

        #[gpui::test]
        fn 押すと_on_dismiss_を呼ぶ(cx: &mut TestAppContext) {
            init_theme(cx);
            let dismissed = Rc::new(Cell::new(false));
            let flag = dismissed.clone();
            let cx = render(cx, move |_, _| {
                let flag = flag.clone();
                MessageBar::new("saved", MessageBarIntent::Success, "保存しました")
                    .on_dismiss(move |_, _| flag.set(true))
                    .into_any_element()
            });
            let button = cx
                .debug_bounds("message-bar-dismiss")
                .expect("閉じるボタンが描画される");
            cx.simulate_click(button.center(), Modifiers::none());
            assert!(dismissed.get());
        }
    }
}

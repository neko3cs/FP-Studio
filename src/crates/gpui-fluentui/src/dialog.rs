//! モーダルダイアログ。

use std::rc::Rc;

use gpui::{
    AnyElement, App, ElementId, FocusHandle, IntoElement, KeyBinding, MouseButton, RenderOnce,
    SharedString, Window, actions, anchored, deferred, div, point, prelude::*, px,
};

use crate::input::{FocusNext, FocusPrevious};
use crate::text::{Text, TextVariant};
use crate::theme::{FluentTheme, box_shadow, color, pixels};

actions!(fluent_dialog, [Dismiss]);

const CONTEXT: &str = "FluentDialog";

pub(crate) fn bind_keys(cx: &mut App) {
    let context = Some(CONTEXT);
    cx.bind_keys([
        KeyBinding::new("escape", Dismiss, context),
        KeyBinding::new("tab", FocusNext, context),
        KeyBinding::new("shift-tab", FocusPrevious, context),
    ]);
}

type CloseHandler = Rc<dyn Fn(&mut Window, &mut App)>;

/// 開いている間だけ描画する。背景のクリックと Escape で `on_close` を呼ぶので、
/// 呼び出し側はそこで描画をやめる。
#[derive(IntoElement)]
pub struct Dialog {
    id: ElementId,
    title: SharedString,
    body: Vec<AnyElement>,
    actions: Vec<AnyElement>,
    on_close: Option<CloseHandler>,
}

impl Dialog {
    pub fn new(id: impl Into<ElementId>, title: impl Into<SharedString>) -> Self {
        Self {
            id: id.into(),
            title: title.into(),
            body: Vec::new(),
            actions: Vec::new(),
            on_close: None,
        }
    }

    /// 下部の操作領域に右寄せで追加する。
    pub fn action(mut self, action: impl IntoElement) -> Self {
        self.actions.push(action.into_any_element());
        self
    }

    /// 省略すると、背景のクリックと Escape では閉じない。
    pub fn on_close(mut self, handler: impl Fn(&mut Window, &mut App) + 'static) -> Self {
        self.on_close = Some(Rc::new(handler));
        self
    }
}

impl ParentElement for Dialog {
    fn extend(&mut self, elements: impl IntoIterator<Item = AnyElement>) {
        self.body.extend(elements);
    }
}

impl RenderOnce for Dialog {
    fn render(self, window: &mut Window, cx: &mut App) -> impl IntoElement {
        // 開いた時点でフォーカスを移し、背後の要素がキー入力を受けないようにする。
        let focus_handle: FocusHandle = window
            .use_keyed_state(self.id.clone(), cx, |window, cx| {
                let handle = cx.focus_handle();
                window.focus(&handle, cx);
                handle
            })
            .read(cx)
            .clone();
        let theme = FluentTheme::global(cx);
        let t = theme.tokens;
        let font_family = theme.font_family.clone();
        let viewport = window.viewport_size();
        let escape = self.on_close.clone();
        let backdrop = self.on_close;

        let surface = div()
            .id("fluent-dialog-surface")
            .debug_selector(|| "dialog-surface".into())
            .occlude()
            .flex()
            .flex_col()
            .gap(pixels(t.spacing_vertical_l))
            .w(px(600.))
            .max_w(viewport.width - px(48.))
            .max_h(viewport.height - px(48.))
            .p(pixels(t.spacing_horizontal_xxl))
            .rounded(pixels(t.border_radius_x_large))
            .bg(color(t.color_neutral_background_1))
            .shadow(box_shadow(t.shadow_64))
            .child(Text::new(self.title).variant(TextVariant::Title3))
            .child(
                div()
                    .id("fluent-dialog-body")
                    .flex()
                    .flex_col()
                    .gap(pixels(t.spacing_vertical_m))
                    .min_h_0()
                    .overflow_y_scroll()
                    .children(self.body),
            )
            .when(!self.actions.is_empty(), |this| {
                this.child(
                    div()
                        .flex()
                        .justify_end()
                        .gap(pixels(t.spacing_horizontal_s))
                        .children(self.actions),
                )
            });

        let overlay = div()
            .id(self.id)
            .key_context(CONTEXT)
            .track_focus(&focus_handle)
            .occlude()
            .flex()
            .items_center()
            .justify_center()
            .w(viewport.width)
            .h(viewport.height)
            .bg(color(t.color_background_overlay))
            .font_family(font_family)
            .text_size(pixels(t.font_size_base_300))
            .line_height(pixels(t.line_height_base_300))
            .text_color(color(t.color_neutral_foreground_1))
            .on_action(|_: &FocusNext, window, cx| window.focus_next(cx))
            .on_action(|_: &FocusPrevious, window, cx| window.focus_prev(cx))
            .on_action(move |_: &Dismiss, window, cx| {
                if let Some(close) = &escape {
                    close(window, cx);
                }
            })
            // 本体は `occlude` するので、ここに届くのは背景のクリックだけ。
            .on_mouse_down(MouseButton::Left, move |_, window, cx| {
                if let Some(close) = &backdrop {
                    close(window, cx);
                }
            })
            .child(surface);

        deferred(anchored().position(point(px(0.), px(0.))).child(overlay)).with_priority(1)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::{init_theme, render};
    use gpui::{Modifiers, TestAppContext, VisualTestContext};
    use std::cell::Cell;

    fn setup(cx: &mut TestAppContext) -> (Rc<Cell<usize>>, &mut VisualTestContext) {
        init_theme(cx);
        let closed = Rc::new(Cell::new(0));
        let counter = closed.clone();
        let cx = render(cx, move |_, _| {
            let counter = counter.clone();
            Dialog::new("confirm", "削除の確認")
                .child("元に戻せません。")
                .on_close(move |_, _| counter.set(counter.get() + 1))
                .into_any_element()
        });
        (closed, cx)
    }

    mod 閉じる操作 {
        use super::*;

        #[gpui::test]
        fn escape_で閉じる(cx: &mut TestAppContext) {
            let (closed, cx) = setup(cx);
            cx.simulate_keystrokes("escape");
            assert_eq!(closed.get(), 1);
        }

        #[gpui::test]
        fn 背景のクリックで閉じる(cx: &mut TestAppContext) {
            let (closed, cx) = setup(cx);
            cx.simulate_click(point(px(2.), px(2.)), Modifiers::none());
            assert_eq!(closed.get(), 1);
        }

        #[gpui::test]
        fn 本体のクリックでは閉じない(cx: &mut TestAppContext) {
            let (closed, cx) = setup(cx);
            let surface = cx.debug_bounds("dialog-surface").expect("本体が描画される");
            cx.simulate_click(surface.center(), Modifiers::none());
            assert_eq!(closed.get(), 0);
        }
    }
}

//! ポップオーバーメニュー。

use std::rc::Rc;

use gpui::{
    App, ElementId, FocusHandle, IntoElement, KeyBinding, Pixels, Point, RenderOnce, SharedString,
    Window, actions, anchored, deferred, div, prelude::*, px,
};

use crate::input::{FocusNext, FocusPrevious};
use crate::theme::{FluentTheme, box_shadow, color, pixels};

actions!(fluent_menu, [Dismiss]);

const CONTEXT: &str = "FluentMenu";

pub(crate) fn bind_keys(cx: &mut App) {
    let context = Some(CONTEXT);
    cx.bind_keys([
        KeyBinding::new("escape", Dismiss, context),
        KeyBinding::new("tab", FocusNext, context),
        KeyBinding::new("shift-tab", FocusPrevious, context),
        KeyBinding::new("down", FocusNext, context),
        KeyBinding::new("up", FocusPrevious, context),
    ]);
}

type Handler = Rc<dyn Fn(&mut Window, &mut App)>;

/// メニューの項目。
pub struct MenuItem {
    id: SharedString,
    label: SharedString,
    danger: bool,
    disabled: bool,
    on_click: Option<Handler>,
}

impl MenuItem {
    pub fn new(id: impl Into<SharedString>, label: impl Into<SharedString>) -> Self {
        Self {
            id: id.into(),
            label: label.into(),
            danger: false,
            disabled: false,
            on_click: None,
        }
    }

    /// 削除などの取り消せない操作の色にする。
    pub fn danger(mut self) -> Self {
        self.danger = true;
        self
    }

    pub fn disabled(mut self, disabled: bool) -> Self {
        self.disabled = disabled;
        self
    }

    pub fn on_click(mut self, handler: impl Fn(&mut Window, &mut App) + 'static) -> Self {
        self.on_click = Some(Rc::new(handler));
        self
    }
}

/// 項目の区切り線。
#[derive(IntoElement)]
pub struct MenuDivider;

impl RenderOnce for MenuDivider {
    fn render(self, _: &mut Window, cx: &mut App) -> impl IntoElement {
        let t = FluentTheme::global(cx).tokens;
        div()
            .h(px(1.))
            .my(pixels(t.spacing_vertical_xs))
            .bg(color(t.color_neutral_stroke_2))
    }
}

enum Entry {
    Item(MenuItem),
    Divider,
}

/// 開いている間だけ描画する。項目の選択・外側のクリック・Escape で `on_dismiss` を呼ぶので、
/// 呼び出し側はそこで描画をやめる。
#[derive(IntoElement)]
pub struct Menu {
    id: ElementId,
    entries: Vec<Entry>,
    position: Option<Point<Pixels>>,
    on_dismiss: Option<Handler>,
}

impl Menu {
    pub fn new(id: impl Into<ElementId>) -> Self {
        Self {
            id: id.into(),
            entries: Vec::new(),
            position: None,
            on_dismiss: None,
        }
    }

    pub fn item(mut self, item: MenuItem) -> Self {
        self.entries.push(Entry::Item(item));
        self
    }

    pub fn divider(mut self) -> Self {
        self.entries.push(Entry::Divider);
        self
    }

    /// ウィンドウ座標で表示位置を指定する。省略時はレイアウト上の位置に出る。
    pub fn position(mut self, position: Point<Pixels>) -> Self {
        self.position = Some(position);
        self
    }

    pub fn on_dismiss(mut self, handler: impl Fn(&mut Window, &mut App) + 'static) -> Self {
        self.on_dismiss = Some(Rc::new(handler));
        self
    }
}

impl RenderOnce for Menu {
    fn render(self, window: &mut Window, cx: &mut App) -> impl IntoElement {
        // 開いた時点でフォーカスを移し、キー操作を受け取れるようにする。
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
        let dismiss = self.on_dismiss;
        let escape = dismiss.clone();
        let outside = dismiss.clone();

        let entries = self.entries.into_iter().map(|entry| {
            let item = match entry {
                Entry::Divider => return MenuDivider.into_any_element(),
                Entry::Item(item) => item,
            };
            let foreground = if item.disabled {
                t.color_neutral_foreground_disabled
            } else if item.danger {
                t.color_status_danger_foreground_1
            } else {
                t.color_neutral_foreground_2
            };
            let selector = item.id.to_string();
            let dismiss = dismiss.clone();
            div()
                .id(item.id)
                .debug_selector(move || selector)
                .px(pixels(t.spacing_horizontal_s))
                .py(pixels(t.spacing_vertical_s_nudge))
                .rounded(pixels(t.border_radius_medium))
                .text_color(color(foreground))
                .map(|this| {
                    if item.disabled {
                        return this.cursor_not_allowed();
                    }
                    this.tab_index(0)
                        .cursor_pointer()
                        .hover(|style| style.bg(color(t.color_neutral_background_1_hover)))
                        .focus_visible(|style| style.bg(color(t.color_neutral_background_1_hover)))
                        .on_click(move |_, window, cx| {
                            if let Some(handler) = &item.on_click {
                                handler(window, cx);
                            }
                            if let Some(dismiss) = &dismiss {
                                dismiss(window, cx);
                            }
                        })
                })
                .child(item.label)
                .into_any_element()
        });

        let surface = div()
            .id(self.id)
            .key_context(CONTEXT)
            .track_focus(&focus_handle)
            .occlude()
            .flex()
            .flex_col()
            .min_w(px(160.))
            .p(pixels(t.spacing_horizontal_xs))
            .rounded(pixels(t.border_radius_medium))
            .bg(color(t.color_neutral_background_1))
            .shadow(box_shadow(t.shadow_16))
            .font_family(theme.font_family.clone())
            .text_size(pixels(t.font_size_base_300))
            .line_height(pixels(t.line_height_base_300))
            .on_action(|_: &FocusNext, window, cx| window.focus_next(cx))
            .on_action(|_: &FocusPrevious, window, cx| window.focus_prev(cx))
            .on_action(move |_: &Dismiss, window, cx| {
                if let Some(dismiss) = &escape {
                    dismiss(window, cx);
                }
            })
            .on_mouse_down_out(move |_, window, cx| {
                if let Some(dismiss) = &outside {
                    cx.stop_propagation();
                    dismiss(window, cx);
                }
            })
            .children(entries);

        let anchor = anchored().snap_to_window_with_margin(px(8.));
        let anchor = match self.position {
            Some(position) => anchor.position(position),
            None => anchor,
        };
        deferred(anchor.child(surface)).with_priority(2)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::{init_theme, render};
    use gpui::{Modifiers, TestAppContext, VisualTestContext, point};
    use std::cell::RefCell;

    type Log = Rc<RefCell<Vec<&'static str>>>;

    fn setup(cx: &mut TestAppContext) -> (Log, &mut VisualTestContext) {
        init_theme(cx);
        let log = Log::default();
        let sink = log.clone();
        let cx = render(cx, move |_, _| {
            let (edit, delete, dismiss) = (sink.clone(), sink.clone(), sink.clone());
            Menu::new("actions")
                .item(MenuItem::new("edit", "編集").on_click(move |_, _| {
                    edit.borrow_mut().push("edit");
                }))
                .divider()
                .item(
                    MenuItem::new("delete", "削除")
                        .danger()
                        .disabled(true)
                        .on_click(move |_, _| delete.borrow_mut().push("delete")),
                )
                .on_dismiss(move |_, _| dismiss.borrow_mut().push("dismiss"))
                .into_any_element()
        });
        (log, cx)
    }

    fn click(selector: &'static str, cx: &mut VisualTestContext) {
        let bounds = cx.debug_bounds(selector).expect(selector);
        cx.simulate_click(bounds.center(), Modifiers::none());
    }

    mod 項目の操作 {
        use super::*;

        #[gpui::test]
        fn 項目を選ぶと実行してから閉じる(cx: &mut TestAppContext) {
            let (log, cx) = setup(cx);
            click("edit", cx);
            assert_eq!(*log.borrow(), ["edit", "dismiss"]);
        }

        #[gpui::test]
        fn 無効な項目は何もしない(cx: &mut TestAppContext) {
            let (log, cx) = setup(cx);
            click("delete", cx);
            assert!(log.borrow().is_empty());
        }
    }

    mod 閉じる操作 {
        use super::*;

        #[gpui::test]
        fn 外側のクリックで閉じる(cx: &mut TestAppContext) {
            let (log, cx) = setup(cx);
            cx.simulate_click(point(px(600.), px(600.)), Modifiers::none());
            assert_eq!(*log.borrow(), ["dismiss"]);
        }

        #[gpui::test]
        fn escape_で閉じる(cx: &mut TestAppContext) {
            let (log, cx) = setup(cx);
            cx.simulate_keystrokes("escape");
            assert_eq!(*log.borrow(), ["dismiss"]);
        }
    }
}

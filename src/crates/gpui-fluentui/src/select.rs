//! ドロップダウンの選択欄。

use gpui::{
    App, Context, Entity, EventEmitter, FocusHandle, Focusable, IntoElement, KeyBinding,
    MouseButton, RenderOnce, SharedString, Window, actions, anchored, deferred, div, prelude::*,
    px,
};

use crate::input::{FocusNext, FocusPrevious};
use crate::theme::{FluentTheme, box_shadow, color, pixels};

actions!(fluent_select, [Previous, Next, Confirm, Dismiss]);

const CONTEXT: &str = "FluentSelect";

pub(crate) fn bind_keys(cx: &mut App) {
    let context = Some(CONTEXT);
    cx.bind_keys([
        KeyBinding::new("up", Previous, context),
        KeyBinding::new("down", Next, context),
        KeyBinding::new("enter", Confirm, context),
        KeyBinding::new("space", Confirm, context),
        KeyBinding::new("escape", Dismiss, context),
        KeyBinding::new("tab", FocusNext, context),
        KeyBinding::new("shift-tab", FocusPrevious, context),
    ]);
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SelectOption {
    pub value: String,
    pub label: String,
}

impl SelectOption {
    pub fn new(value: impl Into<String>, label: impl Into<String>) -> Self {
        Self {
            value: value.into(),
            label: label.into(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SelectEvent {
    /// 利用者が別の項目を選んだ。
    Change(String),
}

/// 選択欄の状態。
pub struct SelectState {
    options: Vec<SelectOption>,
    selected: Option<usize>,
    /// 開いている間のキーボード操作の対象。
    highlighted: usize,
    open: bool,
    disabled: bool,
    placeholder: SharedString,
    focus_handle: FocusHandle,
}

impl EventEmitter<SelectEvent> for SelectState {}

impl Focusable for SelectState {
    fn focus_handle(&self, _: &App) -> FocusHandle {
        self.focus_handle.clone()
    }
}

impl SelectState {
    pub fn new(options: Vec<SelectOption>, cx: &mut Context<Self>) -> Self {
        Self {
            options,
            selected: None,
            highlighted: 0,
            open: false,
            disabled: false,
            placeholder: SharedString::default(),
            focus_handle: cx.focus_handle().tab_stop(true),
        }
    }

    pub fn placeholder(mut self, placeholder: impl Into<SharedString>) -> Self {
        self.placeholder = placeholder.into();
        self
    }

    /// 初期の選択。該当する項目がなければ未選択になる。
    pub fn default_value(mut self, value: &str) -> Self {
        self.selected = self.index_of(value);
        self
    }

    pub fn options(&self) -> &[SelectOption] {
        &self.options
    }

    pub fn selected_option(&self) -> Option<&SelectOption> {
        self.selected.and_then(|index| self.options.get(index))
    }

    pub fn selected_value(&self) -> Option<&str> {
        self.selected_option().map(|option| option.value.as_str())
    }

    pub fn is_open(&self) -> bool {
        self.open
    }

    /// 選択を変える。`SelectEvent::Change` は発行しない。
    pub fn set_selected(&mut self, value: Option<&str>, cx: &mut Context<Self>) {
        self.selected = value.and_then(|value| self.index_of(value));
        cx.notify();
    }

    /// 項目を入れ替える。選択中の値が残っていれば選択を保つ。
    pub fn set_options(&mut self, options: Vec<SelectOption>, cx: &mut Context<Self>) {
        let value = self.selected_value().map(str::to_string);
        self.options = options;
        self.open = false;
        self.set_selected(value.as_deref(), cx);
    }

    pub fn set_disabled(&mut self, disabled: bool, cx: &mut Context<Self>) {
        self.disabled = disabled;
        self.open = false;
        cx.notify();
    }

    pub fn open(&mut self, cx: &mut Context<Self>) {
        if self.disabled || self.options.is_empty() {
            return;
        }
        self.open = true;
        self.highlighted = self.selected.unwrap_or(0);
        cx.notify();
    }

    pub fn close(&mut self, cx: &mut Context<Self>) {
        self.open = false;
        cx.notify();
    }

    pub fn toggle(&mut self, cx: &mut Context<Self>) {
        if self.open {
            self.close(cx);
        } else {
            self.open(cx);
        }
    }

    /// 利用者の選択として項目を選び、一覧を閉じる。
    pub fn choose(&mut self, value: &str, cx: &mut Context<Self>) {
        if self.disabled {
            return;
        }
        let Some(index) = self.index_of(value) else {
            return;
        };
        let changed = self.selected != Some(index);
        self.selected = Some(index);
        self.open = false;
        if changed {
            cx.emit(SelectEvent::Change(value.to_string()));
        }
        cx.notify();
    }

    fn index_of(&self, value: &str) -> Option<usize> {
        self.options.iter().position(|option| option.value == value)
    }

    fn step(&mut self, forward: bool, cx: &mut Context<Self>) {
        if !self.open {
            self.open(cx);
            return;
        }
        self.highlighted = if forward {
            (self.highlighted + 1).min(self.options.len() - 1)
        } else {
            self.highlighted.saturating_sub(1)
        };
        cx.notify();
    }

    fn previous(&mut self, _: &Previous, _: &mut Window, cx: &mut Context<Self>) {
        self.step(false, cx);
    }

    fn next(&mut self, _: &Next, _: &mut Window, cx: &mut Context<Self>) {
        self.step(true, cx);
    }

    fn confirm(&mut self, _: &Confirm, _: &mut Window, cx: &mut Context<Self>) {
        if !self.open {
            self.open(cx);
        } else if let Some(option) = self.options.get(self.highlighted) {
            let value = option.value.clone();
            self.choose(&value, cx);
        }
    }

    fn dismiss(&mut self, _: &Dismiss, _: &mut Window, cx: &mut Context<Self>) {
        if self.open {
            self.close(cx);
        } else {
            // 閉じている間の Escape はダイアログなどの親に任せる。
            cx.propagate();
        }
    }
}

/// [`SelectState`] を描画する選択欄。
#[derive(IntoElement)]
pub struct Select {
    state: Entity<SelectState>,
    error: bool,
}

impl Select {
    pub fn new(state: &Entity<SelectState>) -> Self {
        Self {
            state: state.clone(),
            error: false,
        }
    }

    pub fn error(mut self, error: bool) -> Self {
        self.error = error;
        self
    }
}

impl RenderOnce for Select {
    fn render(self, window: &mut Window, cx: &mut App) -> impl IntoElement {
        let theme = FluentTheme::global(cx);
        let t = theme.tokens;
        let font_family = theme.font_family.clone();
        let state = self.state.read(cx);
        let disabled = state.disabled;
        let focus_handle = state.focus_handle.clone();
        let (label, label_color) = match state.selected_option() {
            Some(option) if !disabled => (
                SharedString::from(option.label.clone()),
                t.color_neutral_foreground_1,
            ),
            Some(option) => (
                SharedString::from(option.label.clone()),
                t.color_neutral_foreground_disabled,
            ),
            None => (state.placeholder.clone(), t.color_neutral_foreground_4),
        };
        let border = if disabled {
            t.color_neutral_stroke_disabled
        } else if self.error {
            t.color_status_danger_border_2
        } else {
            t.color_neutral_stroke_1
        };
        let listbox = state.open.then(|| {
            state
                .options
                .iter()
                .enumerate()
                .map(|(index, option)| {
                    let selected = state.selected == Some(index);
                    let value = option.value.clone();
                    let selector = format!("select-option-{value}");
                    let entity = self.state.clone();
                    div()
                        .id(("fluent-select-option", index))
                        .debug_selector(move || selector)
                        .flex()
                        .gap(pixels(t.spacing_horizontal_xs))
                        .px(pixels(t.spacing_horizontal_s))
                        .py(pixels(t.spacing_vertical_s_nudge))
                        .rounded(pixels(t.border_radius_medium))
                        .cursor_pointer()
                        .when(index == state.highlighted, |this| {
                            this.bg(color(t.color_neutral_background_1_hover))
                        })
                        .hover(|style| style.bg(color(t.color_neutral_background_1_hover)))
                        .child(div().w(px(16.)).child(if selected { "✓" } else { "" }))
                        .child(SharedString::from(option.label.clone()))
                        .on_click(move |_, _, cx| {
                            entity.update(cx, |state, cx| state.choose(&value, cx));
                        })
                })
                .collect::<Vec<_>>()
        });

        let toggle = self.state.clone();
        let dismiss = self.state.clone();
        let trigger_selector = format!("select-{}", self.state.entity_id());

        div()
            .id(("fluent-select", self.state.entity_id()))
            .key_context(CONTEXT)
            .flex()
            .flex_col()
            .w_full()
            .font_family(font_family)
            .text_size(pixels(t.font_size_base_300))
            .line_height(pixels(t.line_height_base_300))
            .text_color(color(t.color_neutral_foreground_1))
            .when(!disabled, |this| {
                this.track_focus(&focus_handle)
                    .on_action(window.listener_for(&self.state, SelectState::previous))
                    .on_action(window.listener_for(&self.state, SelectState::next))
                    .on_action(window.listener_for(&self.state, SelectState::confirm))
                    .on_action(window.listener_for(&self.state, SelectState::dismiss))
                    .on_action(|_: &FocusNext, window, cx| window.focus_next(cx))
                    .on_action(|_: &FocusPrevious, window, cx| window.focus_prev(cx))
            })
            .child(
                div()
                    .id("fluent-select-trigger")
                    .debug_selector(move || trigger_selector)
                    .flex()
                    .items_center()
                    .justify_between()
                    .h(px(32.))
                    .px(pixels(t.spacing_horizontal_m_nudge))
                    .rounded(pixels(t.border_radius_medium))
                    .border_1()
                    .border_color(color(border))
                    .bg(color(t.color_neutral_background_1))
                    .map(|this| {
                        if disabled {
                            this.bg(color(t.color_neutral_background_disabled))
                                .cursor_not_allowed()
                        } else {
                            this.cursor_pointer().on_mouse_down(
                                MouseButton::Left,
                                move |_, _, cx| {
                                    toggle.update(cx, SelectState::toggle);
                                },
                            )
                        }
                    })
                    .child(div().truncate().text_color(color(label_color)).child(label))
                    .child(
                        div()
                            .text_color(color(t.color_neutral_stroke_accessible))
                            .child("▾"),
                    ),
            )
            .when_some(listbox, |this, options| {
                this.child(
                    deferred(
                        anchored().snap_to_window_with_margin(px(8.)).child(
                            div()
                                .id("fluent-select-listbox")
                                .occlude()
                                .flex()
                                .flex_col()
                                .min_w(px(200.))
                                .max_h(px(320.))
                                .overflow_y_scroll()
                                .mt(pixels(t.spacing_vertical_xxs))
                                .p(pixels(t.spacing_horizontal_xs))
                                .rounded(pixels(t.border_radius_medium))
                                .bg(color(t.color_neutral_background_1))
                                .shadow(box_shadow(t.shadow_16))
                                .on_mouse_down_out(move |_, _, cx| {
                                    // 一覧の外のクリックは閉じるだけにして、下の要素へ渡さない。
                                    cx.stop_propagation();
                                    dismiss.update(cx, SelectState::close);
                                })
                                .children(options),
                        ),
                    )
                    .with_priority(2),
                )
            })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::{init_theme, render};
    use gpui::{Modifiers, TestAppContext, VisualTestContext};
    use std::{cell::RefCell, rc::Rc};

    type Events = Rc<RefCell<Vec<SelectEvent>>>;

    fn options() -> Vec<SelectOption> {
        vec![
            SelectOption::new("EI", "外部入力"),
            SelectOption::new("EO", "外部出力"),
            SelectOption::new("EQ", "外部照会"),
        ]
    }

    fn setup(cx: &mut TestAppContext) -> (Entity<SelectState>, Events, &mut VisualTestContext) {
        init_theme(cx);
        let state = cx.update(|cx| cx.new(|cx| SelectState::new(options(), cx)));
        let events = Events::default();
        let sink = events.clone();
        cx.update(|cx| {
            cx.subscribe(&state, move |_, event: &SelectEvent, _| {
                sink.borrow_mut().push(event.clone());
            })
            .detach();
        });
        let view = state.clone();
        let cx = render(cx, move |_, _| {
            div()
                .w(px(240.))
                .child(Select::new(&view))
                .into_any_element()
        });
        (state, events, cx)
    }

    fn click(selector: &'static str, cx: &mut VisualTestContext) {
        let bounds = cx.debug_bounds(selector).expect(selector);
        cx.simulate_click(bounds.center(), Modifiers::none());
        cx.run_until_parked();
    }

    fn selected(state: &Entity<SelectState>, cx: &mut VisualTestContext) -> Option<String> {
        state.read_with(cx, |state, _| state.selected_value().map(str::to_string))
    }

    fn is_open(state: &Entity<SelectState>, cx: &mut VisualTestContext) -> bool {
        state.read_with(cx, |state, _| state.is_open())
    }

    mod オプションの選択 {
        use super::*;

        #[gpui::test]
        fn 選ぶと現在値が変わり_change_を一度だけ通知する(
            cx: &mut TestAppContext,
        ) {
            let (state, events, cx) = setup(cx);
            state.update(cx, |state, cx| {
                state.choose("EO", cx);
                state.choose("EO", cx);
            });
            assert_eq!(selected(&state, cx).as_deref(), Some("EO"));
            assert_eq!(*events.borrow(), [SelectEvent::Change("EO".into())]);
        }

        #[gpui::test]
        fn 存在しない値は選べない(cx: &mut TestAppContext) {
            let (state, events, cx) = setup(cx);
            state.update(cx, |state, cx| state.choose("ILF", cx));
            assert_eq!(selected(&state, cx), None);
            assert!(events.borrow().is_empty());
        }

        #[gpui::test]
        fn set_selected_は通知しない(cx: &mut TestAppContext) {
            let (state, events, cx) = setup(cx);
            state.update(cx, |state, cx| state.set_selected(Some("EQ"), cx));
            assert_eq!(selected(&state, cx).as_deref(), Some("EQ"));
            assert!(events.borrow().is_empty());
        }

        #[gpui::test]
        fn 項目を入れ替えても残っている値は選択したままにする(
            cx: &mut TestAppContext,
        ) {
            let (state, _, cx) = setup(cx);
            state.update(cx, |state, cx| {
                state.set_selected(Some("EO"), cx);
                state.set_options(vec![SelectOption::new("EO", "出力")], cx);
            });
            assert_eq!(selected(&state, cx).as_deref(), Some("EO"));
            state.update(cx, |state, cx| {
                state.set_options(options()[2..].to_vec(), cx)
            });
            assert_eq!(selected(&state, cx), None);
        }
    }

    mod 開閉 {
        use super::*;

        #[gpui::test]
        fn クリックで開き項目のクリックで選んで閉じる(
            cx: &mut TestAppContext,
        ) {
            let (state, _, cx) = setup(cx);
            let trigger = format!("select-{}", state.entity_id()).leak();
            click(trigger, cx);
            assert!(is_open(&state, cx));
            click("select-option-EQ", cx);
            assert!(!is_open(&state, cx));
            assert_eq!(selected(&state, cx).as_deref(), Some("EQ"));
        }

        #[gpui::test]
        fn 開いた状態でトリガーを押すと閉じる(cx: &mut TestAppContext) {
            let (state, _, cx) = setup(cx);
            let trigger = format!("select-{}", state.entity_id()).leak();
            click(trigger, cx);
            click(trigger, cx);
            assert!(!is_open(&state, cx));
        }

        #[gpui::test]
        fn キーボードで開いて選べる(cx: &mut TestAppContext) {
            let (state, _, cx) = setup(cx);
            cx.update(|window, cx| window.focus(&state.focus_handle(cx), cx));
            cx.run_until_parked();
            cx.simulate_keystrokes("down down down down up enter");
            assert_eq!(selected(&state, cx).as_deref(), Some("EO"));
            assert!(!is_open(&state, cx));
        }

        #[gpui::test]
        fn escape_は選択を変えずに閉じる(cx: &mut TestAppContext) {
            let (state, _, cx) = setup(cx);
            cx.update(|window, cx| window.focus(&state.focus_handle(cx), cx));
            cx.run_until_parked();
            cx.simulate_keystrokes("enter down escape");
            assert!(!is_open(&state, cx));
            assert_eq!(selected(&state, cx), None);
        }

        #[gpui::test]
        fn 無効なら開かない(cx: &mut TestAppContext) {
            let (state, _, cx) = setup(cx);
            state.update(cx, |state, cx| {
                state.set_disabled(true, cx);
                state.open(cx);
            });
            assert!(!is_open(&state, cx));
        }
    }
}

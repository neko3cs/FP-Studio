//! 単一行・複数行のテキスト入力。IME（日本語の変換中テキスト）に対応する。
//!
//! 状態は `Entity<TextInputState>` に持ち、[`TextInput`] / [`TextArea`] で描画する。

mod buffer;
mod element;

use std::ops::Range;

use gpui::{
    App, Bounds, ClipboardItem, Context, CursorStyle, Entity, EntityInputHandler, EventEmitter,
    FocusHandle, Focusable, IntoElement, KeyBinding, MouseButton, MouseDownEvent, MouseMoveEvent,
    MouseUpEvent, Pixels, Point, RenderOnce, SharedString, UTF16Selection, Window, actions, div,
    point, prelude::*, px,
};

use crate::theme::{FluentTheme, color, pixels};
use buffer::TextBuffer;
use element::{TextElement, TextLayout};

actions!(
    fluent_input,
    [
        Backspace,
        Delete,
        Left,
        Right,
        Up,
        Down,
        SelectLeft,
        SelectRight,
        SelectUp,
        SelectDown,
        SelectAll,
        Home,
        End,
        SelectHome,
        SelectEnd,
        Copy,
        Cut,
        Paste,
        Enter,
        Submit,
        FocusNext,
        FocusPrevious,
    ]
);

const CONTEXT: &str = "FluentInput";

/// ショートカットの修飾キー。
#[cfg(target_os = "macos")]
macro_rules! modifier {
    () => {
        "cmd-"
    };
}
#[cfg(not(target_os = "macos"))]
macro_rules! modifier {
    () => {
        "ctrl-"
    };
}

pub(crate) fn bind_keys(cx: &mut App) {
    let context = Some(CONTEXT);
    cx.bind_keys([
        KeyBinding::new("backspace", Backspace, context),
        KeyBinding::new("delete", Delete, context),
        KeyBinding::new("left", Left, context),
        KeyBinding::new("right", Right, context),
        KeyBinding::new("up", Up, context),
        KeyBinding::new("down", Down, context),
        KeyBinding::new("shift-left", SelectLeft, context),
        KeyBinding::new("shift-right", SelectRight, context),
        KeyBinding::new("shift-up", SelectUp, context),
        KeyBinding::new("shift-down", SelectDown, context),
        KeyBinding::new(concat!(modifier!(), "a"), SelectAll, context),
        KeyBinding::new("home", Home, context),
        KeyBinding::new("end", End, context),
        KeyBinding::new(concat!(modifier!(), "left"), Home, context),
        KeyBinding::new(concat!(modifier!(), "right"), End, context),
        KeyBinding::new("shift-home", SelectHome, context),
        KeyBinding::new("shift-end", SelectEnd, context),
        KeyBinding::new(concat!(modifier!(), "shift-left"), SelectHome, context),
        KeyBinding::new(concat!(modifier!(), "shift-right"), SelectEnd, context),
        KeyBinding::new(concat!(modifier!(), "c"), Copy, context),
        KeyBinding::new(concat!(modifier!(), "x"), Cut, context),
        KeyBinding::new(concat!(modifier!(), "v"), Paste, context),
        KeyBinding::new("enter", Enter, context),
        KeyBinding::new(concat!(modifier!(), "enter"), Submit, context),
        KeyBinding::new("tab", FocusNext, context),
        KeyBinding::new("shift-tab", FocusPrevious, context),
    ]);
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum InputEvent {
    /// 利用者の操作で内容が変わった。IME の変換中は発行せず、確定・取り消しの時点で発行する。
    Change(String),
    /// 単一行は Enter、複数行は Cmd+Enter。
    Submit,
}

/// テキスト入力の状態。
pub struct TextInputState {
    buffer: TextBuffer,
    focus_handle: FocusHandle,
    placeholder: SharedString,
    disabled: bool,
    /// 最後に `Change` で通知した内容。
    reported: String,
    layout: Option<TextLayout>,
    scroll: Point<Pixels>,
    selecting: bool,
}

impl EventEmitter<InputEvent> for TextInputState {}

impl Focusable for TextInputState {
    fn focus_handle(&self, _: &App) -> FocusHandle {
        self.focus_handle.clone()
    }
}

impl TextInputState {
    /// 単一行の入力。
    pub fn new(cx: &mut Context<Self>) -> Self {
        Self::with_buffer(TextBuffer::new(false), cx)
    }

    /// 複数行の入力。
    pub fn multiline(cx: &mut Context<Self>) -> Self {
        Self::with_buffer(TextBuffer::new(true), cx)
    }

    fn with_buffer(buffer: TextBuffer, cx: &mut Context<Self>) -> Self {
        Self {
            buffer,
            focus_handle: cx.focus_handle().tab_stop(true),
            placeholder: SharedString::default(),
            disabled: false,
            reported: String::new(),
            layout: None,
            scroll: point(px(0.), px(0.)),
            selecting: false,
        }
    }

    pub fn placeholder(mut self, placeholder: impl Into<SharedString>) -> Self {
        self.placeholder = placeholder.into();
        self
    }

    /// 初期値を設定する。
    pub fn default_value(mut self, value: &str) -> Self {
        self.buffer.set_text(value);
        self.reported = self.buffer.text().to_string();
        self
    }

    pub fn value(&self) -> &str {
        self.buffer.text()
    }

    /// 内容を入れ替える。`InputEvent::Change` は発行しない。
    pub fn set_value(&mut self, value: &str, cx: &mut Context<Self>) {
        self.buffer.set_text(value);
        self.reported = self.buffer.text().to_string();
        cx.notify();
    }

    pub fn is_disabled(&self) -> bool {
        self.disabled
    }

    pub fn set_disabled(&mut self, disabled: bool, cx: &mut Context<Self>) {
        self.disabled = disabled;
        // 無効化で変換が中断されても、下線が残らないようにする。
        self.buffer.unmark();
        cx.notify();
    }

    /// 内容を変える操作。無効なら何もしない。
    fn edit(
        &mut self,
        window: &mut Window,
        cx: &mut Context<Self>,
        change: impl FnOnce(&mut TextBuffer),
    ) {
        if self.disabled {
            return;
        }
        change(&mut self.buffer);
        if self.buffer.marked().is_none() && self.buffer.text() != self.reported {
            self.reported = self.buffer.text().to_string();
            cx.emit(InputEvent::Change(self.reported.clone()));
        }
        window.notify_text_input_changed(&self.focus_handle);
        cx.notify();
    }

    /// カーソルや選択だけを変える操作。
    fn navigate(
        &mut self,
        window: &mut Window,
        cx: &mut Context<Self>,
        change: impl FnOnce(&mut TextBuffer),
    ) {
        if self.disabled {
            return;
        }
        change(&mut self.buffer);
        window.notify_text_selection_changed(&self.focus_handle);
        cx.notify();
    }

    fn move_vertically(
        &mut self,
        lines: f32,
        select: bool,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        let Some(layout) = self.layout.as_ref() else {
            return;
        };
        let target = layout.range_bounds(self.buffer.cursor()..self.buffer.cursor());
        let index = layout.index_at(point(
            target.origin.x,
            target.origin.y + layout.line_height * (lines + 0.5),
        ));
        self.navigate(window, cx, |buffer| buffer.move_or_select(index, select));
    }

    fn backspace(&mut self, _: &Backspace, window: &mut Window, cx: &mut Context<Self>) {
        self.edit(window, cx, TextBuffer::backspace);
    }

    fn delete(&mut self, _: &Delete, window: &mut Window, cx: &mut Context<Self>) {
        self.edit(window, cx, TextBuffer::delete);
    }

    fn left(&mut self, _: &Left, window: &mut Window, cx: &mut Context<Self>) {
        self.navigate(window, cx, |buffer| buffer.left(false));
    }

    fn right(&mut self, _: &Right, window: &mut Window, cx: &mut Context<Self>) {
        self.navigate(window, cx, |buffer| buffer.right(false));
    }

    fn select_left(&mut self, _: &SelectLeft, window: &mut Window, cx: &mut Context<Self>) {
        self.navigate(window, cx, |buffer| buffer.left(true));
    }

    fn select_right(&mut self, _: &SelectRight, window: &mut Window, cx: &mut Context<Self>) {
        self.navigate(window, cx, |buffer| buffer.right(true));
    }

    fn up(&mut self, _: &Up, window: &mut Window, cx: &mut Context<Self>) {
        self.move_vertically(-1., false, window, cx);
    }

    fn down(&mut self, _: &Down, window: &mut Window, cx: &mut Context<Self>) {
        self.move_vertically(1., false, window, cx);
    }

    fn select_up(&mut self, _: &SelectUp, window: &mut Window, cx: &mut Context<Self>) {
        self.move_vertically(-1., true, window, cx);
    }

    fn select_down(&mut self, _: &SelectDown, window: &mut Window, cx: &mut Context<Self>) {
        self.move_vertically(1., true, window, cx);
    }

    fn select_all(&mut self, _: &SelectAll, window: &mut Window, cx: &mut Context<Self>) {
        self.navigate(window, cx, TextBuffer::select_all);
    }

    fn home(&mut self, _: &Home, window: &mut Window, cx: &mut Context<Self>) {
        self.navigate(window, cx, |buffer| buffer.home(false));
    }

    fn end(&mut self, _: &End, window: &mut Window, cx: &mut Context<Self>) {
        self.navigate(window, cx, |buffer| buffer.end(false));
    }

    fn select_home(&mut self, _: &SelectHome, window: &mut Window, cx: &mut Context<Self>) {
        self.navigate(window, cx, |buffer| buffer.home(true));
    }

    fn select_end(&mut self, _: &SelectEnd, window: &mut Window, cx: &mut Context<Self>) {
        self.navigate(window, cx, |buffer| buffer.end(true));
    }

    fn copy(&mut self, _: &Copy, _: &mut Window, cx: &mut Context<Self>) {
        let selected = self.buffer.selected_text();
        if !selected.is_empty() {
            cx.write_to_clipboard(ClipboardItem::new_string(selected.to_string()));
        }
    }

    fn cut(&mut self, _: &Cut, window: &mut Window, cx: &mut Context<Self>) {
        if self.disabled || self.buffer.selected_text().is_empty() {
            return;
        }
        self.copy(&Copy, window, cx);
        self.edit(window, cx, |buffer| buffer.insert(""));
    }

    fn paste_clipboard(&mut self, _: &Paste, window: &mut Window, cx: &mut Context<Self>) {
        if let Some(text) = cx.read_from_clipboard().and_then(|item| item.text()) {
            self.edit(window, cx, |buffer| buffer.insert(&text));
        }
    }

    fn enter(&mut self, _: &Enter, window: &mut Window, cx: &mut Context<Self>) {
        if self.buffer.is_multiline() {
            self.edit(window, cx, |buffer| buffer.insert("\n"));
        } else {
            self.submit(&Submit, window, cx);
        }
    }

    fn submit(&mut self, _: &Submit, _: &mut Window, cx: &mut Context<Self>) {
        // 変換中の Enter は IME の確定であり、送信ではない。
        if !self.disabled && self.buffer.marked().is_none() {
            cx.emit(InputEvent::Submit);
        }
    }

    fn mouse_down(&mut self, event: &MouseDownEvent, window: &mut Window, cx: &mut Context<Self>) {
        let Some(index) = self.layout.as_ref().map(|l| l.index_at(event.position)) else {
            return;
        };
        self.selecting = true;
        let select = event.modifiers.shift;
        self.navigate(window, cx, |buffer| buffer.move_or_select(index, select));
    }

    fn mouse_move(&mut self, event: &MouseMoveEvent, window: &mut Window, cx: &mut Context<Self>) {
        if !self.selecting {
            return;
        }
        if let Some(index) = self.layout.as_ref().map(|l| l.index_at(event.position)) {
            self.navigate(window, cx, |buffer| buffer.select_to(index));
        }
    }

    fn mouse_up(&mut self, _: &MouseUpEvent, _: &mut Window, _: &mut Context<Self>) {
        self.selecting = false;
    }
}

impl EntityInputHandler for TextInputState {
    fn text_for_range(
        &mut self,
        range_utf16: Range<usize>,
        adjusted_range: &mut Option<Range<usize>>,
        _: &mut Window,
        _: &mut Context<Self>,
    ) -> Option<String> {
        let range = self.buffer.range_from_utf16(&range_utf16);
        adjusted_range.replace(self.buffer.range_to_utf16(&range));
        Some(self.buffer.text()[range].to_string())
    }

    fn selected_text_range(
        &mut self,
        _: bool,
        _: &mut Window,
        _: &mut Context<Self>,
    ) -> Option<UTF16Selection> {
        Some(UTF16Selection {
            range: self.buffer.range_to_utf16(&self.buffer.selection()),
            reversed: self.buffer.is_reversed(),
        })
    }

    fn marked_text_range(&self, _: &mut Window, _: &mut Context<Self>) -> Option<Range<usize>> {
        self.buffer
            .marked()
            .map(|range| self.buffer.range_to_utf16(&range))
    }

    fn unmark_text(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        self.edit(window, cx, TextBuffer::unmark);
    }

    fn replace_text_in_range(
        &mut self,
        range_utf16: Option<Range<usize>>,
        text: &str,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        self.edit(window, cx, |buffer| buffer.replace(range_utf16, text));
    }

    fn replace_and_mark_text_in_range(
        &mut self,
        range_utf16: Option<Range<usize>>,
        new_text: &str,
        new_selected_range: Option<Range<usize>>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        self.edit(window, cx, |buffer| {
            buffer.replace_and_mark(range_utf16, new_text, new_selected_range)
        });
    }

    fn bounds_for_range(
        &mut self,
        range_utf16: Range<usize>,
        _: Bounds<Pixels>,
        _: &mut Window,
        _: &mut Context<Self>,
    ) -> Option<Bounds<Pixels>> {
        let range = self.buffer.range_from_utf16(&range_utf16);
        self.layout.as_ref().map(|l| l.range_bounds(range))
    }

    fn character_index_for_point(
        &mut self,
        point: Point<Pixels>,
        _: &mut Window,
        _: &mut Context<Self>,
    ) -> Option<usize> {
        let index = self.layout.as_ref()?.index_at(point);
        Some(self.buffer.offset_to_utf16(index))
    }

    fn set_selected_text_range(
        &mut self,
        range_utf16: Range<usize>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        self.navigate(window, cx, |buffer| buffer.set_selection_utf16(range_utf16));
    }

    fn text_length_utf16(&mut self, _: &mut Window, _: &mut Context<Self>) -> Option<usize> {
        Some(self.buffer.offset_to_utf16(self.buffer.text().len()))
    }

    fn accepts_text_input(&self, _: &mut Window, _: &mut Context<Self>) -> bool {
        !self.disabled
    }
}

/// 単一行の入力欄。
#[derive(IntoElement)]
pub struct TextInput {
    state: Entity<TextInputState>,
    error: bool,
}

impl TextInput {
    pub fn new(state: &Entity<TextInputState>) -> Self {
        Self {
            state: state.clone(),
            error: false,
        }
    }

    /// エラーの枠線にする。
    pub fn error(mut self, error: bool) -> Self {
        self.error = error;
        self
    }
}

impl RenderOnce for TextInput {
    fn render(self, window: &mut Window, cx: &mut App) -> impl IntoElement {
        render_field(self.state, self.error, 1, window, cx)
    }
}

/// 複数行の入力欄。`TextInputState::multiline` の状態を渡す。
#[derive(IntoElement)]
pub struct TextArea {
    state: Entity<TextInputState>,
    error: bool,
    rows: usize,
}

impl TextArea {
    pub fn new(state: &Entity<TextInputState>) -> Self {
        Self {
            state: state.clone(),
            error: false,
            rows: 3,
        }
    }

    pub fn error(mut self, error: bool) -> Self {
        self.error = error;
        self
    }

    /// 表示する行数。
    pub fn rows(mut self, rows: usize) -> Self {
        self.rows = rows.max(1);
        self
    }
}

impl RenderOnce for TextArea {
    fn render(self, window: &mut Window, cx: &mut App) -> impl IntoElement {
        render_field(self.state, self.error, self.rows, window, cx)
    }
}

fn render_field(
    state: Entity<TextInputState>,
    error: bool,
    rows: usize,
    window: &mut Window,
    cx: &mut App,
) -> impl IntoElement {
    let theme = FluentTheme::global(cx);
    let t = theme.tokens;
    let font_family = theme.font_family.clone();
    let (focus_handle, disabled) = {
        let state = state.read(cx);
        (state.focus_handle.clone(), state.disabled)
    };
    let border = if disabled {
        t.color_neutral_stroke_disabled
    } else if error {
        t.color_status_danger_border_2
    } else {
        t.color_neutral_stroke_1
    };
    let underline = if error {
        t.color_status_danger_border_2
    } else if focus_handle.is_focused(window) {
        t.color_compound_brand_stroke
    } else {
        t.color_neutral_stroke_accessible
    };

    macro_rules! listen {
        ($method:ident) => {
            window.listener_for(&state, TextInputState::$method)
        };
    }

    div()
        .id(("fluent-input", state.entity_id()))
        .key_context(CONTEXT)
        .w_full()
        .px(pixels(t.spacing_horizontal_m_nudge))
        .py(pixels(t.spacing_vertical_s_nudge - 1.))
        .rounded(pixels(t.border_radius_medium))
        .border_1()
        .border_color(color(border))
        .bg(color(t.color_neutral_background_1))
        .font_family(font_family)
        .text_size(pixels(t.font_size_base_300))
        .line_height(pixels(t.line_height_base_300))
        .text_color(color(t.color_neutral_foreground_1))
        .map(|this| {
            if disabled {
                return this
                    .bg(color(t.color_neutral_background_disabled))
                    .text_color(color(t.color_neutral_foreground_disabled))
                    .cursor_not_allowed();
            }
            this.track_focus(&focus_handle)
                .border_b_2()
                .border_color(color(border))
                .when(!error, |this| {
                    this.focus(|style| style.border_color(color(underline)))
                })
                .cursor(CursorStyle::IBeam)
                .on_action(listen!(backspace))
                .on_action(listen!(delete))
                .on_action(listen!(left))
                .on_action(listen!(right))
                .on_action(listen!(select_left))
                .on_action(listen!(select_right))
                .on_action(listen!(select_all))
                .on_action(listen!(home))
                .on_action(listen!(end))
                .on_action(listen!(select_home))
                .on_action(listen!(select_end))
                .on_action(listen!(copy))
                .on_action(listen!(cut))
                .on_action(listen!(paste_clipboard))
                .on_action(listen!(enter))
                .on_action(listen!(submit))
                // 単一行では上下キーを親へ渡す。
                .when(rows > 1, |this| {
                    this.on_action(listen!(up))
                        .on_action(listen!(down))
                        .on_action(listen!(select_up))
                        .on_action(listen!(select_down))
                })
                .on_action(|_: &FocusNext, window, cx| window.focus_next(cx))
                .on_action(|_: &FocusPrevious, window, cx| window.focus_prev(cx))
                .on_mouse_down(MouseButton::Left, listen!(mouse_down))
                .on_mouse_up(MouseButton::Left, listen!(mouse_up))
                .on_mouse_up_out(MouseButton::Left, listen!(mouse_up))
                .on_mouse_move(listen!(mouse_move))
        })
        .child(TextElement { state, rows })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::{init_theme, render};
    use gpui::{TestAppContext, VisualTestContext};
    use std::{cell::RefCell, rc::Rc};

    type Events = Rc<RefCell<Vec<InputEvent>>>;

    fn setup(
        cx: &mut TestAppContext,
        multiline: bool,
    ) -> (Entity<TextInputState>, Events, &mut VisualTestContext) {
        init_theme(cx);
        let state = cx.update(|cx| {
            cx.new(|cx| {
                if multiline {
                    TextInputState::multiline(cx)
                } else {
                    TextInputState::new(cx).placeholder("名称を入力")
                }
            })
        });
        let events: Events = Events::default();
        let sink = events.clone();
        cx.update(|cx| {
            cx.subscribe(&state, move |_, event: &InputEvent, _| {
                sink.borrow_mut().push(event.clone());
            })
            .detach();
        });
        let view = state.clone();
        let cx = render(cx, move |_, _| {
            div()
                .w(px(300.))
                .child(if multiline {
                    TextArea::new(&view).rows(4).into_any_element()
                } else {
                    TextInput::new(&view).into_any_element()
                })
                .into_any_element()
        });
        cx.update(|window, cx| window.focus(&state.focus_handle(cx), cx));
        cx.run_until_parked();
        (state, events, cx)
    }

    fn value(state: &Entity<TextInputState>, cx: &mut VisualTestContext) -> String {
        state.read_with(cx, |state, _| state.value().to_string())
    }

    fn changes(events: &Events) -> Vec<String> {
        events
            .borrow()
            .iter()
            .filter_map(|event| match event {
                InputEvent::Change(value) => Some(value.clone()),
                InputEvent::Submit => None,
            })
            .collect()
    }

    /// `mod-` を実行環境の修飾キーに置き換えて打鍵する。
    fn keystrokes(keys: &str, cx: &mut VisualTestContext) {
        cx.simulate_keystrokes(&keys.replace("mod-", modifier!()));
    }

    mod キー操作 {
        use super::*;

        #[gpui::test]
        fn 入力すると内容が変わり_change_を通知する(cx: &mut TestAppContext) {
            let (state, events, cx) = setup(cx, false);
            cx.simulate_input("ab");
            assert_eq!(value(&state, cx), "ab");
            assert_eq!(changes(&events), ["a", "ab"]);
        }

        #[gpui::test]
        fn 移動と削除のキーが効く(cx: &mut TestAppContext) {
            let (state, _, cx) = setup(cx, false);
            cx.simulate_input("abcd");
            cx.simulate_keystrokes("home delete end backspace left shift-left backspace");
            assert_eq!(value(&state, cx), "c");
        }

        #[gpui::test]
        fn 全選択して切り取り貼り付けできる(cx: &mut TestAppContext) {
            let (state, _, cx) = setup(cx, false);
            cx.simulate_input("abc");
            keystrokes("mod-a mod-x", cx);
            assert_eq!(value(&state, cx), "");
            keystrokes("mod-v mod-v", cx);
            assert_eq!(value(&state, cx), "abcabc");
        }

        #[gpui::test]
        fn コピーは内容を変えずにクリップボードへ書く(
            cx: &mut TestAppContext,
        ) {
            let (state, _, cx) = setup(cx, false);
            cx.simulate_input("写し");
            keystrokes("mod-a mod-c", cx);
            assert_eq!(value(&state, cx), "写し");
            let copied = cx.read_from_clipboard().and_then(|item| item.text());
            assert_eq!(copied.as_deref(), Some("写し"));
        }

        #[gpui::test]
        fn 単一行の_enter_は_submit_を通知する(cx: &mut TestAppContext) {
            let (state, events, cx) = setup(cx, false);
            cx.simulate_keystrokes("enter");
            assert_eq!(*events.borrow(), [InputEvent::Submit]);
            assert_eq!(value(&state, cx), "");
        }

        #[gpui::test]
        fn 複数行の_enter_は改行し_cmd_enter_で送信する(cx: &mut TestAppContext) {
            let (state, events, cx) = setup(cx, true);
            cx.simulate_input("a");
            cx.simulate_keystrokes("enter");
            cx.simulate_input("b");
            assert_eq!(value(&state, cx), "a\nb");
            keystrokes("mod-enter", cx);
            assert_eq!(events.borrow().last(), Some(&InputEvent::Submit));
        }

        #[gpui::test]
        fn 複数行では上下キーで行を移動する(cx: &mut TestAppContext) {
            let (state, _, cx) = setup(cx, true);
            cx.simulate_input("ab");
            cx.simulate_keystrokes("enter");
            cx.simulate_input("cd");
            cx.run_until_parked();
            cx.simulate_keystrokes("up");
            cx.simulate_input("X");
            assert_eq!(value(&state, cx), "abX\ncd");
        }
    }

    mod 日本語の_ime {
        use super::*;

        #[gpui::test]
        fn 変換中は通知せず確定で一度だけ通知する(cx: &mut TestAppContext) {
            let (state, events, cx) = setup(cx, false);
            state.update_in(cx, |state, window, cx| {
                state.replace_and_mark_text_in_range(None, "にほん", Some(3..3), window, cx);
                assert_eq!(state.marked_text_range(window, cx), Some(0..3));
                state.replace_and_mark_text_in_range(None, "日本", Some(2..2), window, cx);
            });
            assert!(changes(&events).is_empty());
            state.update_in(cx, |state, window, cx| {
                state.replace_text_in_range(None, "日本", window, cx);
                assert_eq!(state.marked_text_range(window, cx), None);
            });
            assert_eq!(changes(&events), ["日本"]);
        }

        #[gpui::test]
        fn unmark_で確定すると通知する(cx: &mut TestAppContext) {
            let (state, events, cx) = setup(cx, false);
            state.update_in(cx, |state, window, cx| {
                state.replace_and_mark_text_in_range(None, "かな", None, window, cx);
                state.unmark_text(window, cx);
            });
            assert_eq!(changes(&events), ["かな"]);
        }

        #[gpui::test]
        fn 取り消すと内容は変わらず通知しない(cx: &mut TestAppContext) {
            let (state, events, cx) = setup(cx, false);
            state.update_in(cx, |state, window, cx| {
                state.replace_and_mark_text_in_range(None, "あ", None, window, cx);
                state.replace_and_mark_text_in_range(None, "", None, window, cx);
                assert_eq!(state.marked_text_range(window, cx), None);
            });
            assert_eq!(value(&state, cx), "");
            assert!(changes(&events).is_empty());
        }

        #[gpui::test]
        fn 変換中の_enter_は送信しない(cx: &mut TestAppContext) {
            let (state, events, cx) = setup(cx, false);
            state.update_in(cx, |state, window, cx| {
                state.replace_and_mark_text_in_range(None, "へんかん", None, window, cx);
                state.submit(&Submit, window, cx);
            });
            assert!(events.borrow().is_empty());
        }

        #[gpui::test]
        fn 位置と長さは_utf16_でやり取りする(cx: &mut TestAppContext) {
            let (state, _, cx) = setup(cx, false);
            state.update_in(cx, |state, window, cx| {
                state.set_value("e🙂漢", cx);
                assert_eq!(state.text_length_utf16(window, cx), Some(4));
                state.set_selected_text_range(1..3, window, cx);
                assert_eq!(
                    state.selected_text_range(false, window, cx).unwrap().range,
                    1..3
                );
                let mut adjusted = None;
                assert_eq!(
                    state.text_for_range(1..3, &mut adjusted, window, cx),
                    Some("🙂".to_string())
                );
                assert_eq!(adjusted, Some(1..3));
            });
        }

        #[gpui::test]
        fn 描画後は候補ウィンドウの位置を返す(cx: &mut TestAppContext) {
            let (state, _, cx) = setup(cx, false);
            cx.simulate_input("候補");
            cx.run_until_parked();
            state.update_in(cx, |state, window, cx| {
                let bounds = state.bounds_for_range(0..2, Bounds::default(), window, cx);
                assert!(bounds.is_some_and(|b| b.size.height > px(0.)));
            });
        }
    }

    mod 無効状態と値の設定 {
        use super::*;

        #[gpui::test]
        fn 無効な入力は内容を変えない(cx: &mut TestAppContext) {
            let (state, events, cx) = setup(cx, false);
            state.update(cx, |state, cx| state.set_disabled(true, cx));
            state.update_in(cx, |state, window, cx| {
                state.replace_text_in_range(None, "x", window, cx);
                assert!(!state.accepts_text_input(window, cx));
            });
            assert_eq!(value(&state, cx), "");
            assert!(events.borrow().is_empty());
        }

        #[gpui::test]
        fn set_value_は通知しない(cx: &mut TestAppContext) {
            let (state, events, cx) = setup(cx, false);
            state.update(cx, |state, cx| state.set_value("初期値", cx));
            cx.run_until_parked();
            assert_eq!(value(&state, cx), "初期値");
            assert!(events.borrow().is_empty());
        }
    }
}

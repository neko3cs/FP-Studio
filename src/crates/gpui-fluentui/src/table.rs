//! 表の部品。列の幅は、見出しと本文のセルに同じ指定をしてそろえる。

use std::rc::Rc;

use gpui::{
    AnyElement, App, ClickEvent, ElementId, IntoElement, Pixels, RenderOnce, SharedString, Window,
    div, prelude::*, px,
};

use crate::theme::{FluentTheme, color, font_weight, pixels};

macro_rules! parent_element {
    ($name:ident) => {
        impl ParentElement for $name {
            fn extend(&mut self, elements: impl IntoIterator<Item = AnyElement>) {
                self.children.extend(elements);
            }
        }
    };
}

/// [`TableHeader`] と [`TableRow`] を縦に並べる。
#[derive(IntoElement, Default)]
pub struct Table {
    children: Vec<AnyElement>,
}

impl Table {
    pub fn new() -> Self {
        Self::default()
    }
}

parent_element!(Table);

impl RenderOnce for Table {
    fn render(self, _: &mut Window, cx: &mut App) -> impl IntoElement {
        let theme = FluentTheme::global(cx);
        let t = theme.tokens;
        div()
            .flex()
            .flex_col()
            .w_full()
            .font_family(theme.font_family.clone())
            .text_size(pixels(t.font_size_base_300))
            .line_height(pixels(t.line_height_base_300))
            .text_color(color(t.color_neutral_foreground_1))
            .children(self.children)
    }
}

/// 見出し行。
#[derive(IntoElement, Default)]
pub struct TableHeader {
    children: Vec<AnyElement>,
}

impl TableHeader {
    pub fn new() -> Self {
        Self::default()
    }
}

parent_element!(TableHeader);

impl RenderOnce for TableHeader {
    fn render(self, _: &mut Window, cx: &mut App) -> impl IntoElement {
        let t = FluentTheme::global(cx).tokens;
        div()
            .flex()
            .items_center()
            .w_full()
            .min_h(px(32.))
            .border_b_1()
            .border_color(color(t.color_neutral_stroke_2))
            .font_weight(font_weight(t.font_weight_semibold))
            .children(self.children)
    }
}

type RowClickHandler = Rc<dyn Fn(&ClickEvent, &mut Window, &mut App)>;

/// 本文の行。
#[derive(IntoElement)]
pub struct TableRow {
    id: ElementId,
    selected: bool,
    on_click: Option<RowClickHandler>,
    children: Vec<AnyElement>,
}

impl TableRow {
    pub fn new(id: impl Into<ElementId>) -> Self {
        Self {
            id: id.into(),
            selected: false,
            on_click: None,
            children: Vec::new(),
        }
    }

    pub fn selected(mut self, selected: bool) -> Self {
        self.selected = selected;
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

parent_element!(TableRow);

impl RenderOnce for TableRow {
    fn render(self, _: &mut Window, cx: &mut App) -> impl IntoElement {
        let t = FluentTheme::global(cx).tokens;
        let hover = color(t.color_subtle_background_hover);
        let selector = self.id.to_string();
        div()
            .id(self.id)
            .debug_selector(move || selector)
            .flex()
            .items_center()
            .w_full()
            .min_h(px(44.))
            .border_b_1()
            .border_color(color(t.color_neutral_stroke_2))
            .when(self.selected, |this| {
                this.bg(color(t.color_subtle_background_selected))
            })
            .hover(|style| style.bg(hover))
            .when_some(self.on_click, |this, handler| {
                this.cursor_pointer()
                    .on_click(move |event, window, cx| handler(event, window, cx))
            })
            .children(self.children)
    }
}

/// 幅を指定したセルは固定幅、指定しないセルは残りを等分する。
fn cell(width: Option<Pixels>, padding: Pixels) -> gpui::Div {
    let cell = div().flex().items_center().min_w_0().px(padding);
    match width {
        Some(width) => cell.flex_none().w(width),
        None => cell.flex_1(),
    }
}

/// 見出しのセル。
#[derive(IntoElement)]
pub struct TableHeaderCell {
    label: SharedString,
    width: Option<Pixels>,
}

impl TableHeaderCell {
    pub fn new(label: impl Into<SharedString>) -> Self {
        Self {
            label: label.into(),
            width: None,
        }
    }

    pub fn width(mut self, width: Pixels) -> Self {
        self.width = Some(width);
        self
    }
}

impl RenderOnce for TableHeaderCell {
    fn render(self, _: &mut Window, cx: &mut App) -> impl IntoElement {
        let t = FluentTheme::global(cx).tokens;
        cell(self.width, pixels(t.spacing_horizontal_s)).child(div().truncate().child(self.label))
    }
}

/// 本文のセル。
#[derive(IntoElement, Default)]
pub struct TableCell {
    width: Option<Pixels>,
    children: Vec<AnyElement>,
}

impl TableCell {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn width(mut self, width: Pixels) -> Self {
        self.width = Some(width);
        self
    }
}

parent_element!(TableCell);

impl RenderOnce for TableCell {
    fn render(self, _: &mut Window, cx: &mut App) -> impl IntoElement {
        let t = FluentTheme::global(cx).tokens;
        cell(self.width, pixels(t.spacing_horizontal_s)).children(self.children)
    }
}

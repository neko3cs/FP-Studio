//! 本文・選択範囲・カーソルの描画と、IME への入力ハンドラ登録。

use std::ops::Range;

use gpui::{
    App, Bounds, Element, ElementId, ElementInputHandler, Entity, GlobalElementId,
    InspectorElementId, LayoutId, PaintQuad, Pixels, Point, Style, TextAlign, TextRun,
    UnderlineStyle, Window, WrappedLine, fill, point, px, relative, size,
};

use super::TextInputState;
use crate::theme::{FluentTheme, color};

/// 直近に描画した行の配置。マウス操作と IME の候補ウィンドウの位置決めに使う。
pub(crate) struct TextLayout {
    /// 改行で区切った行と、その先頭のバイト位置。
    lines: Vec<(usize, WrappedLine)>,
    pub line_height: Pixels,
    pub bounds: Bounds<Pixels>,
    pub scroll: Point<Pixels>,
}

impl TextLayout {
    /// バイト位置の左上座標（スクロール前の本文座標）。
    pub fn position(&self, index: usize) -> Point<Pixels> {
        let mut top = px(0.);
        for (start, line) in &self.lines {
            if index <= start + line.len() {
                let local = line
                    .position_for_index(index.saturating_sub(*start), self.line_height)
                    .unwrap_or_default();
                return point(local.x, local.y + top);
            }
            top += line.size(self.line_height).height;
        }
        point(px(0.), top)
    }

    /// ウィンドウ座標に最も近いバイト位置。
    pub fn index_at(&self, position: Point<Pixels>) -> usize {
        let local = position - self.bounds.origin + self.scroll;
        if local.y < px(0.) {
            return 0;
        }
        let mut top = px(0.);
        for (start, line) in &self.lines {
            let height = line.size(self.line_height).height;
            if local.y < top + height {
                let (Ok(index) | Err(index)) = line
                    .closest_index_for_position(point(local.x, local.y - top), self.line_height);
                return start + index;
            }
            top += height;
        }
        self.lines
            .last()
            .map_or(0, |(start, line)| start + line.len())
    }

    /// 範囲の先頭行を囲むウィンドウ座標の矩形。
    pub fn range_bounds(&self, range: Range<usize>) -> Bounds<Pixels> {
        let origin = self.bounds.origin - self.scroll;
        let start = self.position(range.start);
        let end = self.position(range.end);
        let end_x = if end.y == start.y {
            end.x
        } else {
            self.bounds.size.width
        };
        Bounds::from_corners(
            origin + start,
            origin + point(end_x, start.y + self.line_height),
        )
    }

    /// 選択範囲を覆う矩形（行ごと）。
    fn selection_quads(&self, range: Range<usize>, fill_color: gpui::Hsla) -> Vec<PaintQuad> {
        let origin = self.bounds.origin - self.scroll;
        let start = self.position(range.start);
        let end = self.position(range.end);
        let width = self.bounds.size.width;
        let mut quads = Vec::new();
        let mut top = start.y;
        while top <= end.y {
            let left = if top == start.y { start.x } else { px(0.) };
            let right = if top == end.y {
                end.x
            } else {
                width + self.scroll.x
            };
            quads.push(fill(
                Bounds::from_corners(
                    origin + point(left, top),
                    origin + point(right, top + self.line_height),
                ),
                fill_color,
            ));
            top += self.line_height;
        }
        quads
    }
}

/// カーソルが表示範囲に入るようにスクロール量を調整する。
fn scroll_into_view(scroll: Pixels, cursor: Pixels, cursor_size: Pixels, view: Pixels) -> Pixels {
    if cursor < scroll {
        cursor
    } else if cursor + cursor_size > scroll + view {
        (cursor + cursor_size - view).max(px(0.))
    } else {
        scroll
    }
}

pub(crate) struct TextElement {
    pub state: Entity<TextInputState>,
    pub rows: usize,
}

pub(crate) struct PrepaintState {
    layout: Option<TextLayout>,
    selection: Vec<PaintQuad>,
    cursor: Option<PaintQuad>,
}

impl Element for TextElement {
    type RequestLayoutState = ();
    type PrepaintState = PrepaintState;

    fn id(&self) -> Option<ElementId> {
        None
    }

    fn source_location(&self) -> Option<&'static core::panic::Location<'static>> {
        None
    }

    fn request_layout(
        &mut self,
        _: Option<&GlobalElementId>,
        _: Option<&InspectorElementId>,
        window: &mut Window,
        cx: &mut App,
    ) -> (LayoutId, Self::RequestLayoutState) {
        let mut style = Style::default();
        style.size.width = relative(1.).into();
        style.size.height = (window.line_height() * self.rows as f32).into();
        (window.request_layout(style, [], cx), ())
    }

    fn prepaint(
        &mut self,
        _: Option<&GlobalElementId>,
        _: Option<&InspectorElementId>,
        bounds: Bounds<Pixels>,
        _: &mut Self::RequestLayoutState,
        window: &mut Window,
        cx: &mut App,
    ) -> Self::PrepaintState {
        let tokens = FluentTheme::global(cx).tokens;
        let state = self.state.read(cx);
        let buffer = &state.buffer;
        let style = window.text_style();
        let showing_placeholder = buffer.text().is_empty();
        let (text, text_color) = if showing_placeholder {
            (
                state.placeholder.clone(),
                color(tokens.color_neutral_foreground_4),
            )
        } else {
            (buffer.text().to_string().into(), style.color)
        };

        let run = TextRun {
            len: text.len(),
            font: style.font(),
            color: text_color,
            background_color: None,
            underline: None,
            strikethrough: None,
        };
        let runs = match buffer.marked() {
            // 変換中の範囲に下線を引く。
            Some(marked) if !showing_placeholder => vec![
                TextRun {
                    len: marked.start,
                    ..run.clone()
                },
                TextRun {
                    len: marked.len(),
                    underline: Some(UnderlineStyle {
                        color: Some(text_color),
                        thickness: px(1.),
                        wavy: false,
                    }),
                    ..run.clone()
                },
                TextRun {
                    len: text.len() - marked.end,
                    ..run
                },
            ],
            _ => vec![run],
        };

        let font_size = style.font_size.to_pixels(window.rem_size());
        let line_height = window.line_height();
        let wrap_width = buffer.is_multiline().then_some(bounds.size.width);
        let shaped = window
            .text_system()
            .shape_text(text.clone(), font_size, &runs, wrap_width, None)
            .unwrap_or_default();
        let mut start = 0;
        let lines = shaped
            .into_iter()
            .map(|line| {
                let line_start = start;
                start += line.len() + 1;
                (line_start, line)
            })
            .collect();

        let mut layout = TextLayout {
            lines,
            line_height,
            bounds,
            scroll: state.scroll,
        };
        let cursor_position = layout.position(buffer.cursor());
        let cursor_width = px(1.);
        layout.scroll = if buffer.is_multiline() {
            point(
                px(0.),
                scroll_into_view(
                    layout.scroll.y,
                    cursor_position.y,
                    line_height,
                    bounds.size.height,
                ),
            )
        } else {
            point(
                scroll_into_view(
                    layout.scroll.x,
                    cursor_position.x,
                    cursor_width,
                    bounds.size.width,
                ),
                px(0.),
            )
        };

        let selection = buffer.selection();
        let (selection, cursor) = if selection.is_empty() {
            let cursor = fill(
                Bounds::new(
                    bounds.origin - layout.scroll + cursor_position,
                    size(cursor_width, line_height),
                ),
                color(tokens.color_neutral_foreground_1),
            );
            (Vec::new(), Some(cursor))
        } else {
            let mut highlight = color(tokens.color_brand_background);
            highlight.a = 0.3;
            (layout.selection_quads(selection, highlight), None)
        };

        PrepaintState {
            layout: Some(layout),
            selection,
            cursor,
        }
    }

    fn paint(
        &mut self,
        _: Option<&GlobalElementId>,
        _: Option<&InspectorElementId>,
        bounds: Bounds<Pixels>,
        _: &mut Self::RequestLayoutState,
        prepaint: &mut Self::PrepaintState,
        window: &mut Window,
        cx: &mut App,
    ) {
        let state = self.state.read(cx);
        let focus_handle = state.focus_handle.clone();
        let disabled = state.disabled;
        if !disabled {
            window.handle_input(
                &focus_handle,
                ElementInputHandler::new(bounds, self.state.clone()),
                cx,
            );
        }
        let Some(layout) = prepaint.layout.take() else {
            return;
        };
        window.with_content_mask(Some(gpui::ContentMask { bounds }), |window| {
            for quad in prepaint.selection.drain(..) {
                window.paint_quad(quad);
            }
            let mut origin = bounds.origin - layout.scroll;
            for (_, line) in &layout.lines {
                // 描画できないグリフがあっても、ほかの行の表示は続ける。
                let _ = line.paint(
                    origin,
                    layout.line_height,
                    TextAlign::Left,
                    None,
                    window,
                    cx,
                );
                origin.y += line.size(layout.line_height).height;
            }
            if !disabled
                && focus_handle.is_focused(window)
                && let Some(cursor) = prepaint.cursor.take()
            {
                window.paint_quad(cursor);
            }
        });
        self.state.update(cx, |state, _| {
            state.scroll = layout.scroll;
            state.layout = Some(layout);
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    mod カーソルを追うスクロール {
        use super::*;

        #[test]
        fn 表示範囲内なら動かさない() {
            assert_eq!(
                scroll_into_view(px(10.), px(50.), px(1.), px(100.)),
                px(10.)
            );
        }

        #[test]
        fn 範囲より後ろならカーソルが末尾に見える位置にする() {
            assert_eq!(
                scroll_into_view(px(0.), px(150.), px(1.), px(100.)),
                px(51.)
            );
        }

        #[test]
        fn 範囲より前ならカーソル位置にする() {
            assert_eq!(
                scroll_into_view(px(80.), px(20.), px(1.), px(100.)),
                px(20.)
            );
        }
    }
}

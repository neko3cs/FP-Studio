//! 描画に依存しない編集モデル。内部の位置はすべて UTF-8 のバイト位置で、
//! IME とやり取りする位置（UTF-16）は境界で変換する。

use std::ops::Range;

use unicode_segmentation::UnicodeSegmentation;

#[derive(Debug, Default, Clone)]
pub(crate) struct TextBuffer {
    text: String,
    selection: Range<usize>,
    /// 真ならカーソルは選択範囲の先頭側にある。
    reversed: bool,
    /// IME で変換中の範囲。
    marked: Option<Range<usize>>,
    multiline: bool,
}

impl TextBuffer {
    pub fn new(multiline: bool) -> Self {
        Self {
            multiline,
            ..Self::default()
        }
    }

    pub fn text(&self) -> &str {
        &self.text
    }

    pub fn is_multiline(&self) -> bool {
        self.multiline
    }

    pub fn selection(&self) -> Range<usize> {
        self.selection.clone()
    }

    pub fn is_reversed(&self) -> bool {
        self.reversed
    }

    pub fn marked(&self) -> Option<Range<usize>> {
        self.marked.clone()
    }

    pub fn cursor(&self) -> usize {
        if self.reversed {
            self.selection.start
        } else {
            self.selection.end
        }
    }

    pub fn selected_text(&self) -> &str {
        &self.text[self.selection.clone()]
    }

    /// 内容を入れ替えてカーソルを末尾へ置く。
    pub fn set_text(&mut self, text: &str) {
        self.text = self.sanitize(text);
        self.marked = None;
        self.move_to(self.text.len());
    }

    pub fn move_to(&mut self, offset: usize) {
        let offset = self.floor_boundary(offset);
        self.selection = offset..offset;
        self.reversed = false;
    }

    /// 選択の起点を保ったままカーソルを移動する。
    pub fn select_to(&mut self, offset: usize) {
        let offset = self.floor_boundary(offset);
        let anchor = if self.reversed {
            self.selection.end
        } else {
            self.selection.start
        };
        self.reversed = offset < anchor;
        self.selection = offset.min(anchor)..offset.max(anchor);
    }

    pub fn move_or_select(&mut self, offset: usize, select: bool) {
        if select {
            self.select_to(offset);
        } else {
            self.move_to(offset);
        }
    }

    pub fn select_all(&mut self) {
        self.selection = 0..self.text.len();
        self.reversed = false;
    }

    pub fn left(&mut self, select: bool) {
        if select {
            self.select_to(self.previous_boundary(self.cursor()));
        } else if self.selection.is_empty() {
            self.move_to(self.previous_boundary(self.cursor()));
        } else {
            self.move_to(self.selection.start);
        }
    }

    pub fn right(&mut self, select: bool) {
        if select {
            self.select_to(self.next_boundary(self.cursor()));
        } else if self.selection.is_empty() {
            self.move_to(self.next_boundary(self.cursor()));
        } else {
            self.move_to(self.selection.end);
        }
    }

    /// 現在の行の先頭へ移動する。
    pub fn home(&mut self, select: bool) {
        let start = self.text[..self.cursor()]
            .rfind('\n')
            .map_or(0, |index| index + 1);
        self.move_or_select(start, select);
    }

    /// 現在の行の末尾へ移動する。
    pub fn end(&mut self, select: bool) {
        let cursor = self.cursor();
        let end = self.text[cursor..]
            .find('\n')
            .map_or(self.text.len(), |index| cursor + index);
        self.move_or_select(end, select);
    }

    pub fn backspace(&mut self) {
        if self.selection.is_empty() {
            self.select_to(self.previous_boundary(self.cursor()));
        }
        self.insert("");
    }

    pub fn delete(&mut self) {
        if self.selection.is_empty() {
            self.select_to(self.next_boundary(self.cursor()));
        }
        self.insert("");
    }

    /// 選択範囲を置き換える。
    pub fn insert(&mut self, text: &str) {
        self.replace(None, text);
    }

    /// 確定した文字列で置き換える。範囲の指定がなければ、変換中の範囲、選択範囲の順で対象にする。
    pub fn replace(&mut self, range_utf16: Option<Range<usize>>, text: &str) {
        let range = self.target_range(range_utf16);
        let text = self.sanitize(text);
        let cursor = range.start + text.len();
        self.text.replace_range(range, &text);
        self.marked = None;
        self.move_to(cursor);
    }

    /// 変換中の文字列で置き換える。`selected_utf16` は挿入する文字列の先頭からの位置。
    /// 空文字列は変換の取り消しになる。
    pub fn replace_and_mark(
        &mut self,
        range_utf16: Option<Range<usize>>,
        text: &str,
        selected_utf16: Option<Range<usize>>,
    ) {
        let range = self.target_range(range_utf16);
        let text = self.sanitize(text);
        let start = range.start;
        let end = start + text.len();
        self.text.replace_range(range, &text);
        self.marked = (!text.is_empty()).then_some(start..end);
        self.selection = selected_utf16.map_or(end..end, |selected| {
            let from = start + utf8_offset(&text, selected.start);
            let to = start + utf8_offset(&text, selected.end);
            from.min(to)..from.max(to)
        });
        self.reversed = false;
    }

    /// 変換中の文字列をそのまま確定する。
    pub fn unmark(&mut self) {
        self.marked = None;
    }

    pub fn set_selection_utf16(&mut self, range_utf16: Range<usize>) {
        self.selection = self.range_from_utf16(&range_utf16);
        self.reversed = false;
    }

    pub fn offset_to_utf16(&self, offset: usize) -> usize {
        self.text[..self.floor_boundary(offset)]
            .encode_utf16()
            .count()
    }

    pub fn offset_from_utf16(&self, offset: usize) -> usize {
        utf8_offset(&self.text, offset)
    }

    pub fn range_to_utf16(&self, range: &Range<usize>) -> Range<usize> {
        self.offset_to_utf16(range.start)..self.offset_to_utf16(range.end)
    }

    pub fn range_from_utf16(&self, range: &Range<usize>) -> Range<usize> {
        let start = self.offset_from_utf16(range.start);
        start..self.offset_from_utf16(range.end).max(start)
    }

    /// 直前の書記素クラスタの先頭。
    pub fn previous_boundary(&self, offset: usize) -> usize {
        self.text
            .grapheme_indices(true)
            .rev()
            .find_map(|(index, _)| (index < offset).then_some(index))
            .unwrap_or(0)
    }

    /// 直後の書記素クラスタの先頭。
    pub fn next_boundary(&self, offset: usize) -> usize {
        self.text
            .grapheme_indices(true)
            .find_map(|(index, _)| (index > offset).then_some(index))
            .unwrap_or(self.text.len())
    }

    fn target_range(&self, range_utf16: Option<Range<usize>>) -> Range<usize> {
        range_utf16
            .map(|range| self.range_from_utf16(&range))
            .or_else(|| self.marked.clone())
            .unwrap_or_else(|| self.selection.clone())
    }

    fn floor_boundary(&self, offset: usize) -> usize {
        self.text.floor_char_boundary(offset)
    }

    /// 改行を `\n` にそろえる。単一行では空白にする。
    fn sanitize(&self, text: &str) -> String {
        let unified = text.replace("\r\n", "\n").replace('\r', "\n");
        if self.multiline {
            unified
        } else {
            unified.replace('\n', " ")
        }
    }
}

/// UTF-16 の位置に対応するバイト位置。サロゲートペアの途中は文字の後ろに丸め、
/// 範囲外は末尾にする。
fn utf8_offset(text: &str, utf16_offset: usize) -> usize {
    let mut utf16 = 0;
    for (index, ch) in text.char_indices() {
        if utf16 >= utf16_offset {
            return index;
        }
        utf16 += ch.len_utf16();
    }
    text.len()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn buffer(text: &str) -> TextBuffer {
        let mut buffer = TextBuffer::new(false);
        buffer.set_text(text);
        buffer
    }

    mod テキストの挿入と削除 {
        use super::*;

        #[test]
        fn カーソル位置に挿入する() {
            let mut b = buffer("機能");
            b.move_to("機".len());
            b.insert("能追加の機");
            assert_eq!(b.text(), "機能追加の機能");
            assert_eq!(b.cursor(), "機能追加の機".len());
        }

        #[test]
        fn 選択範囲を置き換える() {
            let mut b = buffer("abcdef");
            b.move_to(1);
            b.select_to(4);
            b.insert("X");
            assert_eq!(b.text(), "aXef");
            assert_eq!(b.selection(), 2..2);
        }

        #[test]
        fn backspace_は直前の1文字を消す() {
            let mut b = buffer("日本語");
            b.backspace();
            assert_eq!(b.text(), "日本");
        }

        #[test]
        fn 結合した絵文字は1文字として消す() {
            let mut b = buffer("a👨‍👩‍👧");
            b.backspace();
            assert_eq!(b.text(), "a");
        }

        #[test]
        fn delete_は直後の1文字を消す() {
            let mut b = buffer("🙂あ");
            b.move_to(0);
            b.delete();
            assert_eq!(b.text(), "あ");
        }

        #[test]
        fn 端では何も消さない() {
            let mut b = buffer("ab");
            b.delete();
            b.move_to(0);
            b.backspace();
            assert_eq!(b.text(), "ab");
        }

        #[test]
        fn 単一行では改行を空白にする() {
            let mut b = buffer("");
            b.insert("a\r\nb\nc\rd");
            assert_eq!(b.text(), "a b c d");
        }

        #[test]
        fn 複数行では改行を保つ() {
            let mut b = TextBuffer::new(true);
            b.insert("a\r\nb\rc");
            assert_eq!(b.text(), "a\nb\nc");
        }
    }

    mod カーソル移動と選択 {
        use super::*;

        #[test]
        fn 左右は書記素単位で移動する() {
            let mut b = buffer("あ🇯🇵");
            b.left(false);
            assert_eq!(b.cursor(), "あ".len());
            b.left(false);
            b.left(false);
            assert_eq!(b.cursor(), 0);
            b.right(false);
            assert_eq!(b.cursor(), "あ".len());
        }

        #[test]
        fn 選択中の左右は選択の端へ移動する() {
            let mut b = buffer("abcd");
            b.move_to(1);
            b.select_to(3);
            b.left(false);
            assert_eq!(b.selection(), 1..1);
            b.select_to(3);
            b.right(false);
            assert_eq!(b.selection(), 3..3);
        }

        #[test]
        fn 起点を越えて選択すると向きが反転する() {
            let mut b = buffer("abcd");
            b.move_to(2);
            b.right(true);
            assert_eq!((b.selection(), b.is_reversed()), (2..3, false));
            b.left(true);
            b.left(true);
            assert_eq!((b.selection(), b.is_reversed()), (1..2, true));
            assert_eq!(b.cursor(), 1);
        }

        #[test]
        fn home_と_end_は現在の行の端へ移動する() {
            let mut b = TextBuffer::new(true);
            b.set_text("一行目\n二行目\n三行目");
            b.move_to("一行目\n二".len());
            b.home(false);
            assert_eq!(b.cursor(), "一行目\n".len());
            b.end(true);
            assert_eq!(b.selected_text(), "二行目");
        }

        #[test]
        fn すべて選択する() {
            let mut b = buffer("全部");
            b.select_all();
            assert_eq!(b.selected_text(), "全部");
        }

        #[test]
        fn 文字の途中の位置は文字の先頭に丸める() {
            let mut b = buffer("あい");
            b.move_to(4);
            assert_eq!(b.cursor(), 3);
        }
    }

    mod utf8_と_utf16_の変換 {
        use super::*;

        #[test]
        fn 日本語と絵文字の位置を相互に変換する() {
            // (UTF-8, UTF-16): a=(0,0) 漢=(1,1) 🙂=(4,2) b=(8,4) 末尾=(9,5)
            let b = buffer("a漢🙂b");
            for (utf8, utf16) in [(0, 0), (1, 1), (4, 2), (8, 4), (9, 5)] {
                assert_eq!(b.offset_to_utf16(utf8), utf16);
                assert_eq!(b.offset_from_utf16(utf16), utf8);
            }
        }

        #[test]
        fn サロゲートペアの途中は文字の後ろに丸める() {
            assert_eq!(buffer("🙂a").offset_from_utf16(1), 4);
        }

        #[test]
        fn 範囲外は末尾にする() {
            let b = buffer("あ");
            assert_eq!(b.offset_from_utf16(99), 3);
            assert_eq!(b.offset_to_utf16(99), 1);
        }

        #[test]
        fn utf16_の範囲を指定して置き換える() {
            let mut b = buffer("a🙂c");
            b.replace(Some(1..3), "b");
            assert_eq!(b.text(), "abc");
        }
    }

    mod ime_の変換中テキスト {
        use super::*;

        #[test]
        fn 変換中の文字列は次の入力で置き換わる() {
            let mut b = buffer("今日は");
            b.replace_and_mark(None, "は", None);
            b.replace_and_mark(None, "はれ", None);
            assert_eq!(b.text(), "今日ははれ");
            assert_eq!(b.marked(), Some("今日は".len().."今日ははれ".len()));
        }

        #[test]
        fn 確定すると変換中の範囲がなくなる() {
            let mut b = buffer("");
            b.replace_and_mark(None, "にほん", None);
            b.replace(None, "日本");
            assert_eq!(b.text(), "日本");
            assert_eq!(b.marked(), None);
            assert_eq!(b.cursor(), "日本".len());
        }

        #[test]
        fn unmark_は変換中の文字列を残して確定する() {
            let mut b = buffer("");
            b.replace_and_mark(None, "かな", None);
            b.unmark();
            b.insert("!");
            assert_eq!(b.text(), "かな!");
        }

        #[test]
        fn 空文字列で取り消すと変換前に戻る() {
            let mut b = buffer("前後");
            b.move_to("前".len());
            b.replace_and_mark(None, "ちゅう", None);
            b.replace_and_mark(None, "", Some(0..0));
            assert_eq!(b.text(), "前後");
            assert_eq!(b.marked(), None);
            assert_eq!(b.cursor(), "前".len());
        }

        #[test]
        fn 選択位置は挿入した文字列の先頭からの_utf16_位置にする() {
            let mut b = buffer("A🙂Z");
            b.replace_and_mark(Some(1..3), "é🙂", Some(1..3));
            assert_eq!(b.text(), "Aé🙂Z");
            assert_eq!(b.marked(), Some(1..7));
            assert_eq!(b.selection(), 3..7);
        }
    }
}

//! ラベルと検証結果を添えるフォーム項目。

use gpui::{AnyElement, App, IntoElement, RenderOnce, SharedString, Window, div, prelude::*};

use crate::text::{Text, TextVariant};
use crate::theme::{FluentTheme, color, pixels};

/// 入力欄をラベル、必須マーク、エラーまたはヒントで包む。
#[derive(IntoElement)]
pub struct Field {
    label: SharedString,
    required: bool,
    error: Option<SharedString>,
    hint: Option<SharedString>,
    children: Vec<AnyElement>,
}

impl Field {
    pub fn new(label: impl Into<SharedString>) -> Self {
        Self {
            label: label.into(),
            required: false,
            error: None,
            hint: None,
            children: Vec::new(),
        }
    }

    pub fn required(mut self, required: bool) -> Self {
        self.required = required;
        self
    }

    /// 検証エラー。指定している間はヒントの代わりに表示する。
    pub fn error(mut self, error: Option<impl Into<SharedString>>) -> Self {
        self.error = error.map(Into::into);
        self
    }

    pub fn hint(mut self, hint: impl Into<SharedString>) -> Self {
        self.hint = Some(hint.into());
        self
    }

    /// 入力欄の下に出す文言と、それがエラーかどうか。
    fn message(&self) -> Option<(&SharedString, bool)> {
        self.error
            .as_ref()
            .map(|error| (error, true))
            .or_else(|| self.hint.as_ref().map(|hint| (hint, false)))
    }
}

impl ParentElement for Field {
    fn extend(&mut self, elements: impl IntoIterator<Item = AnyElement>) {
        self.children.extend(elements);
    }
}

impl RenderOnce for Field {
    fn render(self, _: &mut Window, cx: &mut App) -> impl IntoElement {
        let t = FluentTheme::global(cx).tokens;
        let message = self.message().map(|(message, is_error)| {
            let foreground = if is_error {
                t.color_status_danger_foreground_1
            } else {
                t.color_neutral_foreground_3
            };
            Text::new(message.clone())
                .variant(TextVariant::Caption1)
                .color(color(foreground))
        });
        div()
            .flex()
            .flex_col()
            .gap(pixels(t.spacing_vertical_xxs))
            .child(
                div()
                    .flex()
                    .gap(pixels(t.spacing_horizontal_xs))
                    .child(Text::new(self.label))
                    .when(self.required, |this| {
                        this.child(Text::new("*").color(color(t.color_status_danger_foreground_1)))
                    }),
            )
            .children(self.children)
            .children(message)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    mod 補足の文言 {
        use super::*;

        #[test]
        fn エラーはヒントより優先する() {
            let field = Field::new("名称")
                .hint("50文字以内")
                .error(Some("必須です"));
            assert_eq!(field.message(), Some((&"必須です".into(), true)));
        }

        #[test]
        fn エラーがなければヒントを表示する() {
            let field = Field::new("名称").hint("50文字以内").error(None::<&str>);
            assert_eq!(field.message(), Some((&"50文字以内".into(), false)));
        }

        #[test]
        fn どちらもなければ何も表示しない() {
            assert_eq!(Field::new("名称").message(), None);
        }
    }
}

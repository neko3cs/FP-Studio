//! Fluent のタイポグラフィ。

use fluentui_tokens::FluentTokens;
use gpui::{App, Hsla, IntoElement, RenderOnce, SharedString, Window, div, prelude::*};

use crate::theme::{FluentTheme, color, font_weight, pixels};

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum TextVariant {
    #[default]
    Body1,
    Body1Strong,
    Body2,
    Caption1,
    Caption1Strong,
    Subtitle2,
    Title2,
    Title3,
}

/// 書体の指定。単位は px。
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct TextMetrics {
    pub size: f32,
    pub line_height: f32,
    pub weight: u16,
}

impl TextVariant {
    pub fn metrics(self, t: &FluentTokens) -> TextMetrics {
        let (size, line_height, weight) = match self {
            Self::Body1 => (
                t.font_size_base_300,
                t.line_height_base_300,
                t.font_weight_regular,
            ),
            Self::Body1Strong => (
                t.font_size_base_300,
                t.line_height_base_300,
                t.font_weight_semibold,
            ),
            Self::Body2 => (
                t.font_size_base_400,
                t.line_height_base_400,
                t.font_weight_regular,
            ),
            Self::Caption1 => (
                t.font_size_base_200,
                t.line_height_base_200,
                t.font_weight_regular,
            ),
            Self::Caption1Strong => (
                t.font_size_base_200,
                t.line_height_base_200,
                t.font_weight_semibold,
            ),
            Self::Subtitle2 => (
                t.font_size_base_400,
                t.line_height_base_400,
                t.font_weight_semibold,
            ),
            Self::Title3 => (
                t.font_size_base_600,
                t.line_height_base_600,
                t.font_weight_semibold,
            ),
            Self::Title2 => (
                t.font_size_hero_700,
                t.line_height_hero_700,
                t.font_weight_semibold,
            ),
        };
        TextMetrics {
            size,
            line_height,
            weight,
        }
    }
}

/// テーマの書体と文字色を適用したテキスト。
#[derive(IntoElement)]
pub struct Text {
    content: SharedString,
    variant: TextVariant,
    color: Option<Hsla>,
    truncate: bool,
}

impl Text {
    pub fn new(content: impl Into<SharedString>) -> Self {
        Self {
            content: content.into(),
            variant: TextVariant::default(),
            color: None,
            truncate: false,
        }
    }

    pub fn variant(mut self, variant: TextVariant) -> Self {
        self.variant = variant;
        self
    }

    /// 既定の `colorNeutralForeground1` 以外の色にする。
    pub fn color(mut self, color: Hsla) -> Self {
        self.color = Some(color);
        self
    }

    /// 1行に収まらない部分を省略記号にする。
    pub fn truncate(mut self) -> Self {
        self.truncate = true;
        self
    }
}

impl RenderOnce for Text {
    fn render(self, _: &mut Window, cx: &mut App) -> impl IntoElement {
        let theme = FluentTheme::global(cx);
        let metrics = self.variant.metrics(theme.tokens);
        let text_color = self
            .color
            .unwrap_or_else(|| color(theme.tokens.color_neutral_foreground_1));
        div()
            .font_family(theme.font_family.clone())
            .text_size(pixels(metrics.size))
            .line_height(pixels(metrics.line_height))
            .font_weight(font_weight(metrics.weight))
            .text_color(text_color)
            .when(self.truncate, |this| this.truncate())
            .child(self.content)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    mod 書体の指定 {
        use super::*;

        #[test]
        fn 本文と見出しはトークンの大きさとウェイトを使う() {
            let t = FluentTokens::web_light();
            assert_eq!(
                TextVariant::Body1.metrics(t),
                TextMetrics {
                    size: 14.,
                    line_height: 20.,
                    weight: 400
                }
            );
            assert_eq!(TextVariant::Body1Strong.metrics(t).weight, 600);
            assert_eq!(TextVariant::Caption1.metrics(t).size, 12.);
            assert_eq!(TextVariant::Subtitle2.metrics(t).size, 16.);
        }

        #[test]
        fn 見出しは_title2_が_title3_より大きい() {
            let t = FluentTokens::web_light();
            assert!(TextVariant::Title2.metrics(t).size > TextVariant::Title3.metrics(t).size);
        }
    }
}

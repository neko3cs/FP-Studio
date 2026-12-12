//! 読み込み中の表示。

use std::f32::consts::TAU;
use std::time::Duration;

use gpui::{
    Animation, AnimationExt, App, IntoElement, RenderOnce, SharedString, Window, div, prelude::*,
    px,
};

use crate::text::Text;
use crate::theme::{FluentTheme, color, pixels};

const DOTS: usize = 8;
const SIZE: f32 = 24.;
const DOT: f32 = 4.;

/// 円周上の点が順に濃くなるスピナー。
#[derive(IntoElement, Default)]
pub struct Spinner {
    label: Option<SharedString>,
}

impl Spinner {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn label(mut self, label: impl Into<SharedString>) -> Self {
        self.label = Some(label.into());
        self
    }
}

/// `progress`（0〜1）の時点での `index` 番目の点の不透明度。
fn dot_opacity(index: usize, progress: f32) -> f32 {
    let behind = (progress - index as f32 / DOTS as f32).rem_euclid(1.);
    1. - behind * 0.85
}

impl RenderOnce for Spinner {
    fn render(self, _: &mut Window, cx: &mut App) -> impl IntoElement {
        let t = FluentTheme::global(cx).tokens;
        let dot_color = color(t.color_brand_stroke_1);
        let radius = (SIZE - DOT) / 2.;
        let ring = div()
            .relative()
            .size(px(SIZE))
            .children((0..DOTS).map(|index| {
                let angle = TAU * index as f32 / DOTS as f32;
                div()
                    .absolute()
                    .left(px(radius + radius * angle.sin()))
                    .top(px(radius - radius * angle.cos()))
                    .size(px(DOT))
                    .rounded_full()
                    .bg(dot_color)
                    .with_animation(
                        ("fluent-spinner-dot", index),
                        Animation::new(Duration::from_millis(1200)).repeat(),
                        move |dot, progress| dot.opacity(dot_opacity(index, progress)),
                    )
            }));
        div()
            .flex()
            .items_center()
            .gap(pixels(t.spacing_horizontal_s))
            .child(ring)
            .children(self.label.map(Text::new))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    mod 点の濃さ {
        use super::*;

        #[test]
        fn 先頭の点が最も濃く後ろほど薄い() {
            assert_eq!(dot_opacity(2, 0.25), 1.);
            assert!(dot_opacity(1, 0.25) > dot_opacity(0, 0.25));
        }

        #[test]
        fn 不透明度は常に表示できる範囲にある() {
            for index in 0..DOTS {
                for step in 0..=20 {
                    let opacity = dot_opacity(index, step as f32 / 20.);
                    assert!((0.15..=1.).contains(&opacity), "{opacity}");
                }
            }
        }
    }
}

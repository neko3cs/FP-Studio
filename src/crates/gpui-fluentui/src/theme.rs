//! デザイントークンを GPUI の型へ変換し、アプリ全体のテーマとして保持する。

use fluentui_tokens::{FluentTokens, RgbaColor, ShadowLayer, ThemeMode, font};
use gpui::{App, BoxShadow, FontWeight, Global, Hsla, Pixels, SharedString, point, px};

/// アプリ全体で共有する Fluent テーマ。
#[derive(Debug, Clone)]
pub struct FluentTheme {
    pub mode: ThemeMode,
    pub tokens: &'static FluentTokens,
    pub font_family: SharedString,
}

impl Global for FluentTheme {}

impl FluentTheme {
    /// `is_font_available` が真を返すフォントのうち、トークンの指定順で最初のものを使う。
    pub fn new(mode: ThemeMode, is_font_available: impl Fn(&str) -> bool) -> Self {
        let tokens = FluentTokens::for_mode(mode);
        let family = font::resolve_macos_font(tokens.font_family_base, is_font_available);
        Self {
            mode,
            tokens,
            font_family: SharedString::from(family.to_string()),
        }
    }

    /// 現在のテーマ。[`init`] より前に呼ぶと panic する。
    pub fn global(cx: &App) -> &Self {
        cx.global::<Self>()
    }
}

/// テーマをグローバルに登録する。
pub fn init(cx: &mut App, mode: ThemeMode) {
    let installed = cx.text_system().all_font_names();
    let theme = FluentTheme::new(mode, |name| installed.iter().any(|font| font == name));
    cx.set_global(theme);
}

/// ライト / ダークを切り替え、全ウィンドウを再描画する。
pub fn set_mode(cx: &mut App, mode: ThemeMode) {
    let theme = cx.global_mut::<FluentTheme>();
    theme.mode = mode;
    theme.tokens = FluentTokens::for_mode(mode);
    cx.refresh_windows();
}

/// トークンの色を GPUI の色にする。
pub fn color(value: RgbaColor) -> Hsla {
    gpui::rgba(value.to_u32()).into()
}

/// トークンの長さ（px）を GPUI の長さにする。
pub fn pixels(value: f32) -> Pixels {
    px(value)
}

/// トークンの影（2層）を GPUI の影にする。
pub fn box_shadow(layers: [ShadowLayer; 2]) -> Vec<BoxShadow> {
    layers
        .into_iter()
        .map(|layer| BoxShadow {
            color: color(layer.color),
            offset: point(px(layer.offset_x), px(layer.offset_y)),
            blur_radius: px(layer.blur),
            spread_radius: px(0.),
            inset: false,
        })
        .collect()
}

/// トークンのフォントウェイト（100〜900）を GPUI の値にする。
pub fn font_weight(value: u16) -> FontWeight {
    FontWeight(f32::from(value))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::init_theme;
    use gpui::{Rgba, TestAppContext};

    mod トークンの変換 {
        use super::*;

        #[test]
        fn 色は成分とアルファを保って変換する() {
            let converted = Rgba::from(color(RgbaColor::new(15, 108, 189, 128)));
            for (actual, expected) in [
                (converted.r, 15.),
                (converted.g, 108.),
                (converted.b, 189.),
                (converted.a, 128.),
            ] {
                assert!(
                    (actual - expected / 255.).abs() < 0.005,
                    "{actual} {expected}"
                );
            }
        }

        #[test]
        fn 透明色は不可視になる() {
            assert_eq!(color(RgbaColor::TRANSPARENT).a, 0.);
        }

        #[test]
        fn 影は2層のオフセットとぼかしと色を引き継ぐ() {
            let layers = FluentTokens::web_light().shadow_16;
            let shadows = box_shadow(layers);
            assert_eq!(shadows.len(), 2);
            for (shadow, layer) in shadows.iter().zip(layers) {
                assert_eq!(shadow.offset, point(px(layer.offset_x), px(layer.offset_y)));
                assert_eq!(shadow.blur_radius, px(layer.blur));
                assert_eq!(shadow.color, color(layer.color));
                assert!(!shadow.inset);
            }
        }

        #[test]
        fn 長さとフォントウェイトを変換する() {
            assert_eq!(pixels(12.), px(12.));
            assert_eq!(font_weight(600), FontWeight::SEMIBOLD);
        }
    }

    mod フォントの解決 {
        use super::*;

        #[test]
        fn 指定フォントが無ければシステムフォントを使う() {
            let theme = FluentTheme::new(ThemeMode::Light, |_| false);
            assert_eq!(theme.font_family.as_ref(), font::MACOS_SYSTEM_FONT);
        }

        #[test]
        fn 指定フォントがあれば使う() {
            let theme = FluentTheme::new(ThemeMode::Light, |name| name == "Segoe UI");
            assert_eq!(theme.font_family.as_ref(), "Segoe UI");
        }
    }

    mod ライトとダークの切り替え {
        use super::*;

        #[gpui::test]
        fn 初期化したモードのトークンを持つ(cx: &mut TestAppContext) {
            init_theme(cx);
            cx.update(|cx| {
                let theme = FluentTheme::global(cx);
                assert_eq!(theme.mode, ThemeMode::Light);
                assert_eq!(theme.tokens, FluentTokens::web_light());
            });
        }

        #[gpui::test]
        fn set_mode_でトークンが切り替わりフォントは保たれる(
            cx: &mut TestAppContext,
        ) {
            init_theme(cx);
            cx.update(|cx| {
                let family = FluentTheme::global(cx).font_family.clone();
                set_mode(cx, ThemeMode::Dark);
                assert_eq!(FluentTheme::global(cx).mode, ThemeMode::Dark);
                assert_eq!(FluentTheme::global(cx).tokens, FluentTokens::web_dark());
                assert_eq!(FluentTheme::global(cx).font_family, family);

                set_mode(cx, ThemeMode::Light);
                assert_eq!(FluentTheme::global(cx).tokens, FluentTokens::web_light());
            });
        }
    }
}

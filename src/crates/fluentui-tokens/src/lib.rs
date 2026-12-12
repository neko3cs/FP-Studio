//! Fluent UI（`webLightTheme` / `webDarkTheme`）のデザイントークン。描画ライブラリに依存しない。

mod color;
pub mod font;
#[rustfmt::skip]
mod generated;

pub use color::{ParseColorError, RgbaColor};
pub use generated::FluentTokens;

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Hash)]
pub enum ThemeMode {
    #[default]
    Light,
    Dark,
}

/// CSS の `box-shadow` 1層分。単位は px。
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct ShadowLayer {
    pub offset_x: f32,
    pub offset_y: f32,
    pub blur: f32,
    pub color: RgbaColor,
}

impl FluentTokens {
    pub fn web_light() -> &'static Self {
        &generated::WEB_LIGHT
    }

    pub fn web_dark() -> &'static Self {
        &generated::WEB_DARK
    }

    pub fn for_mode(mode: ThemeMode) -> &'static Self {
        match mode {
            ThemeMode::Light => Self::web_light(),
            ThemeMode::Dark => Self::web_dark(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn themes() -> [&'static FluentTokens; 2] {
        [FluentTokens::web_light(), FluentTokens::web_dark()]
    }

    mod テーマの選択 {
        use super::*;

        #[test]
        fn モードに対応するテーマを返す() {
            assert_eq!(
                FluentTokens::for_mode(ThemeMode::Light),
                FluentTokens::web_light()
            );
            assert_eq!(
                FluentTokens::for_mode(ThemeMode::Dark),
                FluentTokens::web_dark()
            );
        }

        #[test]
        fn ライトとダークの代表色は_fluent_の値と一致する() {
            let [light, dark] = themes();
            assert_eq!(light.color_neutral_background_1.to_hex(), "#ffffff");
            assert_eq!(dark.color_neutral_background_1.to_hex(), "#292929");
            assert_eq!(light.color_neutral_foreground_1.to_hex(), "#242424");
            assert_eq!(dark.color_neutral_foreground_1.to_hex(), "#ffffff");
            assert_eq!(light.color_brand_background.to_hex(), "#0f6cbd");
            assert_eq!(dark.color_brand_background.to_hex(), "#115ea3");
        }
    }

    mod 主要トークンの妥当性 {
        use super::*;

        #[test]
        fn 文字と枠線と状態の色は不可視でない() {
            for t in themes() {
                for color in [
                    t.color_neutral_background_1,
                    t.color_neutral_background_2,
                    t.color_neutral_background_3,
                    t.color_neutral_background_4,
                    t.color_neutral_background_5,
                    t.color_neutral_background_6,
                    t.color_neutral_background_1_hover,
                    t.color_neutral_background_1_pressed,
                    t.color_neutral_background_1_selected,
                    t.color_subtle_background_hover,
                    t.color_subtle_background_pressed,
                    t.color_subtle_background_selected,
                    t.color_brand_background,
                    t.color_brand_background_hover,
                    t.color_brand_background_pressed,
                    t.color_status_danger_background_1,
                    t.color_status_warning_background_1,
                    t.color_status_success_background_1,
                    t.color_neutral_foreground_1,
                    t.color_neutral_foreground_2,
                    t.color_neutral_foreground_3,
                    t.color_neutral_foreground_4,
                    t.color_neutral_foreground_disabled,
                    t.color_neutral_foreground_on_brand,
                    t.color_brand_foreground_1,
                    t.color_status_danger_foreground_1,
                    t.color_status_warning_foreground_1,
                    t.color_status_success_foreground_1,
                    t.color_neutral_stroke_1,
                    t.color_neutral_stroke_2,
                    t.color_neutral_stroke_accessible,
                    t.color_neutral_stroke_disabled,
                    t.color_stroke_focus_2,
                    t.color_brand_stroke_1,
                    t.color_status_danger_border_1,
                ] {
                    assert_eq!(color.a, 255, "{color:?}");
                }
                assert_eq!(t.color_subtle_background, RgbaColor::TRANSPARENT);
            }
        }

        #[test]
        fn 文字サイズと行の高さは段階順に大きくなる() {
            for t in themes() {
                let sizes = [
                    t.font_size_base_100,
                    t.font_size_base_200,
                    t.font_size_base_300,
                    t.font_size_base_400,
                    t.font_size_base_500,
                    t.font_size_base_600,
                ];
                let heights = [
                    t.line_height_base_100,
                    t.line_height_base_200,
                    t.line_height_base_300,
                    t.line_height_base_400,
                    t.line_height_base_500,
                    t.line_height_base_600,
                ];
                assert!(sizes.is_sorted_by(|a, b| a < b));
                assert!(heights.is_sorted_by(|a, b| a < b));
                assert!(
                    sizes
                        .iter()
                        .zip(heights)
                        .all(|(size, height)| *size < height)
                );
                assert_eq!(
                    [
                        t.font_weight_regular,
                        t.font_weight_medium,
                        t.font_weight_semibold,
                        t.font_weight_bold
                    ],
                    [400, 500, 600, 700]
                );
                assert!(t.font_family_base.contains("Segoe UI"));
            }
        }

        #[test]
        fn 余白と角丸は段階順に大きくなる() {
            for t in themes() {
                for spacing in [
                    [
                        t.spacing_horizontal_none,
                        t.spacing_horizontal_xxs,
                        t.spacing_horizontal_s,
                        t.spacing_horizontal_m,
                        t.spacing_horizontal_xxxl,
                    ],
                    [
                        t.spacing_vertical_none,
                        t.spacing_vertical_xxs,
                        t.spacing_vertical_s,
                        t.spacing_vertical_m,
                        t.spacing_vertical_xxxl,
                    ],
                ] {
                    assert!(spacing.is_sorted_by(|a, b| a < b));
                }
                assert!(
                    [
                        t.border_radius_none,
                        t.border_radius_small,
                        t.border_radius_medium,
                        t.border_radius_large,
                        t.border_radius_x_large,
                        t.border_radius_circular,
                    ]
                    .is_sorted_by(|a, b| a < b)
                );
            }
        }

        #[test]
        fn 影は段階順にぼかしが大きくなる() {
            for t in themes() {
                let shadows = [
                    t.shadow_2,
                    t.shadow_4,
                    t.shadow_8,
                    t.shadow_16,
                    t.shadow_28,
                    t.shadow_64,
                ];
                assert!(shadows.is_sorted_by(|a, b| a[1].blur < b[1].blur));
                assert!(shadows.iter().flatten().all(|layer| layer.color.a > 0));
            }
        }

        #[test]
        fn モーションの時間と曲線を持つ() {
            let t = FluentTokens::web_light();
            assert!(t.duration_faster < t.duration_normal);
            assert_eq!(t.curve_easy_ease, [0.33, 0.0, 0.67, 1.0]);
        }
    }
}

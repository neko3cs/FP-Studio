//! フォームの入力値に対する判定。画面の部品に依存しない。

use fp_studio_core::domain::fp::{
    AnalyzeOptions, FunctionPointAnalysis, FunctionType, StudioSettings, analyze_function_point,
    parse_number,
};

pub fn format_productivity(value: f64) -> String {
    format!("{value:.2}")
}

/// 正の数で、保存済みの表示 `baseline` から変わっているときだけ保存できる。
pub fn can_submit_productivity(value: &str, baseline: &str) -> bool {
    let parsed = parse_number(value);
    parsed.is_finite() && parsed > 0.0 && value != baseline
}

/// DET が1以上の整数、参照数が0以上の整数のときだけ算出する。
pub fn preview(
    function_type: FunctionType,
    det: &str,
    reference_count: &str,
    settings: &StudioSettings,
) -> Option<FunctionPointAnalysis> {
    let det = parse_number(det);
    let reference_count = parse_number(reference_count);
    let is_integer = |value: f64, minimum: f64| value.fract() == 0.0 && value >= minimum;
    (is_integer(det, 1.0) && is_integer(reference_count, 0.0)).then(|| {
        analyze_function_point(
            function_type,
            det,
            reference_count,
            AnalyzeOptions::from(settings),
        )
    })
}

#[cfg(test)]
mod tests {
    use fp_studio_core::domain::fp::ComplexityLevel;

    use super::*;

    mod 生産性の保存可否 {
        use super::*;

        #[test]
        fn 現在値から変えた正の数だけ保存できる() {
            assert!(can_submit_productivity("2", "1.25"));
            assert!(!can_submit_productivity("1.25", "1.25"));
            for invalid in ["", "0", "-1", "abc", "Infinity"] {
                assert!(!can_submit_productivity(invalid, "1.25"), "{invalid}");
            }
        }

        #[test]
        fn 表示は小数第2位までにする() {
            assert_eq!(format_productivity(1.0), "1.00");
            assert_eq!(format_productivity(1.255), "1.25");
        }
    }

    mod 入力中のプレビュー {
        use super::*;

        fn analyze(det: &str, reference_count: &str) -> Option<(ComplexityLevel, f64)> {
            preview(
                FunctionType::EI,
                det,
                reference_count,
                &StudioSettings::default(),
            )
            .map(|analysis| (analysis.difficulty, analysis.function_points))
        }

        #[test]
        fn 有効な入力から難易度と_fp_を算出する() {
            assert_eq!(analyze("4", "1"), Some((ComplexityLevel::Low, 3.0)));
            assert_eq!(analyze("16", "3"), Some((ComplexityLevel::High, 6.0)));
        }

        #[test]
        fn det_は1以上_参照数は0以上の整数でなければ算出しない() {
            for (det, reference_count) in [
                ("0", "1"),
                ("1.5", "1"),
                ("", "1"),
                ("4", "-1"),
                ("4", "0.5"),
                ("4", "x"),
            ] {
                assert_eq!(
                    analyze(det, reference_count),
                    None,
                    "{det} {reference_count}"
                );
            }
            assert!(analyze("1", "0").is_some());
        }
    }
}

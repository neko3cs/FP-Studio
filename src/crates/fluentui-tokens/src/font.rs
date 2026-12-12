//! CSS の `font-family` 指定を、ネイティブ描画で使うフォント名へ解決する。

/// GPUI が macOS のシステムフォントとして解釈する名前。
pub const MACOS_SYSTEM_FONT: &str = ".SystemUIFont";

/// CSS のフォント指定を、引用符を外した名前の並びにする。
pub fn font_stack(css: &str) -> Vec<&str> {
    css.split(',')
        .map(|name| name.trim().trim_matches(['\'', '"']))
        .filter(|name| !name.is_empty())
        .collect()
}

/// macOS で試す順のフォント名。CSS 専用のキーワードはシステムフォント名へ置き換え、
/// 総称ファミリーは除く。末尾には必ずシステムフォントがある。
pub fn macos_font_candidates(css: &str) -> Vec<&str> {
    let mut candidates: Vec<&str> = Vec::new();
    for name in font_stack(css).into_iter().chain([MACOS_SYSTEM_FONT]) {
        let name = match name {
            "-apple-system" | "BlinkMacSystemFont" => MACOS_SYSTEM_FONT,
            "serif" | "sans-serif" | "monospace" => continue,
            other => other,
        };
        if !candidates.contains(&name) {
            candidates.push(name);
        }
    }
    candidates
}

/// 候補のうち最初に使えるものを返す。どれも使えなければシステムフォント。
pub fn resolve_macos_font(css: &str, is_available: impl Fn(&str) -> bool) -> &str {
    macos_font_candidates(css)
        .into_iter()
        .find(|name| *name == MACOS_SYSTEM_FONT || is_available(name))
        .unwrap_or(MACOS_SYSTEM_FONT)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::FluentTokens;

    mod macos_のフォントフォールバック {
        use super::*;

        #[test]
        fn segoe_ui_が無ければシステムフォントを使う() {
            let css = FluentTokens::web_light().font_family_base;
            assert_eq!(resolve_macos_font(css, |_| false), MACOS_SYSTEM_FONT);
        }

        #[test]
        fn segoe_ui_があれば優先する() {
            let css = FluentTokens::web_light().font_family_base;
            assert_eq!(
                resolve_macos_font(css, |name| name == "Segoe UI"),
                "Segoe UI"
            );
        }

        #[test]
        fn css_のキーワードを置き換えて重複と総称ファミリーを除く() {
            assert_eq!(
                macos_font_candidates(
                    "'A B', -apple-system, BlinkMacSystemFont, \"C\", sans-serif"
                ),
                ["A B", MACOS_SYSTEM_FONT, "C"]
            );
        }

        #[test]
        fn 指定が空でもシステムフォントを返す() {
            assert_eq!(macos_font_candidates(""), [MACOS_SYSTEM_FONT]);
        }

        #[test]
        fn 等幅フォントは使えるものを順に選ぶ() {
            let css = FluentTokens::web_light().font_family_monospace;
            assert_eq!(resolve_macos_font(css, |name| name == "Courier"), "Courier");
        }
    }
}

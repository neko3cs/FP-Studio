use std::fmt;

/// 8 bit の RGBA 色。アルファは乗算していない値。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct RgbaColor {
    pub r: u8,
    pub g: u8,
    pub b: u8,
    pub a: u8,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParseColorError(String);

impl fmt::Display for ParseColorError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(formatter, "色として解釈できません: {}", self.0)
    }
}

impl std::error::Error for ParseColorError {}

fn parse_hex(digits: &str) -> Option<RgbaColor> {
    if !digits.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return None;
    }
    let channel = |index: usize| u8::from_str_radix(&digits[index..index + 2], 16).ok();
    match digits.len() {
        3 => {
            // `#abc` は `#aabbcc` の省略形。
            let expanded: String = digits.chars().flat_map(|c| [c, c]).collect();
            parse_hex(&expanded)
        }
        6 => Some(RgbaColor::new(channel(0)?, channel(2)?, channel(4)?, 255)),
        8 => Some(RgbaColor::new(
            channel(0)?,
            channel(2)?,
            channel(4)?,
            channel(6)?,
        )),
        _ => None,
    }
}

fn parse_function(value: &str) -> Option<RgbaColor> {
    let (body, has_alpha) = match value.strip_prefix("rgba(") {
        Some(body) => (body, true),
        None => (value.strip_prefix("rgb(")?, false),
    };
    let parts: Vec<&str> = body.strip_suffix(')')?.split(',').map(str::trim).collect();
    if parts.len() != if has_alpha { 4 } else { 3 } {
        return None;
    }
    let alpha = match parts.get(3) {
        Some(part) => {
            let alpha: f32 = part.parse().ok()?;
            if !(0.0..=1.0).contains(&alpha) {
                return None;
            }
            (alpha * 255.0).round() as u8
        }
        None => 255,
    };
    Some(RgbaColor::new(
        parts[0].parse().ok()?,
        parts[1].parse().ok()?,
        parts[2].parse().ok()?,
        alpha,
    ))
}

impl RgbaColor {
    pub const TRANSPARENT: Self = Self::new(0, 0, 0, 0);

    pub const fn new(r: u8, g: u8, b: u8, a: u8) -> Self {
        Self { r, g, b, a }
    }

    /// `#rgb` / `#rrggbb` / `#rrggbbaa` / `rgb()` / `rgba()` / `transparent` を解釈する。
    pub fn parse(value: &str) -> Result<Self, ParseColorError> {
        let trimmed = value.trim();
        let parsed = if trimmed == "transparent" {
            Some(Self::TRANSPARENT)
        } else if let Some(digits) = trimmed.strip_prefix('#') {
            parse_hex(digits)
        } else {
            parse_function(trimmed)
        };
        parsed.ok_or_else(|| ParseColorError(value.to_string()))
    }

    /// `0xRRGGBBAA`。GPUI の `rgba()` にそのまま渡せる。
    pub const fn to_u32(self) -> u32 {
        u32::from_be_bytes([self.r, self.g, self.b, self.a])
    }

    /// 不透明なら `#rrggbb`、それ以外は `#rrggbbaa`。
    pub fn to_hex(self) -> String {
        let Self { r, g, b, a } = self;
        if a == 255 {
            format!("#{r:02x}{g:02x}{b:02x}")
        } else {
            format!("#{r:02x}{g:02x}{b:02x}{a:02x}")
        }
    }

    /// 各成分を 0.0〜1.0 にした `[r, g, b, a]`。
    pub fn to_f32_array(self) -> [f32; 4] {
        [self.r, self.g, self.b, self.a].map(|channel| f32::from(channel) / 255.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    mod 色文字列のパース {
        use super::*;

        #[test]
        fn hex_の各形式を解釈する() {
            assert_eq!(
                RgbaColor::parse("#0f6cbd"),
                Ok(RgbaColor::new(15, 108, 189, 255))
            );
            assert_eq!(
                RgbaColor::parse("#FFF"),
                Ok(RgbaColor::new(255, 255, 255, 255))
            );
            assert_eq!(
                RgbaColor::parse("#01020304"),
                Ok(RgbaColor::new(1, 2, 3, 4))
            );
        }

        #[test]
        fn rgb_と_rgba_と_transparent_を解釈する() {
            assert_eq!(
                RgbaColor::parse("rgb(1, 2, 3)"),
                Ok(RgbaColor::new(1, 2, 3, 255))
            );
            assert_eq!(
                RgbaColor::parse("rgba(0,0,0,0.30)"),
                Ok(RgbaColor::new(0, 0, 0, 77))
            );
            assert_eq!(
                RgbaColor::parse(" transparent "),
                Ok(RgbaColor::TRANSPARENT)
            );
        }

        #[test]
        fn 不正な文字列はエラーにする() {
            for value in [
                "",
                "red",
                "#12",
                "#12345",
                "#gggggg",
                "#あ",
                "rgb(1,2)",
                "rgb(1,2,3,0.5)",
                "rgba(1,2,3)",
                "rgba(1,2,3,1.5)",
                "rgb(256,0,0)",
                "rgb(1,2,3",
            ] {
                assert!(RgbaColor::parse(value).is_err(), "{value}");
            }
        }
    }

    mod 色の変換 {
        use super::*;

        #[test]
        fn u32_は_rrggbbaa_の順にする() {
            assert_eq!(RgbaColor::new(0x11, 0x22, 0x33, 0x44).to_u32(), 0x11223344);
        }

        #[test]
        fn hex_は不透明ならアルファを省く() {
            assert_eq!(RgbaColor::new(15, 108, 189, 255).to_hex(), "#0f6cbd");
            assert_eq!(RgbaColor::new(0, 0, 0, 77).to_hex(), "#0000004d");
        }

        #[test]
        fn 浮動小数の成分は_0_から_1_にする() {
            assert_eq!(
                RgbaColor::new(255, 0, 255, 0).to_f32_array(),
                [1.0, 0.0, 1.0, 0.0]
            );
        }
    }
}

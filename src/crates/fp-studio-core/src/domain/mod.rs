//! 型・定数・FP 算出ロジック。crate 内のどの層にも依存しない。

pub mod fp;

use std::fmt;

/// 利用者へそのまま見せるメッセージを持つエラー。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StudioError(String);

impl StudioError {
    pub fn new(message: impl Into<String>) -> Self {
        Self(message.into())
    }

    pub fn message(&self) -> &str {
        &self.0
    }
}

impl fmt::Display for StudioError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.0)
    }
}

impl std::error::Error for StudioError {}

impl From<std::io::Error> for StudioError {
    fn from(error: std::io::Error) -> Self {
        Self(error.to_string())
    }
}

pub type Result<T> = std::result::Result<T, StudioError>;

/// 現在時刻を `new Date().toISOString()` と同じ形式で返す。
pub fn now_iso() -> String {
    chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn エラーの表示文字列がメッセージと一致する() {
        let error = StudioError::new("入力エラー");
        assert_eq!(error.to_string(), "入力エラー");
    }
}

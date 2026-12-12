//! GPUI 向けの Fluent UI（Fluent 2）コンポーネント。
//!
//! アプリ起動時に [`init`] を一度呼ぶと、テーマとキーバインドが登録される。

pub mod badge;
pub mod button;
pub mod card;
pub mod dialog;
pub mod field;
pub mod input;
pub mod menu;
pub mod message_bar;
pub mod select;
pub mod spinner;
pub mod table;
pub mod text;
pub mod theme;
pub mod tooltip;

pub use badge::{Badge, BadgeAppearance, BadgeColor};
pub use button::{Button, ButtonAppearance, ButtonSize};
pub use card::Card;
pub use dialog::Dialog;
pub use field::Field;
pub use fluentui_tokens::{FluentTokens, ThemeMode};
pub use input::{InputEvent, TextArea, TextInput, TextInputState};
pub use menu::{Menu, MenuDivider, MenuItem};
pub use message_bar::{MessageBar, MessageBarIntent};
pub use select::{Select, SelectEvent, SelectOption, SelectState};
pub use spinner::Spinner;
pub use table::{Table, TableCell, TableHeader, TableHeaderCell, TableRow};
pub use text::{Text, TextVariant};
pub use theme::{FluentTheme, set_mode};
pub use tooltip::Tooltip;

/// テーマを設定し、コンポーネントが使うキーバインドを登録する。
pub fn init(cx: &mut gpui::App, mode: ThemeMode) {
    theme::init(cx, mode);
    button::bind_keys(cx);
    input::bind_keys(cx);
    select::bind_keys(cx);
    dialog::bind_keys(cx);
    menu::bind_keys(cx);
}

#[cfg(test)]
mod rendering_tests;
#[cfg(test)]
mod test_support;

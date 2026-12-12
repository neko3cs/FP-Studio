use gpui::{TestAppContext, div, prelude::*, px};

use crate::test_support::{init_theme, render};
use crate::*;

mod 主要コンポーネントの描画 {
    use super::*;

    #[gpui::test]
    fn 表示部品をライトとダークの両方で描画できる(cx: &mut TestAppContext) {
        init_theme(cx);
        let cx = render(cx, |_, _| {
            div()
                .w(px(600.))
                .child(
                    Card::new()
                        .w_full()
                        .child(Text::new("見出し").variant(TextVariant::Title2))
                        .child(
                            Field::new("名称")
                                .required(true)
                                .error(Some("必須です"))
                                .child(Button::new("add", "追加")),
                        )
                        .child(Badge::new("低").appearance(BadgeAppearance::Tint))
                        .child(MessageBar::new("info", MessageBarIntent::Info, "お知らせ"))
                        .child(Spinner::new().label("読み込み中"))
                        .child(div().id("help").tooltip(Tooltip::text("説明")).child("?"))
                        .child(
                            Table::new()
                                .child(
                                    TableHeader::new()
                                        .child(TableHeaderCell::new("機能名"))
                                        .child(TableHeaderCell::new("FP").width(px(60.))),
                                )
                                .child(
                                    TableRow::new("row-1")
                                        .child(TableCell::new().child("ログイン"))
                                        .child(TableCell::new().width(px(60.)).child("3")),
                                ),
                        ),
                )
                .into_any_element()
        });
        assert!(cx.debug_bounds("row-1").is_some());

        cx.update(|_, cx| set_mode(cx, ThemeMode::Dark));
        cx.run_until_parked();
        assert!(cx.debug_bounds("row-1").is_some());
    }
}

//! 機能の追加・編集フォームと、入力項目の説明。

use fp_studio_core::domain::fp::{ProjectDetail, reference_label};
use gpui::{Context, IntoElement, div, prelude::*, px};
use gpui_fluentui::theme::{color, pixels};
use gpui_fluentui::{
    Badge, BadgeAppearance, BadgeColor, Button, ButtonAppearance, ButtonSize, Dialog, Field,
    Select, Table, TableCell, TableHeader, TableHeaderCell, TableRow, Text, TextArea, TextInput,
    TextVariant,
};

use super::{difficulty_color, surface, tokens};
use crate::app::{Dialog as OpenDialog, FpStudio, HelpTopic};

const FUNCTION_TYPE_HELP: [[&str; 3]; 5] = [
    [
        "EI（External Input）",
        "ユーザーや外部バッチからシステムが受け取る入力処理",
        "設定・登録フォーム、受注データ取り込み",
    ],
    [
        "EO（External Output）",
        "処理結果を画面や帳票として出力する処理",
        "期間別集計帳票、発送完了画面",
    ],
    [
        "EQ（External Inquiry）",
        "画面で既存データを検索・参照するだけの機能",
        "データベース検索画面、取引履歴照会",
    ],
    [
        "ILF（Internal Logical File）",
        "アプリ内で保持し管理するマスタやトランザクションデータ",
        "顧客マスタ、受注・請求の内部ファイル",
    ],
    [
        "EIF（External Interface File）",
        "他システムや部署に提供する読み取り専用のデータ",
        "他システム連携用の仕入先参照、外部レポート",
    ],
];

impl FpStudio {
    pub(super) fn render_entry_form(
        &self,
        project: &ProjectDetail,
        cx: &mut Context<Self>,
    ) -> impl IntoElement {
        let t = tokens(cx);
        let editing = self.editing_entry_id.is_some();
        // 編集中は折りたためない。
        let open = editing || !self.entry_form_collapsed;
        let preview = self.preview(cx);
        let reference = reference_label(self.function_type(cx));
        let badge = match preview {
            Some(analysis) => Badge::new(format!(
                "{} / {} FP",
                analysis.difficulty.as_str(),
                analysis.function_points
            ))
            .appearance(BadgeAppearance::Tint)
            .color(difficulty_color(analysis.difficulty)),
            None => Badge::new("入力待ち")
                .appearance(BadgeAppearance::Outline)
                .color(BadgeColor::Subtle),
        };
        let heading = format!(
            "{} の機能を{}",
            project.summary.name,
            if editing { "編集" } else { "追加" }
        );

        let help = |id: &'static str, topic: HelpTopic, cx: &mut Context<Self>| {
            Button::new(id, "?")
                .appearance(ButtonAppearance::Subtle)
                .size(ButtonSize::Small)
                .disabled(self.is_busy)
                .on_click(cx.listener(move |this, _, _, cx| {
                    this.open_dialog(OpenDialog::Help(topic), cx);
                }))
        };
        // 説明ボタンはラベルの右に重ねる。
        let with_help = |field: Field, button: Button| {
            div()
                .relative()
                .child(field)
                .child(div().absolute().top(px(-3.)).right_0().child(button))
        };

        surface(t)
            .flex_none()
            .when(editing, |this| {
                this.border_color(color(t.color_brand_stroke_1))
            })
            .child(
                div()
                    .id("function-form-header")
                    .debug_selector(|| "function-form-accordion-button".into())
                    .flex()
                    .items_center()
                    .justify_between()
                    .px(pixels(t.spacing_horizontal_l))
                    .py(pixels(t.spacing_vertical_s))
                    .cursor_pointer()
                    .on_click(cx.listener(|this, _, _, cx| {
                        this.entry_form_collapsed = !this.entry_form_collapsed;
                        cx.notify();
                    }))
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .gap(pixels(t.spacing_horizontal_m))
                            .child(Text::new(heading).variant(TextVariant::Body1Strong))
                            .child(badge),
                    )
                    .child(if open { "▴" } else { "▾" }),
            )
            .when(open, |this| {
                this.child(
                    div()
                        .flex()
                        .flex_col()
                        .gap(pixels(t.spacing_vertical_s))
                        .px(pixels(t.spacing_horizontal_l))
                        .py(pixels(t.spacing_vertical_m))
                        .border_t_1()
                        .border_color(color(t.color_neutral_stroke_2))
                        .child(
                            div()
                                .flex()
                                .gap(pixels(t.spacing_horizontal_m))
                                .child(
                                    div().flex_1().min_w_0().child(
                                        Field::new("機能名")
                                            .child(TextInput::new(&self.inputs.entry_name)),
                                    ),
                                )
                                .child(
                                    div().w(px(160.)).child(with_help(
                                        Field::new("Function Type")
                                            .child(Select::new(&self.inputs.function_type)),
                                        help(
                                            "function-help-button-functionType",
                                            HelpTopic::FunctionType,
                                            cx,
                                        ),
                                    )),
                                )
                                .child(div().w(px(110.)).child(with_help(
                                    Field::new("DET").child(TextInput::new(&self.inputs.det)),
                                    help("function-help-button-det", HelpTopic::Det, cx),
                                )))
                                .child(
                                    div().w(px(110.)).child(with_help(
                                        Field::new(reference)
                                            .child(TextInput::new(&self.inputs.reference_count)),
                                        help(
                                            "function-help-button-reference",
                                            HelpTopic::Reference,
                                            cx,
                                        ),
                                    )),
                                ),
                        )
                        .child(
                            div()
                                .flex()
                                .items_end()
                                .gap(pixels(t.spacing_horizontal_m))
                                .child(
                                    div().flex_1().min_w_0().child(
                                        Field::new("備考")
                                            .child(TextArea::new(&self.inputs.note).rows(1)),
                                    ),
                                )
                                .when(editing, |this| {
                                    this.child(
                                        Button::new("cancel-edit-button", "編集をキャンセル")
                                            .disabled(self.is_busy)
                                            .on_click(cx.listener(|this, _, _, cx| {
                                                this.reset_entry_form(cx);
                                            })),
                                    )
                                })
                                .child(
                                    Button::new(
                                        "add-function-button",
                                        if editing {
                                            "変更を保存"
                                        } else {
                                            "機能を追加"
                                        },
                                    )
                                    .appearance(ButtonAppearance::Primary)
                                    .disabled(!self.can_submit_entry(cx))
                                    .on_click(cx.listener(|this, _, _, cx| this.submit_entry(cx))),
                                ),
                        ),
                )
            })
    }

    pub(super) fn help_dialog(&self, topic: HelpTopic, cx: &mut Context<Self>) -> Dialog {
        let (title, body) = match topic {
            HelpTopic::FunctionType => {
                let rows = FUNCTION_TYPE_HELP.iter().enumerate().map(|(index, row)| {
                    let [kind, content, example] = *row;
                    TableRow::new(("help-row", index))
                        .child(TableCell::new().width(px(170.)).child(kind))
                        .child(TableCell::new().child(content))
                        .child(TableCell::new().child(example))
                });
                let table = Table::new()
                    .child(
                        TableHeader::new()
                            .child(TableHeaderCell::new("種類").width(px(170.)))
                            .child(TableHeaderCell::new("内容"))
                            .child(TableHeaderCell::new("例")),
                    )
                    .children(rows);
                (
                    "Function Type とは？",
                    vec![
                        "Function Type は、機能を入力処理/出力処理/参照処理/内部データ/外部データのどこに当てはまるかで分類するものです。".into_any_element(),
                        table.into_any_element(),
                    ],
                )
            }
            HelpTopic::Det => (
                "DET とは？",
                vec![
                    "内容: Data Element Type。1つの機能の中で識別できる固有のデータ項目の数で、数字が大きいほど処理が複雑になります。".into_any_element(),
                    "例: 顧客登録処理なら「氏名」「住所」「連絡先」など複数の入力項目が判別されると DET は増えます。".into_any_element(),
                ],
            ),
            HelpTopic::Reference => (
                "FTR/RET とは？",
                vec![
                    "FP法では、データファンクション（ILF・EIF）の内部構造を見る指標として FTR と RET を使い、それぞれトランザクション視点とデータ視点の両方から難易度を評価します。".into_any_element(),
                    "FTR（File Type Referenced）：トランザクション（EI/EO/EQ）が読み書きする ILF または EIF の数を数えます。処理がどれだけ多くのデータを参照するかを示すため、扱うデータ種類の多さが分かります。".into_any_element(),
                    "RET（Record Element Type）：ILF・EIF の中にある論理的なレコードのまとまり（サブグループ）の数を数えます。ファイル内の構造が複雑なほど RET が増え、必要な情報がどれだけ細かく分かれているかが分かります。".into_any_element(),
                    "例：注文情報を扱う処理が「顧客ファイル」と「注文ファイル」を参照すれば FTR=2、注文ファイルが「ヘッダ」と「明細」の 2種類のレコードを持つなら RET=2 になります。".into_any_element(),
                ],
            ),
        };
        Dialog::new("function-help-dialog", title)
            .children(body)
            .action(self.close_button("function-help-dialog-close", "閉じる", cx))
    }
}

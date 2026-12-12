//! 左下の更新ステータス。

use fp_studio_core::update::UpdateStatus;
use gpui::{Context, IntoElement, div, prelude::*, px, relative};
use gpui_fluentui::theme::{box_shadow, color, pixels};
use gpui_fluentui::{
    Badge, BadgeAppearance, Button, ButtonAppearance, ButtonSize, Text, TextVariant,
};

use super::{surface, tokens};
use crate::app::FpStudio;

impl FpStudio {
    pub(super) fn render_update_card(&self, cx: &mut Context<Self>) -> Option<impl IntoElement> {
        let state = self.update_state.as_ref()?;
        let t = tokens(cx);
        let message = state
            .message
            .clone()
            .unwrap_or_else(|| "状態を読み込んでいます…".to_string());
        let action = if state.status == UpdateStatus::Manual {
            Button::new("open-release-page-button", "ダウンロードページを開く")
                .on_click(cx.listener(|this, _, _, cx| this.open_release_page(cx)))
        } else {
            Button::new("install-update-button", "今すぐインストール")
                .disabled(state.status != UpdateStatus::Ready)
                .on_click(cx.listener(|this, _, _, _| this.install_update()))
        };

        Some(
            surface(t)
                .debug_selector(|| "update-status-card".into())
                .occlude()
                .absolute()
                .bottom(pixels(t.spacing_vertical_l))
                .left(pixels(t.spacing_horizontal_l))
                .w(px(320.))
                .gap(pixels(t.spacing_vertical_s))
                .px(pixels(t.spacing_horizontal_l))
                .py(pixels(t.spacing_vertical_m))
                .shadow(box_shadow(t.shadow_16))
                .child(
                    div()
                        .flex()
                        .justify_between()
                        .child(Text::new("アプリの更新").variant(TextVariant::Body1Strong))
                        .children(
                            state.version.clone().map(|version| {
                                Badge::new(version).appearance(BadgeAppearance::Tint)
                            }),
                        ),
                )
                .child(Text::new(message).color(color(t.color_neutral_foreground_2)))
                .children(state.progress.map(|progress| {
                    div()
                        .h(px(6.))
                        .rounded_full()
                        .bg(color(t.color_neutral_background_5))
                        .child(
                            div()
                                .h_full()
                                .rounded_full()
                                .w(relative((progress.percent / 100.) as f32))
                                .bg(color(t.color_brand_background)),
                        )
                }))
                .child(
                    div()
                        .flex()
                        .gap(pixels(t.spacing_horizontal_s))
                        .child(
                            // 再確認できるのは失敗したときだけ。確認は起動時に自動で始まる。
                            Button::new("check-update-button", "更新を確認")
                                .size(ButtonSize::Small)
                                .disabled(state.status != UpdateStatus::Error)
                                .on_click(cx.listener(|this, _, _, cx| this.check_for_updates(cx))),
                        )
                        .child(
                            action
                                .appearance(ButtonAppearance::Primary)
                                .size(ButtonSize::Small),
                        ),
                ),
        )
    }
}

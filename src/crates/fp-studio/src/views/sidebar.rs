//! プロジェクト一覧と、プロジェクトに対するメニュー・ダイアログ。

use fp_studio_core::domain::fp::ProjectSummary;
use gpui::{AnyElement, Context, IntoElement, SharedString, Window, div, prelude::*, px};
use gpui_fluentui::theme::{color, pixels};
use gpui_fluentui::{
    Badge, BadgeAppearance, BadgeColor, Button, ButtonAppearance, ButtonSize, Dialog, Field, Menu,
    MenuItem, Text, TextArea, TextInput, TextVariant,
};

use super::tokens;
use crate::app::{Dialog as OpenDialog, FpStudio, ProjectMenu};

impl FpStudio {
    pub(super) fn render_sidebar(&self, cx: &mut Context<Self>) -> impl IntoElement {
        let t = tokens(cx);
        let list: Vec<AnyElement> = if self.projects.is_empty() {
            vec![
                div()
                    .m(pixels(t.spacing_horizontal_s))
                    .p(pixels(t.spacing_horizontal_m))
                    .rounded(pixels(t.border_radius_medium))
                    .border_1()
                    .border_dashed()
                    .border_color(color(t.color_neutral_stroke_1))
                    .text_color(color(t.color_neutral_foreground_3))
                    .child(
                        "まだプロジェクトがありません。「新規作成」ボタンから1件作成してください。",
                    )
                    .into_any_element(),
            ]
        } else {
            self.projects
                .iter()
                .map(|project| self.render_project_item(project, cx).into_any_element())
                .collect()
        };

        div()
            .flex_none()
            .w(px(300.))
            .h_full()
            .flex()
            .flex_col()
            .border_r_1()
            .border_color(color(t.color_neutral_stroke_2))
            .child(
                div()
                    .flex()
                    .items_center()
                    .justify_between()
                    .px(pixels(t.spacing_horizontal_m))
                    .py(pixels(t.spacing_vertical_m))
                    .border_b_1()
                    .border_color(color(t.color_neutral_stroke_2))
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .gap(pixels(t.spacing_horizontal_s))
                            .child(Text::new("プロジェクト").variant(TextVariant::Subtitle2))
                            .child(
                                Badge::new(self.projects.len().to_string())
                                    .appearance(BadgeAppearance::Tint)
                                    .color(BadgeColor::Subtle),
                            ),
                    )
                    .child(
                        Button::new("open-create-project-dialog-button", "+ 新規作成")
                            .appearance(ButtonAppearance::Primary)
                            .size(ButtonSize::Small)
                            .disabled(self.is_busy)
                            .on_click(cx.listener(|this, _, _, cx| {
                                this.open_dialog(OpenDialog::CreateProject, cx);
                            })),
                    ),
            )
            .child(
                div()
                    .id("project-list")
                    .flex_1()
                    .min_h_0()
                    .overflow_y_scroll()
                    .flex()
                    .flex_col()
                    .gap(pixels(t.spacing_vertical_xs))
                    .p(pixels(t.spacing_horizontal_s))
                    .children(list),
            )
    }

    fn render_project_item(
        &self,
        project: &ProjectSummary,
        cx: &mut Context<Self>,
    ) -> impl IntoElement {
        let t = tokens(cx);
        let selected = self.selected_id() == Some(project.id.as_str());
        let id = project.id.clone();
        let menu_id = project.id.clone();
        let card = format!("project-card-{}", project.id);
        let selector = card.clone();
        let description = if project.description.is_empty() {
            "説明なし".to_string()
        } else {
            // 一覧では1行に省略する。
            project.description.replace('\n', " ")
        };

        div()
            .flex_none()
            .flex()
            .flex_col()
            .gap(pixels(t.spacing_vertical_xs))
            .px(pixels(t.spacing_horizontal_m))
            .py(pixels(t.spacing_vertical_s))
            .rounded(pixels(t.border_radius_medium))
            .border_1()
            .border_color(gpui::transparent_black())
            .when(selected, |this| {
                this.bg(color(t.color_neutral_background_1))
                    .border_color(color(t.color_brand_stroke_1))
            })
            .child(
                div()
                    .flex()
                    .items_start()
                    .gap(pixels(t.spacing_horizontal_xs))
                    .child(
                        div()
                            .id(SharedString::from(card))
                            .debug_selector(move || selector)
                            .flex_1()
                            .min_w_0()
                            .cursor_pointer()
                            .on_click(cx.listener(move |this, _, _, cx| {
                                this.select_project(&id, cx);
                            }))
                            .child(
                                Text::new(project.name.clone())
                                    .variant(TextVariant::Body1Strong)
                                    .truncate(),
                            )
                            .child(
                                Text::new(description)
                                    .variant(TextVariant::Caption1)
                                    .color(color(t.color_neutral_foreground_3))
                                    .truncate(),
                            ),
                    )
                    .child(
                        Button::new(
                            SharedString::from(format!("project-menu-{}", project.id)),
                            "⋯",
                        )
                        .appearance(ButtonAppearance::Subtle)
                        .size(ButtonSize::Small)
                        .disabled(self.is_busy)
                        .on_click(cx.listener(
                            move |this, event: &gpui::ClickEvent, _, cx| {
                                this.menu = Some(ProjectMenu {
                                    project_id: menu_id.clone(),
                                    position: event.position(),
                                });
                                cx.notify();
                            },
                        )),
                    ),
            )
            .child(
                div()
                    .flex()
                    .items_center()
                    .justify_between()
                    .child(
                        Badge::new(format!("{} UFP", project.totals.total_function_points))
                            .appearance(BadgeAppearance::Tint)
                            .color(if selected {
                                BadgeColor::Brand
                            } else {
                                BadgeColor::Informative
                            }),
                    )
                    .child(
                        div()
                            .flex()
                            .gap(pixels(t.spacing_horizontal_s))
                            .text_size(pixels(t.font_size_base_200))
                            .text_color(color(t.color_neutral_foreground_3))
                            .child(format!("{} 機能", project.totals.function_count))
                            .child(format!("{} 人日", project.totals.estimated_effort_days)),
                    ),
            )
    }

    pub(super) fn render_project_menu(&self, cx: &mut Context<Self>) -> Option<impl IntoElement> {
        let menu = self.menu.as_ref()?;
        let project = self
            .projects
            .iter()
            .find(|project| project.id == menu.project_id)?;
        let weak = cx.weak_entity();
        let item = |id: &'static str,
                    label: &'static str,
                    run: fn(&mut Self, &str, &mut Context<Self>)| {
            let weak = weak.clone();
            let project_id = project.id.clone();
            MenuItem::new(id, label)
                .disabled(self.is_busy)
                .on_click(move |_, cx| {
                    // アプリが破棄されていれば何もしない。
                    let _ = weak.update(cx, |this, cx| run(this, &project_id, cx));
                })
        };
        let export = item("menu-export", "Excelへエクスポート", Self::export_project);
        let duplicate = item(
            "menu-duplicate",
            "このプロジェクトを複製",
            Self::duplicate_project,
        );
        let rename = item(
            "menu-rename",
            "プロジェクト名を変更",
            Self::open_rename_dialog,
        );
        let delete = item(
            "menu-delete",
            "このプロジェクトを削除",
            |this, id, cx| {
                if let Some(project) = this.projects.iter().find(|project| project.id == id) {
                    let dialog = OpenDialog::DeleteProject {
                        project_id: project.id.clone(),
                        name: project.name.clone(),
                    };
                    this.open_dialog(dialog, cx);
                }
            },
        )
        .danger();
        let dismiss = weak.clone();

        Some(
            Menu::new("project-menu")
                .position(menu.position)
                .item(export)
                .item(duplicate)
                .item(rename)
                .divider()
                .item(delete)
                .on_dismiss(move |_, cx| {
                    let _ = dismiss.update(cx, |this, cx| {
                        this.menu = None;
                        cx.notify();
                    });
                }),
        )
    }

    pub(super) fn render_dialog(&self, cx: &mut Context<Self>) -> Option<AnyElement> {
        let dialog = match self.dialog.as_ref()? {
            OpenDialog::CreateProject => self.create_project_dialog(cx),
            OpenDialog::RenameProject { .. } => self.rename_project_dialog(cx),
            OpenDialog::DeleteProject { project_id, name } => {
                self.delete_project_dialog(project_id.clone(), name, cx)
            }
            OpenDialog::Note { name, note } => self.note_dialog(name, note, cx),
            OpenDialog::Help(topic) => self.help_dialog(*topic, cx),
        };
        let weak = cx.weak_entity();
        Some(
            dialog
                .on_close(move |_: &mut Window, cx| {
                    let _ = weak.update(cx, |this, cx| this.close_dialog(cx));
                })
                .into_any_element(),
        )
    }

    pub(super) fn close_button(
        &self,
        id: &'static str,
        label: &'static str,
        cx: &mut Context<Self>,
    ) -> Button {
        Button::new(id, label).on_click(cx.listener(|this, _, _, cx| this.close_dialog(cx)))
    }

    fn create_project_dialog(&self, cx: &mut Context<Self>) -> Dialog {
        Dialog::new("create-project-dialog", "プロジェクト新規作成")
            .child(Field::new("プロジェクト名").child(TextInput::new(&self.inputs.project_name)))
            .child(
                Field::new("説明").child(TextArea::new(&self.inputs.project_description).rows(2)),
            )
            .action(self.close_button("cancel-create-project-button", "キャンセル", cx))
            .action(
                Button::new("create-project-button", "プロジェクトを作成")
                    .appearance(ButtonAppearance::Primary)
                    .disabled(!self.can_create_project(cx))
                    .on_click(cx.listener(|this, _, _, cx| this.create_project(cx))),
            )
    }

    fn rename_project_dialog(&self, cx: &mut Context<Self>) -> Dialog {
        Dialog::new("rename-project-dialog", "プロジェクト名を変更")
            .child(Field::new("新しいプロジェクト名").child(TextInput::new(&self.inputs.rename)))
            .action(self.close_button("cancel-rename-button", "キャンセル", cx))
            .action(
                Button::new("confirm-rename-button", "変更する")
                    .appearance(ButtonAppearance::Primary)
                    .disabled(!self.can_rename_project(cx))
                    .on_click(cx.listener(|this, _, _, cx| this.rename_project(cx))),
            )
    }

    fn delete_project_dialog(
        &self,
        project_id: String,
        name: &str,
        cx: &mut Context<Self>,
    ) -> Dialog {
        Dialog::new("delete-project-dialog", "プロジェクトを削除しますか？")
            .child(format!(
                "「{name}」を削除します。この操作は元に戻せません。"
            ))
            .action(self.close_button("cancel-delete-button", "キャンセル", cx))
            .action(
                Button::new("confirm-delete-button", "削除する")
                    .appearance(ButtonAppearance::Primary)
                    .disabled(self.is_busy)
                    .on_click(cx.listener(move |this, _, _, cx| {
                        this.delete_project(&project_id, cx);
                    })),
            )
    }
}

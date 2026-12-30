import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core'
import { FormField, disabled, form } from '@angular/forms/signals'
import { FuiBadge } from '@neko3cs/ngx-fluentui-angular/badge'
import { FuiButton, FuiButtonIcon } from '@neko3cs/ngx-fluentui-angular/button'
import {
  FuiDialog,
  FuiDialogActions,
  FuiDialogBody,
  FuiDialogContent,
  FuiDialogSurface,
  FuiDialogTitle
} from '@neko3cs/ngx-fluentui-angular/dialog'
import { FuiField } from '@neko3cs/ngx-fluentui-angular/field'
import { FuiInput } from '@neko3cs/ngx-fluentui-angular/input'
import {
  FuiMenu,
  FuiMenuDivider,
  FuiMenuItem,
  FuiMenuList,
  FuiMenuPopover,
  FuiMenuTrigger
} from '@neko3cs/ngx-fluentui-angular/menu'
import { FuiText } from '@neko3cs/ngx-fluentui-angular/text'
import { FuiTextarea } from '@neko3cs/ngx-fluentui-angular/textarea'

import type { ProjectSummary } from '../../domain/fp'
import { isProjectNameSubmittable, type ProjectForm } from '../../forms/project-form'

@Component({
  selector: 'app-project-sidebar',
  imports: [
    FormField,
    FuiBadge,
    FuiButton,
    FuiButtonIcon,
    FuiDialog,
    FuiDialogActions,
    FuiDialogBody,
    FuiDialogContent,
    FuiDialogSurface,
    FuiDialogTitle,
    FuiField,
    FuiInput,
    FuiMenu,
    FuiMenuDivider,
    FuiMenuItem,
    FuiMenuList,
    FuiMenuPopover,
    FuiMenuTrigger,
    FuiText,
    FuiTextarea
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <aside aria-label="プロジェクト一覧" class="root">
      <div class="header">
        <div class="header-title">
          <span fuiText preset="subtitle2">プロジェクト</span>
          <fui-badge appearance="tint" color="subtle" shape="rounded" size="small">
            {{ projects().length }}
          </fui-badge>
        </div>
        <button
          fuiButton
          type="button"
          appearance="primary"
          size="small"
          data-testid="open-create-project-dialog-button"
          [disabled]="isBusy()"
          (click)="isCreateOpen.set(true)"
        >
          <svg fuiButtonIcon viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path
              d="M8 3V13M3 8H13"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
            />
          </svg>
          新規作成
        </button>
      </div>

      <fui-dialog [open]="isCreateOpen()" (openChange)="isCreateOpen.set($event)">
        <ng-template fuiDialogSurface>
          <fui-dialog-body>
            <fui-dialog-title>プロジェクト新規作成</fui-dialog-title>
            <fui-dialog-content>
              <div class="dialog-form">
                <fui-field label="プロジェクト名">
                  <fui-input
                    data-testid="project-name-input"
                    placeholder="例: 販売管理システム刷新"
                    [formField]="form().fields.name"
                  />
                </fui-field>
                <fui-field label="説明">
                  <fui-textarea
                    data-testid="project-description-input"
                    placeholder="対象業務や前提条件をひとことメモ"
                    resize="vertical"
                    [rows]="2"
                    [formField]="form().fields.description"
                  />
                </fui-field>
              </div>
            </fui-dialog-content>
            <fui-dialog-actions>
              <button fuiButton type="button" (click)="isCreateOpen.set(false)">キャンセル</button>
              <button
                fuiButton
                type="button"
                appearance="primary"
                data-testid="create-project-button"
                [disabled]="isBusy() || !form().canSubmit()"
                (click)="confirmCreate()"
              >
                プロジェクトを作成
              </button>
            </fui-dialog-actions>
          </fui-dialog-body>
        </ng-template>
      </fui-dialog>

      <div class="list" data-testid="project-list">
        @for (project of projects(); track project.id) {
          <div
            class="item"
            [class.selected]="project.id === selectedProjectId()"
            [attr.data-testid]="'project-card-' + project.id"
          >
            <div class="item-top">
              <button
                fuiButton
                type="button"
                appearance="transparent"
                class="select-button"
                [disabledFocusable]="isBusy()"
                (click)="!isBusy() && selectProject.emit(project.id)"
              >
                <span class="info">
                  <span fuiText preset="body1Strong" class="truncate">{{ project.name }}</span>
                  <span fuiText preset="caption1" class="truncate muted">
                    {{ project.description || '説明なし' }}
                  </span>
                </span>
              </button>

              <fui-menu>
                <button
                  fuiButton
                  fuiMenuTrigger
                  type="button"
                  appearance="subtle"
                  size="small"
                  class="menu-button"
                  [attr.aria-label]="project.name + ' のオプション'"
                  [disabled]="isBusy()"
                >
                  ⋯
                </button>
                <ng-template fuiMenuPopover>
                  <fui-menu-list>
                    <fui-menu-item
                      [attr.aria-label]="project.name + ' をExcelへエクスポート'"
                      [disabled]="isBusy()"
                      (click)="exportProject.emit(project.id)"
                    >
                      Excelへエクスポート
                    </fui-menu-item>
                    <fui-menu-item
                      [attr.aria-label]="project.name + ' を複製'"
                      [disabled]="isBusy()"
                      (click)="duplicateProject.emit(project.id)"
                    >
                      このプロジェクトを複製
                    </fui-menu-item>
                    <fui-menu-item
                      [attr.aria-label]="project.name + ' の名前を変更'"
                      [disabled]="isBusy()"
                      (click)="openRename(project)"
                    >
                      プロジェクト名を変更
                    </fui-menu-item>
                    <fui-menu-divider />
                    <fui-menu-item
                      class="danger"
                      [attr.aria-label]="project.name + ' プロジェクトを削除'"
                      [disabled]="isBusy()"
                      (click)="pendingDeletion.set(project)"
                    >
                      このプロジェクトを削除
                    </fui-menu-item>
                  </fui-menu-list>
                </ng-template>
              </fui-menu>
            </div>

            <div class="meta">
              <fui-badge
                appearance="tint"
                shape="rounded"
                size="small"
                class="total"
                [color]="project.id === selectedProjectId() ? 'brand' : 'informative'"
              >
                {{ project.totalFunctionPoints }} UFP
              </fui-badge>
              <div class="meta-right">
                <span fuiText preset="caption1">{{ project.functionCount }} 機能</span>
                <span fuiText preset="caption1">{{ project.estimatedEffortDays }} 人日</span>
              </div>
            </div>
          </div>
        } @empty {
          <div class="empty">
            <span fuiText preset="body2">
              まだプロジェクトがありません。「新規作成」ボタンから1件作成してください。
            </span>
          </div>
        }
      </div>

      <fui-dialog
        [open]="pendingRename() !== null"
        (openChange)="!$event && pendingRename.set(null)"
      >
        <ng-template fuiDialogSurface>
          <fui-dialog-body>
            <fui-dialog-title>プロジェクト名を変更</fui-dialog-title>
            <fui-dialog-content>
              <fui-field label="新しいプロジェクト名">
                <fui-input [formField]="renameFields.name" />
              </fui-field>
            </fui-dialog-content>
            <fui-dialog-actions>
              <button fuiButton type="button" (click)="pendingRename.set(null)">キャンセル</button>
              <button
                fuiButton
                type="button"
                appearance="primary"
                [disabled]="isBusy() || !canRename()"
                (click)="confirmRename()"
              >
                変更する
              </button>
            </fui-dialog-actions>
          </fui-dialog-body>
        </ng-template>
      </fui-dialog>

      <fui-dialog
        [open]="pendingDeletion() !== null"
        (openChange)="!$event && pendingDeletion.set(null)"
      >
        <ng-template fuiDialogSurface>
          <fui-dialog-body>
            <fui-dialog-title>プロジェクトを削除しますか？</fui-dialog-title>
            <fui-dialog-content class="confirm-text">
              @if (pendingDeletion(); as project) {
                「{{ project.name }}」を削除します。この操作は元に戻せません。
              }
            </fui-dialog-content>
            <fui-dialog-actions>
              <button fuiButton type="button" (click)="pendingDeletion.set(null)">
                キャンセル
              </button>
              <button
                fuiButton
                type="button"
                appearance="primary"
                class="danger-confirm"
                [disabled]="isBusy()"
                (click)="confirmDelete()"
              >
                削除する
              </button>
            </fui-dialog-actions>
          </fui-dialog-body>
        </ng-template>
      </fui-dialog>
    </aside>
  `,
  styles: `
    :host {
      display: contents;
    }
    .root {
      height: 100%;
      min-height: 0;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      background-color: var(--colorNeutralBackground2);
      border-right: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
    }
    .header {
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--spacingHorizontalS);
      padding: var(--spacingVerticalM) var(--spacingHorizontalM) var(--spacingVerticalM)
        var(--spacingHorizontalL);
      border-bottom: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
    }
    .header-title {
      display: flex;
      align-items: center;
      gap: var(--spacingHorizontalS);
      min-width: 0;
    }
    .dialog-form {
      display: flex;
      flex-direction: column;
      gap: var(--spacingVerticalM);
    }
    .list {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: var(--spacingVerticalXS);
      padding: var(--spacingVerticalS) var(--spacingHorizontalS) var(--spacingVerticalL);
    }
    .empty {
      margin: var(--spacingVerticalM) var(--spacingHorizontalS) 0;
      padding: var(--spacingVerticalL) var(--spacingHorizontalM);
      border: var(--strokeWidthThin) dashed var(--colorNeutralStroke1);
      border-radius: var(--borderRadiusMedium);
      color: var(--colorNeutralForeground3);
    }
    .item {
      position: relative;
      flex-shrink: 0;
      display: flex;
      flex-direction: column;
      gap: var(--spacingVerticalXS);
      padding: var(--spacingVerticalS) var(--spacingHorizontalS) var(--spacingVerticalS)
        var(--spacingHorizontalM);
      border: var(--strokeWidthThin) solid var(--colorTransparentStroke);
      border-radius: var(--borderRadiusMedium);
    }
    .item:hover {
      background-color: var(--colorSubtleBackgroundHover);
    }
    .item.selected {
      background-color: var(--colorNeutralBackground1);
      border-color: var(--colorNeutralStroke2);
      box-shadow: var(--shadow2);
    }
    .item.selected::before {
      content: '';
      position: absolute;
      left: 0;
      top: var(--spacingVerticalS);
      bottom: var(--spacingVerticalS);
      width: 3px;
      border-radius: var(--borderRadiusCircular);
      background-color: var(--colorBrandForeground1);
    }
    .item-top {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: var(--spacingHorizontalXS);
    }
    .select-button {
      flex: 1;
      min-width: 0;
      justify-content: flex-start;
      padding: var(--spacingVerticalXXS) 0;
    }
    .info {
      width: 100%;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: var(--spacingVerticalXXS);
      text-align: left;
    }
    .truncate {
      display: block;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .muted {
      color: var(--colorNeutralForeground3);
    }
    .menu-button {
      flex-shrink: 0;
      min-width: 28px;
      width: 28px;
      height: 28px;
      padding: 0;
    }
    .meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--spacingHorizontalS);
      padding-right: var(--spacingHorizontalXS);
      font-variant-numeric: tabular-nums;
    }
    .meta-right {
      display: flex;
      gap: var(--spacingHorizontalS);
      color: var(--colorNeutralForeground3);
    }
    .total {
      white-space: nowrap;
    }
    .danger {
      color: var(--colorPaletteRedForeground1);
    }
    .danger-confirm {
      background-color: var(--colorPaletteRedBackground3);
      color: var(--colorNeutralForegroundOnBrand);
    }
    .danger-confirm:hover {
      background-color: var(--colorPaletteRedForeground1);
    }
    .confirm-text {
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
  `
})
export class ProjectSidebarComponent {
  readonly projects = input.required<ProjectSummary[]>()
  readonly selectedProjectId = input.required<string | null>()
  readonly form = input.required<ProjectForm>()
  readonly isBusy = input.required<boolean>()

  readonly createProject = output<void>()
  readonly selectProject = output<string>()
  readonly duplicateProject = output<string>()
  readonly renameProject = output<{ projectId: string; name: string }>()
  readonly deleteProject = output<string>()
  readonly exportProject = output<string>()

  protected readonly isCreateOpen = signal(false)
  protected readonly pendingDeletion = signal<ProjectSummary | null>(null)
  protected readonly pendingRename = signal<ProjectSummary | null>(null)
  private readonly rename = signal({ name: '' })
  protected readonly renameFields = form(this.rename, (path) => {
    disabled(path, { when: () => this.isBusy() })
  })
  protected readonly canRename = computed(() => isProjectNameSubmittable(this.rename().name))

  protected confirmCreate(): void {
    this.createProject.emit()
    this.isCreateOpen.set(false)
  }

  protected openRename(project: ProjectSummary): void {
    this.rename.set({ name: project.name })
    this.pendingRename.set(project)
  }

  protected confirmRename(): void {
    const project = this.pendingRename()
    if (!project) return

    this.renameProject.emit({ projectId: project.id, name: this.rename().name })
    this.pendingRename.set(null)
  }

  protected confirmDelete(): void {
    const project = this.pendingDeletion()
    if (!project) return

    this.deleteProject.emit(project.id)
    this.pendingDeletion.set(null)
  }
}

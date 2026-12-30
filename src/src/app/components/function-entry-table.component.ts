import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core'
import { FuiBadge } from '@neko3cs/ngx-fluentui-angular/badge'
import { FuiButton } from '@neko3cs/ngx-fluentui-angular/button'
import {
  FuiDialog,
  FuiDialogActions,
  FuiDialogBody,
  FuiDialogContent,
  FuiDialogSurface,
  FuiDialogTitle
} from '@neko3cs/ngx-fluentui-angular/dialog'
import {
  FuiTable,
  FuiTableBody,
  FuiTableCell,
  FuiTableHeader,
  FuiTableHeaderCell,
  FuiTableRow
} from '@neko3cs/ngx-fluentui-angular/table'
import { FuiText } from '@neko3cs/ngx-fluentui-angular/text'

import type { FunctionEntry } from '../../domain/fp'
import { DIFFICULTY_COLORS } from './difficulty-colors'

@Component({
  selector: 'app-function-entry-table',
  imports: [
    FuiBadge,
    FuiButton,
    FuiDialog,
    FuiDialogActions,
    FuiDialogBody,
    FuiDialogContent,
    FuiDialogSurface,
    FuiDialogTitle,
    FuiTable,
    FuiTableBody,
    FuiTableCell,
    FuiTableHeader,
    FuiTableHeaderCell,
    FuiTableRow,
    FuiText
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (entries().length === 0) {
      <section class="empty">
        <span fuiText preset="body2">
          まだ機能が登録されていません。上のフォームから最初の FP エントリを追加してください。
        </span>
      </section>
    } @else {
      <section class="surface">
        <div class="bar">
          <span fuiText preset="body1Strong">登録済み機能</span>
          <fui-badge appearance="tint" color="subtle" shape="rounded" size="small">
            {{ entries().length }} 件
          </fui-badge>
        </div>

        <div class="scroller">
          <table fuiTable size="small" aria-label="登録済み機能">
            <colgroup>
              <col />
              <col style="width: 84px" />
              <col style="width: 72px" />
              <col style="width: 96px" />
              <col style="width: 104px" />
              <col style="width: 68px" />
              <col style="width: 80px" />
              <col style="width: 132px" />
            </colgroup>
            <thead fuiTableHeader>
              <tr fuiTableRow>
                <th fuiTableHeaderCell>機能名</th>
                <th fuiTableHeaderCell><span class="center">Type</span></th>
                <th fuiTableHeaderCell><span class="numeric">DET</span></th>
                <th fuiTableHeaderCell><span class="numeric">FTR / RET</span></th>
                <th fuiTableHeaderCell><span class="center">難易度</span></th>
                <th fuiTableHeaderCell><span class="numeric">FP</span></th>
                <th fuiTableHeaderCell><span class="center">備考</span></th>
                <th fuiTableHeaderCell><span class="numeric">操作</span></th>
              </tr>
            </thead>
            <tbody fuiTableBody data-testid="function-entry-table-body">
              @for (entry of entries(); track entry.id) {
                <tr fuiTableRow [attr.data-testid]="'function-entry-' + entry.id">
                  <td fuiTableCell>
                    <span fuiText preset="body1Strong" class="name" [attr.title]="entry.name">{{
                      entry.name
                    }}</span>
                  </td>
                  <td fuiTableCell>
                    <span class="center">
                      <fui-badge
                        appearance="outline"
                        color="informative"
                        shape="rounded"
                        size="small"
                        >{{ entry.functionType }}</fui-badge
                      >
                    </span>
                  </td>
                  <td fuiTableCell><span class="numeric">{{ entry.det }}</span></td>
                  <td fuiTableCell><span class="numeric">{{ entry.referenceCount }}</span></td>
                  <td fuiTableCell>
                    <span class="center">
                      <fui-badge
                        appearance="tint"
                        shape="rounded"
                        size="small"
                        [color]="colors[entry.difficulty]"
                        >{{ entry.difficulty }}</fui-badge
                      >
                    </span>
                  </td>
                  <td fuiTableCell>
                    <span fuiText preset="body1Strong" class="numeric fp">{{
                      entry.functionPoints
                    }}</span>
                  </td>
                  <td fuiTableCell>
                    <span class="center">
                      @if (entry.note) {
                        <button
                          fuiButton
                          type="button"
                          appearance="subtle"
                          size="small"
                          [attr.aria-label]="entry.name + ' の備考を表示'"
                          [attr.data-testid]="'function-entry-note-detail-' + entry.id"
                          (click)="noteEntry.set(entry)"
                        >
                          詳細
                        </button>
                      } @else {
                        <span fuiText preset="caption1" class="no-note">—</span>
                      }
                    </span>
                  </td>
                  <td fuiTableCell>
                    <span class="actions">
                      <button
                        fuiButton
                        type="button"
                        appearance="subtle"
                        size="small"
                        class="action"
                        [attr.aria-label]="entry.name + ' を編集'"
                        [disabled]="isBusy()"
                        (click)="editEntry.emit(entry)"
                      >
                        編集
                      </button>
                      <button
                        fuiButton
                        type="button"
                        appearance="subtle"
                        size="small"
                        class="action delete"
                        [attr.aria-label]="entry.name + ' を削除'"
                        [disabled]="isBusy()"
                        (click)="deleteEntry.emit(entry.id)"
                      >
                        削除
                      </button>
                    </span>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <fui-dialog [open]="noteEntry() !== null" (openChange)="!$event && noteEntry.set(null)">
          <ng-template fuiDialogSurface>
            <fui-dialog-body>
              <fui-dialog-title>
                {{ noteEntry() ? noteEntry()?.name + ' の備考' : '備考' }}
              </fui-dialog-title>
              <fui-dialog-content class="note" data-testid="function-note-dialog-content">{{
                noteEntry()?.note
              }}</fui-dialog-content>
              <fui-dialog-actions>
                <button fuiButton type="button" appearance="primary" (click)="noteEntry.set(null)">
                  閉じる
                </button>
              </fui-dialog-actions>
            </fui-dialog-body>
          </ng-template>
        </fui-dialog>
      </section>
    }
  `,
  styles: `
    :host {
      display: contents;
    }
    .surface,
    .empty {
      background-color: var(--colorNeutralBackground1);
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      border-radius: var(--borderRadiusLarge);
    }
    .surface {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      box-shadow: var(--shadow2);
    }
    .empty {
      flex: 1;
      min-height: 160px;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: var(--spacingHorizontalXXL);
      color: var(--colorNeutralForeground3);
      text-align: center;
    }
    .bar {
      flex-shrink: 0;
      display: flex;
      align-items: center;
      gap: var(--spacingHorizontalS);
      padding: var(--spacingVerticalS) var(--spacingHorizontalL);
      border-bottom: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
    }
    .scroller {
      flex: 1;
      min-height: 140px;
      overflow: auto;
    }
    table {
      width: 100%;
      table-layout: fixed;
    }
    thead {
      position: sticky;
      top: 0;
      z-index: 1;
      background-color: var(--colorNeutralBackground2);
    }
    .name {
      display: block;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .center,
    .actions {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .actions {
      justify-content: flex-end;
      gap: var(--spacingHorizontalXS);
    }
    .action {
      min-width: 0;
    }
    .numeric {
      display: block;
      width: 100%;
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .fp {
      color: var(--colorBrandForeground1);
    }
    .no-note {
      color: var(--colorNeutralForeground4);
    }
    .delete {
      color: var(--colorPaletteRedForeground1);
    }
    .note {
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
  `
})
export class FunctionEntryTableComponent {
  readonly entries = input.required<FunctionEntry[]>()
  readonly isBusy = input.required<boolean>()
  readonly editEntry = output<FunctionEntry>()
  readonly deleteEntry = output<string>()

  protected readonly noteEntry = signal<FunctionEntry | null>(null)
  protected readonly colors = DIFFICULTY_COLORS
}

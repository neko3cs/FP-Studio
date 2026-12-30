import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core'
import { FormField } from '@angular/forms/signals'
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
import { FuiField, FuiFieldLabel } from '@neko3cs/ngx-fluentui-angular/field'
import { FuiInput } from '@neko3cs/ngx-fluentui-angular/input'
import { FuiSelect } from '@neko3cs/ngx-fluentui-angular/select'
import { FuiTextarea } from '@neko3cs/ngx-fluentui-angular/textarea'

import { FUNCTION_TYPES } from '../../domain/fp'
import type { FunctionEntryForm } from '../../forms/function-entry-form'
import { DIFFICULTY_COLORS } from './difficulty-colors'

type HelpTopic = 'functionType' | 'det' | 'reference'

const HELP_TITLES: Record<HelpTopic, string> = {
  functionType: 'Function Type とは？',
  det: 'DET とは？',
  reference: 'FTR/RET とは？'
}

@Component({
  selector: 'app-function-entry-form',
  imports: [
    FormField,
    FuiBadge,
    FuiButton,
    FuiDialog,
    FuiDialogActions,
    FuiDialogBody,
    FuiDialogContent,
    FuiDialogSurface,
    FuiDialogTitle,
    FuiField,
    FuiFieldLabel,
    FuiInput,
    FuiSelect,
    FuiTextarea
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="surface" [class.editing]="form().isEditing()">
      <button
        fuiButton
        type="button"
        appearance="subtle"
        class="header-button"
        aria-controls="function-entry-form-content"
        data-testid="function-form-accordion-button"
        [attr.aria-expanded]="isOpen()"
        [attr.aria-label]="headingLabel()"
        (click)="isCollapsed.set(!isCollapsed())"
      >
        <span class="header-content">
          <h3 class="section-title" [attr.aria-label]="headingLabel()">
            {{ form().isEditing() ? '機能を編集' : '機能を追加' }}
          </h3>
          <fui-badge
            shape="rounded"
            class="preview"
            data-testid="function-preview"
            [appearance]="form().preview() ? 'tint' : 'outline'"
            [color]="previewColor()"
          >
            @if (form().preview(); as preview) {
              {{ preview.difficulty }} / {{ preview.functionPoints }} FP
            } @else {
              入力待ち
            }
          </fui-badge>
        </span>
        <span class="chevron" [class.open]="isOpen()">▾</span>
      </button>

      @if (isOpen()) {
        <form class="panel" id="function-entry-form-content" (submit)="onSubmit($event)">
          <div class="grid">
            <fui-field label="機能名">
              <fui-input
                data-testid="function-name-input"
                placeholder="例: 顧客登録、売上照会"
                [formField]="form().fields.name"
              />
            </fui-field>
            <fui-field>
              <span fuiFieldLabel class="field-label">
                <span>Function Type</span>
                <button
                  fuiButton
                  type="button"
                  appearance="subtle"
                  size="small"
                  class="help-button"
                  data-testid="function-help-button-functionType"
                  aria-label="Function Type の説明"
                  [disabled]="isBusy()"
                  (click)="activeHelp.set('functionType')"
                >
                  ?
                </button>
              </span>
              <fui-select
                data-testid="function-type-select"
                [formField]="form().fields.functionType"
              >
                @for (type of types; track type) {
                  <option [value]="type">{{ type }}</option>
                }
              </fui-select>
            </fui-field>
            <fui-field>
              <span fuiFieldLabel class="field-label">
                <span>DET</span>
                <button
                  fuiButton
                  type="button"
                  appearance="subtle"
                  size="small"
                  class="help-button"
                  data-testid="function-help-button-det"
                  aria-label="DET の説明"
                  [disabled]="isBusy()"
                  (click)="activeHelp.set('det')"
                >
                  ?
                </button>
              </span>
              <fui-input
                data-testid="det-input"
                inputMode="numeric"
                [formField]="form().fields.det"
              />
            </fui-field>
            <fui-field>
              <span fuiFieldLabel class="field-label">
                <span>{{ form().referenceLabel() }}</span>
                <button
                  fuiButton
                  type="button"
                  appearance="subtle"
                  size="small"
                  class="help-button"
                  data-testid="function-help-button-reference"
                  aria-label="FTR/RET の説明"
                  [disabled]="isBusy()"
                  (click)="activeHelp.set('reference')"
                >
                  ?
                </button>
              </span>
              <fui-input
                data-testid="reference-count-input"
                inputMode="numeric"
                [formField]="form().fields.referenceCount"
              />
            </fui-field>
          </div>

          <div class="bottom-row">
            <fui-field class="note-field" label="備考">
              <fui-textarea
                data-testid="function-note-input"
                placeholder="判断根拠や対象画面などをメモ"
                resize="none"
                [rows]="1"
                [formField]="form().fields.note"
              />
            </fui-field>
            <div class="actions">
              @if (form().isEditing()) {
                <button
                  fuiButton
                  type="button"
                  data-testid="cancel-edit-button"
                  [disabled]="isBusy()"
                  (click)="cancelEdit.emit()"
                >
                  編集をキャンセル
                </button>
              }
              <button
                fuiButton
                type="submit"
                appearance="primary"
                data-testid="add-function-button"
                [disabled]="isBusy() || !form().canSubmit()"
              >
                {{ form().isEditing() ? '変更を保存' : '機能を追加' }}
              </button>
            </div>
          </div>
        </form>

        <fui-dialog
          data-testid="function-help-dialog"
          [open]="activeHelp() !== null"
          (openChange)="!$event && activeHelp.set(null)"
        >
          <ng-template fuiDialogSurface>
            <fui-dialog-body>
              <fui-dialog-title data-testid="function-help-dialog-title">
                {{ helpTitle() }}
              </fui-dialog-title>
              <fui-dialog-content data-testid="function-help-dialog-description">
                @switch (activeHelp()) {
                  @case ('functionType') {
                    <div class="help-body">
                      <p>
                        Function Type
                        は、機能を入力処理/出力処理/参照処理/内部データ/外部データのどこに当てはまるかで分類するものです。
                      </p>
                      <table class="help-table">
                        <thead>
                          <tr>
                            <th>種類</th>
                            <th>内容</th>
                            <th>例</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            <td>
                              <strong>EI（External Input）</strong>
                            </td>
                            <td>ユーザーや外部バッチからシステムが受け取る入力処理</td>
                            <td>設定・登録フォーム、受注データ取り込み</td>
                          </tr>
                          <tr>
                            <td>
                              <strong>EO（External Output）</strong>
                            </td>
                            <td>処理結果を画面や帳票として出力する処理</td>
                            <td>期間別集計帳票、発送完了画面</td>
                          </tr>
                          <tr>
                            <td>
                              <strong>EQ（External Inquiry）</strong>
                            </td>
                            <td>画面で既存データを検索・参照するだけの機能</td>
                            <td>データベース検索画面、取引履歴照会</td>
                          </tr>
                          <tr>
                            <td>
                              <strong>ILF（Internal Logical File）</strong>
                            </td>
                            <td>アプリ内で保持し管理するマスタやトランザクションデータ</td>
                            <td>顧客マスタ、受注・請求の内部ファイル</td>
                          </tr>
                          <tr>
                            <td>
                              <strong>EIF（External Interface File）</strong>
                            </td>
                            <td>他システムや部署に提供する読み取り専用のデータ</td>
                            <td>他システム連携用の仕入先参照、外部レポート</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  }
                  @case ('det') {
                    <div class="help-body">
                      <p>
                        <strong>内容:</strong> Data Element
                        Type。1つの機能の中で識別できる固有のデータ項目の数で、数字が大きいほど処理が複雑になります。
                      </p>
                      <p>
                        <strong>例:</strong>
                        顧客登録処理なら「氏名」「住所」「連絡先」など複数の入力項目が判別されると
                        DET は増えます。
                      </p>
                    </div>
                  }
                  @case ('reference') {
                    <div class="help-body">
                      <p>
                        FP法では、データファンクション（ILF・EIF）の内部構造を見る指標として FTR と
                        RET
                        を使い、それぞれトランザクション視点とデータ視点の両方から難易度を評価します。
                      </p>
                      <p>
                        <strong>FTR（File Type Referenced）</strong
                        >：トランザクション（EI/EO/EQ）が読み書きする ILF または EIF
                        の数を数えます。処理がどれだけ多くのデータを参照するかを示すため、扱うデータ種類の多さが分かります。
                      </p>
                      <p>
                        <strong>RET（Record Element Type）</strong>：ILF・EIF
                        の中にある論理的なレコードのまとまり（サブグループ）の数を数えます。ファイル内の構造が複雑なほど
                        RET が増え、必要な情報がどれだけ細かく分かれているかが分かります。
                      </p>
                      <p>
                        <strong>例：</strong>
                        注文情報を扱う処理が「顧客ファイル」と「注文ファイル」を参照すれば
                        FTR=2、注文ファイルが「ヘッダ」と「明細」の 2種類のレコードを持つなら RET=2
                        になります。
                      </p>
                    </div>
                  }
                }
              </fui-dialog-content>
              <fui-dialog-actions>
                <button
                  fuiButton
                  type="button"
                  appearance="primary"
                  data-testid="function-help-dialog-close"
                  (click)="activeHelp.set(null)"
                >
                  閉じる
                </button>
              </fui-dialog-actions>
            </fui-dialog-body>
          </ng-template>
        </fui-dialog>
      }
    </section>
  `,
  styles: `
    :host {
      display: contents;
    }
    .surface {
      flex-shrink: 0;
      display: flex;
      flex-direction: column;
      background-color: var(--colorNeutralBackground1);
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      border-radius: var(--borderRadiusLarge);
      box-shadow: var(--shadow2);
    }
    .surface.editing {
      border-color: var(--colorBrandStroke1);
    }
    .header-button {
      width: 100%;
      justify-content: space-between;
      min-height: 44px;
      padding: var(--spacingVerticalXS) var(--spacingHorizontalL);
      border-radius: var(--borderRadiusLarge);
      font-weight: var(--fontWeightRegular);
    }
    .editing .header-button {
      background-color: var(--colorBrandBackground2);
      border-bottom-left-radius: 0;
      border-bottom-right-radius: 0;
    }
    .header-content {
      min-width: 0;
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: var(--spacingHorizontalM);
    }
    .section-title {
      margin: 0;
      font-size: var(--fontSizeBase300);
      line-height: var(--lineHeightBase300);
      font-weight: var(--fontWeightSemibold);
    }
    .preview {
      max-width: 100%;
      font-variant-numeric: tabular-nums;
    }
    .chevron {
      display: inline-block;
      color: var(--colorNeutralForeground3);
      transition: transform var(--durationFast);
    }
    .chevron.open {
      transform: rotate(180deg);
    }
    .panel {
      display: flex;
      flex-direction: column;
      gap: var(--spacingVerticalS);
      padding: var(--spacingVerticalM) var(--spacingHorizontalL);
      border-top: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
    }
    .grid {
      display: grid;
      gap: var(--spacingHorizontalM);
      grid-template-columns: minmax(0, 2.2fr) minmax(0, 1fr) minmax(0, 0.75fr) minmax(0, 0.75fr);
    }
    .grid fui-field {
      grid-template-columns: minmax(0, 1fr);
    }
    .grid fui-field,
    .grid fui-input,
    .grid fui-select {
      width: 100%;
      min-width: 0;
    }
    .field-label {
      display: inline-flex;
      align-items: center;
      gap: var(--spacingHorizontalXS);
    }
    .help-button {
      min-width: 20px;
      width: 20px;
      height: 20px;
      padding: 0;
      border-radius: var(--borderRadiusCircular);
      font-size: var(--fontSizeBase100);
    }
    .bottom-row {
      display: flex;
      align-items: flex-end;
      gap: var(--spacingHorizontalM);
    }
    .note-field {
      flex: 1;
      min-width: 0;
    }
    .actions {
      flex-shrink: 0;
      display: flex;
      align-items: center;
      gap: var(--spacingHorizontalS);
    }
    .help-body {
      display: flex;
      flex-direction: column;
      gap: var(--spacingVerticalS);
    }
    .help-body p {
      margin: 0;
    }
    .help-table {
      width: 100%;
      border-collapse: collapse;
      font-size: var(--fontSizeBase200);
    }
    .help-table th,
    .help-table td {
      padding: var(--spacingVerticalXS) var(--spacingHorizontalS);
      border-bottom: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      text-align: left;
      vertical-align: top;
    }
    .help-table th {
      border-bottom-color: var(--colorNeutralStroke1);
      background-color: var(--colorNeutralBackground2);
    }
  `
})
export class FunctionEntryFormComponent {
  readonly form = input.required<FunctionEntryForm>()
  readonly projectName = input.required<string>()
  readonly isBusy = input.required<boolean>()
  readonly save = output<void>()
  readonly cancelEdit = output<void>()

  protected readonly types = FUNCTION_TYPES
  protected readonly isCollapsed = signal(false)
  protected readonly activeHelp = signal<HelpTopic | null>(null)
  // 編集中は折りたたまない。
  protected readonly isOpen = computed(() => this.form().isEditing() || !this.isCollapsed())
  protected readonly headingLabel = computed(
    () => `${this.projectName()} の機能を${this.form().isEditing() ? '編集' : '追加'}`
  )
  protected readonly helpTitle = computed(() => {
    const topic = this.activeHelp()
    return topic ? HELP_TITLES[topic] : ''
  })
  protected readonly previewColor = computed(() => {
    const preview = this.form().preview()
    return preview ? DIFFICULTY_COLORS[preview.difficulty] : 'subtle'
  })

  protected onSubmit(event: Event): void {
    event.preventDefault()
    // 送信ボタンの無効化を経ない submit でも、保存できない状態では要求しない。
    if (this.isBusy() || !this.form().canSubmit()) return
    this.save.emit()
  }
}

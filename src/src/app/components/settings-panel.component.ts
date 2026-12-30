import { ChangeDetectionStrategy, Component, input, output } from '@angular/core'
import { FormField } from '@angular/forms/signals'
import { FuiBadge } from '@neko3cs/ngx-fluentui-angular/badge'
import { FuiButton } from '@neko3cs/ngx-fluentui-angular/button'
import { FuiField } from '@neko3cs/ngx-fluentui-angular/field'
import { FuiInput } from '@neko3cs/ngx-fluentui-angular/input'
import {
  FuiTable,
  FuiTableBody,
  FuiTableCell,
  FuiTableHeader,
  FuiTableHeaderCell,
  FuiTableRow
} from '@neko3cs/ngx-fluentui-angular/table'
import { FuiText } from '@neko3cs/ngx-fluentui-angular/text'

import {
  COMPLEXITY_LEVELS,
  FUNCTION_TYPES,
  getReferenceLabel,
  type StudioSettings
} from '../../domain/fp'
import type { ProductivityForm } from '../../forms/productivity-form'

@Component({
  selector: 'app-settings-panel',
  imports: [
    FormField,
    FuiBadge,
    FuiButton,
    FuiField,
    FuiInput,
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
    <div class="scroller">
      <div class="container">
        <header class="title-group">
          <h1 fuiText preset="title2">設定</h1>
          <span fuiText preset="body2" class="muted">
            デフォルト生産性の設定と、IFPUG の難易度ルールと重みの参照値です。
          </span>
        </header>

        <section class="section">
          <div class="title-group">
            <h2 fuiText preset="subtitle2">デフォルト生産性</h2>
            <span fuiText preset="caption1" class="muted">
              以後に新規作成するプロジェクトの生産性になります。既存のプロジェクトは変わりません。
            </span>
          </div>
          <form class="productivity-row" (submit)="onSubmit($event)">
            <fui-field class="field" label="デフォルト生産性 (人日 / FP)">
              <fui-input
                data-testid="default-productivity-input"
                inputMode="decimal"
                [formField]="form().fields.productivity"
              />
            </fui-field>
            <button
              fuiButton
              type="submit"
              appearance="primary"
              data-testid="default-productivity-save-button"
              [disabled]="isBusy() || !form().canSubmit()"
            >
              値を更新
            </button>
          </form>
        </section>

        <!-- IFPUG 標準のルールと重みは読み取り専用。入力欄を置かない。 -->
        <section class="section">
          <div class="section-header">
            <div class="title-group">
              <h2 fuiText preset="subtitle2">難易度ルール</h2>
              <span fuiText preset="caption1" class="muted">IFPUG 標準ルール</span>
            </div>
            <fui-badge appearance="tint" color="subtle" shape="rounded" size="small">
              読み取り専用
            </fui-badge>
          </div>
          <div class="table-wrapper">
            <table fuiTable size="small">
              <thead fuiTableHeader>
                <tr fuiTableRow>
                  <th fuiTableHeaderCell>機能種別</th>
                  @for (label of ruleColumns; track label) {
                    <th fuiTableHeaderCell><span class="numeric">{{ label }}</span></th>
                  }
                </tr>
              </thead>
              <tbody fuiTableBody>
                @for (rule of settings().difficultyRules; track rule.functionType) {
                  <tr fuiTableRow>
                    <td fuiTableCell>
                      <span fuiText preset="body1Strong">
                        {{ rule.functionType }}（{{ referenceLabel(rule.functionType) }}）
                      </span>
                    </td>
                    <td fuiTableCell><span class="numeric">{{ rule.det[0] }}</span></td>
                    <td fuiTableCell><span class="numeric">{{ rule.det[1] }}</span></td>
                    <td fuiTableCell><span class="numeric">{{ rule.reference[0] }}</span></td>
                    <td fuiTableCell><span class="numeric">{{ rule.reference[1] }}</span></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>

        <section class="section">
          <div class="section-header">
            <div class="title-group">
              <h2 fuiText preset="subtitle2">重み</h2>
              <span fuiText preset="caption1" class="muted">IFPUG デフォルト重み</span>
            </div>
            <fui-badge appearance="tint" color="subtle" shape="rounded" size="small">
              読み取り専用
            </fui-badge>
          </div>
          <div class="table-wrapper">
            <table fuiTable size="small">
              <thead fuiTableHeader>
                <tr fuiTableRow>
                  <th fuiTableHeaderCell>機能種別</th>
                  @for (level of levels; track level) {
                    <th fuiTableHeaderCell><span class="numeric">{{ level }}</span></th>
                  }
                </tr>
              </thead>
              <tbody fuiTableBody>
                @for (type of types; track type) {
                  <tr fuiTableRow>
                    <td fuiTableCell><span fuiText preset="body1Strong">{{ type }}</span></td>
                    @for (level of levels; track level) {
                      <td fuiTableCell>
                        <span class="numeric">{{ settings().weightTable[type][level] }}</span>
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  `,
  styles: `
    :host {
      display: contents;
    }
    .scroller {
      width: 100%;
      height: 100%;
      box-sizing: border-box;
      overflow-y: auto;
      padding: var(--spacingVerticalXL) var(--spacingHorizontalXXL) var(--spacingVerticalXXL);
    }
    .container {
      max-width: 880px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: var(--spacingVerticalL);
    }
    h1,
    h2 {
      margin: 0;
    }
    .title-group {
      display: flex;
      flex-direction: column;
      gap: var(--spacingVerticalXXS);
    }
    .muted {
      color: var(--colorNeutralForeground3);
    }
    .section {
      display: flex;
      flex-direction: column;
      gap: var(--spacingVerticalM);
      padding: var(--spacingVerticalL) var(--spacingHorizontalL);
      background-color: var(--colorNeutralBackground1);
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      border-radius: var(--borderRadiusLarge);
      box-shadow: var(--shadow2);
    }
    .section-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: var(--spacingHorizontalM);
    }
    .productivity-row {
      display: flex;
      align-items: flex-end;
      flex-wrap: wrap;
      gap: var(--spacingHorizontalM);
    }
    .field {
      min-width: 240px;
    }
    .table-wrapper {
      overflow-x: auto;
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      border-radius: var(--borderRadiusMedium);
    }
    .numeric {
      display: block;
      width: 100%;
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
  `
})
export class SettingsPanelComponent {
  readonly settings = input.required<StudioSettings>()
  readonly form = input.required<ProductivityForm>()
  readonly isBusy = input.required<boolean>()
  readonly save = output<void>()

  protected readonly ruleColumns = ['DET 最小', 'DET 最大', '参照数 最小', '参照数 最大']
  protected readonly levels = COMPLEXITY_LEVELS
  protected readonly types = FUNCTION_TYPES
  protected readonly referenceLabel = getReferenceLabel

  protected onSubmit(event: Event): void {
    event.preventDefault()
    // 送信ボタンの無効化を経ない submit でも、保存できない状態では要求しない。
    if (this.isBusy() || !this.form().canSubmit()) return
    this.save.emit()
  }
}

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
} from '../../../domain/fp'
import type { ProductivityForm } from '../../../forms/productivity-form'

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
  templateUrl: './settings-panel.component.html',
  styleUrl: './settings-panel.component.scss'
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
}

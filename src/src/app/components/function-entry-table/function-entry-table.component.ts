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

import type { FunctionEntry } from '../../../domain/fp'
import { DIFFICULTY_COLORS } from '../difficulty-colors'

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
  templateUrl: './function-entry-table.component.html',
  styleUrl: './function-entry-table.component.scss'
})
export class FunctionEntryTableComponent {
  readonly entries = input.required<FunctionEntry[]>()
  readonly isBusy = input.required<boolean>()
  readonly editEntry = output<FunctionEntry>()
  readonly deleteEntry = output<string>()

  protected readonly noteEntry = signal<FunctionEntry | null>(null)
  protected readonly colors = DIFFICULTY_COLORS
}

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

import { FUNCTION_TYPES } from '../../../domain/fp'
import type { FunctionEntryForm } from '../../../forms/function-entry-form'
import { DIFFICULTY_COLORS } from '../difficulty-colors'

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
  templateUrl: './function-entry-form.component.html',
  styleUrl: './function-entry-form.component.scss'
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
}

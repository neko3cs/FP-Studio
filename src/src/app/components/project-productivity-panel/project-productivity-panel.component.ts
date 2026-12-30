import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core'
import { FormField } from '@angular/forms/signals'
import { FuiBadge } from '@neko3cs/ngx-fluentui-angular/badge'
import { FuiButton } from '@neko3cs/ngx-fluentui-angular/button'
import { FuiField } from '@neko3cs/ngx-fluentui-angular/field'
import { FuiInput } from '@neko3cs/ngx-fluentui-angular/input'
import { FuiText } from '@neko3cs/ngx-fluentui-angular/text'

import type { ProductivityForm } from '../../../forms/productivity-form'

@Component({
  selector: 'app-project-productivity-panel',
  imports: [FormField, FuiBadge, FuiButton, FuiField, FuiInput, FuiText],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './project-productivity-panel.component.html',
  styleUrl: './project-productivity-panel.component.scss'
})
export class ProjectProductivityPanelComponent {
  readonly form = input.required<ProductivityForm>()
  readonly isBusy = input.required<boolean>()
  readonly save = output<void>()
  protected readonly isOpen = signal(false)
}

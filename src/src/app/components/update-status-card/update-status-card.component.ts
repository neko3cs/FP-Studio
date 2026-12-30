import { ChangeDetectionStrategy, Component, input, output } from '@angular/core'
import { FuiBadge } from '@neko3cs/ngx-fluentui-angular/badge'
import { FuiButton } from '@neko3cs/ngx-fluentui-angular/button'
import { FuiText } from '@neko3cs/ngx-fluentui-angular/text'

import type { UpdateState } from '../../../domain/update'

@Component({
  selector: 'app-update-status-card',
  imports: [FuiBadge, FuiButton, FuiText],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './update-status-card.component.html',
  styleUrl: './update-status-card.component.scss'
})
export class UpdateStatusCardComponent {
  readonly state = input.required<UpdateState>()
  readonly checkForUpdates = output<void>()
  readonly installUpdate = output<void>()
  readonly openReleasePage = output<void>()
}

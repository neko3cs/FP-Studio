import { ChangeDetectionStrategy, Component, input, output } from '@angular/core'
import { FuiButton, FuiButtonIcon } from '@neko3cs/ngx-fluentui-angular/button'
import { FuiText } from '@neko3cs/ngx-fluentui-angular/text'
import { FuiTooltip } from '@neko3cs/ngx-fluentui-angular/tooltip'

import type { AppView } from '../../../services/app-state.service'

const MENU_ITEMS: { view: AppView; testId: string; label: string }[] = [
  { view: 'workspace', testId: 'side-menu-projects', label: 'プロジェクト' },
  { view: 'settings', testId: 'side-menu-settings', label: '設定' }
]

@Component({
  selector: 'app-navigation',
  imports: [FuiButton, FuiButtonIcon, FuiText, FuiTooltip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app-navigation.component.html',
  styleUrl: './app-navigation.component.scss'
})
export class AppNavigationComponent {
  readonly selectedView = input.required<AppView>()
  readonly isOpen = input.required<boolean>()
  readonly viewChange = output<AppView>()
  readonly toggleOpen = output<void>()
  protected readonly items = MENU_ITEMS
}

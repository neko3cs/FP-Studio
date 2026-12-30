import { ChangeDetectionStrategy, Component, type OnInit, inject, signal } from '@angular/core'
import { FuiCard } from '@neko3cs/ngx-fluentui-angular/card'
import { FuiMessageBar, FuiMessageBarBody } from '@neko3cs/ngx-fluentui-angular/message-bar'
import { FuiSpinner } from '@neko3cs/ngx-fluentui-angular/spinner'
import { FuiText } from '@neko3cs/ngx-fluentui-angular/text'
import { FluentProvider } from '@neko3cs/ngx-fluentui-angular/theme'

import { AppErrorService } from '../services/app-error.service'
import { AppStateService } from '../services/app-state.service'
import { ColorSchemeService } from '../services/color-scheme.service'
import { AppNavigationComponent } from './components/app-navigation/app-navigation.component'
import { EmptyProjectStateComponent } from './components/empty-project-state/empty-project-state.component'
import { FunctionEntryFormComponent } from './components/function-entry-form/function-entry-form.component'
import { FunctionEntryTableComponent } from './components/function-entry-table/function-entry-table.component'
import { ProjectProductivityPanelComponent } from './components/project-productivity-panel/project-productivity-panel.component'
import { ProjectSidebarComponent } from './components/project-sidebar/project-sidebar.component'
import { ProjectSummaryCardsComponent } from './components/project-summary-cards/project-summary-cards.component'
import { RendererErrorFallbackComponent } from './components/renderer-error-fallback/renderer-error-fallback.component'
import { SettingsPanelComponent } from './components/settings-panel/settings-panel.component'
import { UpdateStatusCardComponent } from './components/update-status-card/update-status-card.component'

@Component({
  selector: 'app-root',
  imports: [
    FluentProvider,
    FuiCard,
    FuiMessageBar,
    FuiMessageBarBody,
    FuiSpinner,
    FuiText,
    AppNavigationComponent,
    EmptyProjectStateComponent,
    FunctionEntryFormComponent,
    FunctionEntryTableComponent,
    ProjectProductivityPanelComponent,
    ProjectSidebarComponent,
    ProjectSummaryCardsComponent,
    RendererErrorFallbackComponent,
    SettingsPanelComponent,
    UpdateStatusCardComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss'
})
export class AppComponent implements OnInit {
  protected readonly state = inject(AppStateService)
  protected readonly errors = inject(AppErrorService)
  protected readonly colorScheme = inject(ColorSchemeService)
  protected readonly isNavOpen = signal(false)

  ngOnInit(): void {
    this.state.start()
  }
}

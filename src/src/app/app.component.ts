import { ChangeDetectionStrategy, Component, type OnInit, inject, signal } from '@angular/core'
import { FuiCard } from '@neko3cs/ngx-fluentui-angular/card'
import { FuiMessageBar, FuiMessageBarBody } from '@neko3cs/ngx-fluentui-angular/message-bar'
import { FuiSpinner } from '@neko3cs/ngx-fluentui-angular/spinner'
import { FuiText } from '@neko3cs/ngx-fluentui-angular/text'
import { FluentProvider } from '@neko3cs/ngx-fluentui-angular/theme'

import { AppErrorService } from '../services/app-error.service'
import { AppStateService } from '../services/app-state.service'
import { ColorSchemeService } from '../services/color-scheme.service'
import { AppNavigationComponent } from './components/app-navigation.component'
import { EmptyProjectStateComponent } from './components/empty-project-state.component'
import { FunctionEntryFormComponent } from './components/function-entry-form.component'
import { FunctionEntryTableComponent } from './components/function-entry-table.component'
import { ProjectProductivityPanelComponent } from './components/project-productivity-panel.component'
import { ProjectSidebarComponent } from './components/project-sidebar.component'
import { ProjectSummaryCardsComponent } from './components/project-summary-cards.component'
import { RendererErrorFallbackComponent } from './components/renderer-error-fallback.component'
import { SettingsPanelComponent } from './components/settings-panel.component'
import { UpdateStatusCardComponent } from './components/update-status-card.component'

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
  template: `
    <fui-fluent-provider [theme]="colorScheme.theme()">
      @if (errors.fatalError(); as fatalError) {
        <app-renderer-error-fallback [error]="fatalError" />
      } @else if (state.isLoading()) {
        <div class="loading-shell">
          <fui-card appearance="filled-alternative" class="loading-card">
            <h1 fuiText preset="title2">FP Studio</h1>
            <fui-spinner size="medium" />
            <span fuiText preset="body1">ローカルデータを読み込んでいます…</span>
          </fui-card>
        </div>
      } @else {
        <div class="shell" data-testid="fp-studio-app">
          <app-navigation
            [selectedView]="state.view()"
            [isOpen]="isNavOpen()"
            (viewChange)="state.view.set($event)"
            (toggleOpen)="isNavOpen.set(!isNavOpen())"
          />
          <div class="workspace">
            @if (state.errorMessage(); as errorMessage) {
              <div class="error-banner">
                <fui-message-bar data-testid="app-error-message" intent="error">
                  <fui-message-bar-body>{{ errorMessage }}</fui-message-bar-body>
                </fui-message-bar>
              </div>
            }

            @if (state.view() === 'workspace') {
              <div class="project-grid">
                <app-project-sidebar
                  [form]="state.projectForm"
                  [isBusy]="state.isBusy()"
                  [projects]="state.projects()"
                  [selectedProjectId]="state.selectedProjectId()"
                  (createProject)="state.createProject()"
                  (duplicateProject)="state.duplicateProject($event)"
                  (renameProject)="state.renameProject($event.projectId, $event.name)"
                  (deleteProject)="state.deleteProject($event)"
                  (exportProject)="state.exportProjectToExcel($event)"
                  (selectProject)="state.selectProject($event)"
                />
                <main class="main">
                  @if (state.selectedProject(); as project) {
                    <div class="content">
                      <app-project-summary-cards [project]="project" />
                      <app-project-productivity-panel
                        [form]="state.productivityForm"
                        [isBusy]="state.isBusy()"
                        (save)="state.updateProjectProductivity()"
                      />
                      <app-function-entry-form
                        [form]="state.entryForm"
                        [isBusy]="state.isBusy()"
                        [projectName]="project.name"
                        (save)="state.submitFunctionEntry()"
                        (cancelEdit)="state.cancelEditingFunctionEntry()"
                      />
                      <app-function-entry-table
                        [entries]="project.entries"
                        [isBusy]="state.isBusy()"
                        (editEntry)="state.startEditingFunctionEntry($event)"
                        (deleteEntry)="state.deleteFunctionEntry($event)"
                      />
                    </div>
                  } @else {
                    <app-empty-project-state />
                  }
                </main>
              </div>
            } @else {
              <div class="settings-container">
                <app-settings-panel
                  [settings]="state.studioSettings()"
                  [form]="state.defaultProductivityForm"
                  [isBusy]="state.isBusy()"
                  (save)="state.updateDefaultProductivity()"
                />
              </div>
            }
          </div>
          @if (state.updateState().status !== 'idle') {
            <div class="update-toast">
              <app-update-status-card
                [state]="state.updateState()"
                (checkForUpdates)="state.checkForUpdates()"
                (installUpdate)="state.installUpdate()"
                (openReleasePage)="state.openReleasePage()"
              />
            </div>
          }
        </div>
      }
    </fui-fluent-provider>
  `,
  styles: `
    fui-fluent-provider {
      display: block;
      height: 100%;
    }
    .loading-shell {
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      background-color: var(--colorNeutralBackground2);
    }
    .loading-card {
      min-width: 320px;
      max-width: 420px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--spacingVerticalM);
      padding: var(--spacingHorizontalXXL);
    }
    .loading-card h1 {
      margin: 0;
    }
    .shell {
      position: relative;
      height: 100%;
      display: flex;
      overflow: hidden;
      background-color: var(--colorNeutralBackground2);
      color: var(--colorNeutralForeground1);
    }
    .workspace {
      flex: 1;
      min-width: 0;
      min-height: 0;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .error-banner {
      padding: var(--spacingVerticalS) var(--spacingHorizontalL);
      border-bottom: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
    }
    .project-grid {
      flex: 1;
      min-height: 0;
      display: grid;
      grid-template-columns: 300px minmax(0, 1fr);
      grid-template-rows: minmax(0, 1fr);
      overflow: hidden;
    }
    .settings-container {
      flex: 1;
      min-height: 0;
      display: flex;
      overflow: hidden;
    }
    .main {
      min-width: 0;
      min-height: 0;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .content {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
      gap: var(--spacingVerticalM);
      overflow: hidden;
      padding: var(--spacingVerticalL) var(--spacingHorizontalXL);
    }
    .update-toast {
      position: fixed;
      bottom: var(--spacingVerticalL);
      left: var(--spacingHorizontalL);
      z-index: 10;
      width: 320px;
    }
  `
})
export class AppComponent implements OnInit {
  protected readonly state = inject(AppStateService)
  protected readonly errors = inject(AppErrorService)
  protected readonly colorScheme = inject(ColorSchemeService)
  protected readonly isNavOpen = signal(false)

  ngOnInit(): void {
    document.getElementById('startup-fallback')?.remove()
    this.state.start()
  }
}

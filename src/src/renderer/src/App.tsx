import {
  Body1,
  Card,
  makeStyles,
  MessageBar,
  MessageBarBody,
  Spinner,
  Title2,
  tokens
} from '@fluentui/react-components'
import { useEffect, useState } from 'react'

import { EmptyProjectState } from './components/EmptyProjectState'
import { FunctionEntryForm } from './components/FunctionEntryForm'
import { FunctionEntryTable } from './components/FunctionEntryTable'
import { ProjectSidebar } from './components/ProjectSidebar'
import { ProjectSummaryCards } from './components/ProjectSummaryCards'
import { ProjectProductivityPanel } from './components/ProjectProductivityPanel'
import UpdateStatusCard from './components/UpdateStatusCard'
import { AppNavigation } from './components/AppNavigation'
import { SettingsPanel } from './components/SettingsPanel'
import { useFpStudioApp } from './hooks/useFpStudioApp'

const useStyles = makeStyles({
  shell: {
    position: 'relative',
    height: '100%',
    display: 'flex',
    backgroundColor: tokens.colorNeutralBackground2,
    color: tokens.colorNeutralForeground1,
    overflow: 'hidden'
  },
  workspace: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden'
  },
  errorBanner: {
    paddingTop: tokens.spacingVerticalS,
    paddingRight: tokens.spacingHorizontalL,
    paddingBottom: tokens.spacingVerticalS,
    paddingLeft: tokens.spacingHorizontalL,
    backgroundColor: tokens.colorNeutralBackground2,
    borderBottom: `1px solid ${tokens.colorNeutralStroke2}`
  },
  projectGrid: {
    flex: 1,
    minHeight: 0,
    display: 'grid',
    gridTemplateColumns: '300px minmax(0, 1fr)',
    overflow: 'hidden'
  },
  settingsContainer: {
    flex: 1,
    minHeight: 0,
    display: 'flex',
    overflow: 'hidden',
    backgroundColor: tokens.colorNeutralBackground2
  },
  main: {
    minWidth: 0,
    minHeight: 0,
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    backgroundColor: tokens.colorNeutralBackground2
  },
  content: {
    minHeight: 0,
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
    paddingTop: tokens.spacingVerticalL,
    paddingRight: tokens.spacingHorizontalXL,
    paddingBottom: tokens.spacingVerticalL,
    paddingLeft: tokens.spacingHorizontalXL,
    overflow: 'hidden'
  },
  loadingShell: {
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: tokens.colorNeutralBackground2,
    padding: tokens.spacingHorizontalXXL
  },
  loadingCard: {
    minWidth: '320px',
    maxWidth: '420px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: tokens.spacingVerticalM,
    padding: tokens.spacingHorizontalXXL
  },
  toastContainer: {
    position: 'fixed',
    bottom: tokens.spacingVerticalL,
    left: tokens.spacingHorizontalL,
    zIndex: 10
  },
  toastWrapper: {
    width: '320px'
  }
})

function App(): React.JSX.Element {
  const styles = useStyles()
  const [activeView, setActiveView] = useState<'projects' | 'settings'>('projects')
  const [isNavOpen, setIsNavOpen] = useState(false)
  const {
    projects,
    selectedProject,
    selectedProjectId,
    projectForm,
    entryForm,
    projectProductivityForm,
    defaultProductivityForm,
    studioSettings,
    isLoading,
    isBusy,
    errorMessage,
    updateState,
    updateActions,
    actions
  } = useFpStudioApp()

  useEffect(() => {
    document.getElementById('startup-fallback')?.remove()
  }, [])

  if (isLoading) {
    return (
      <div className={styles.loadingShell}>
        <Card appearance="filled-alternative" className={styles.loadingCard}>
          <Title2 as="h1">FP Studio</Title2>
          <Spinner size="medium" />
          <Body1>ローカルデータを読み込んでいます…</Body1>
        </Card>
      </div>
    )
  }

  return (
    <div className={styles.shell} data-testid="fp-studio-app">
      <AppNavigation
        selectedView={activeView}
        onChange={setActiveView}
        isOpen={isNavOpen}
        onToggle={() => setIsNavOpen((prev) => !prev)}
      />
      <div className={styles.workspace}>
        {errorMessage ? (
          <div className={styles.errorBanner}>
            <MessageBar data-testid="app-error-message" intent="error">
              <MessageBarBody>{errorMessage}</MessageBarBody>
            </MessageBar>
          </div>
        ) : null}

        {activeView === 'projects' ? (
          <div className={styles.projectGrid}>
            <ProjectSidebar
              isBusy={isBusy}
              projectDescription={projectForm.values.description}
              projectName={projectForm.values.name}
              projects={projects}
              selectedProjectId={selectedProjectId}
              onCreateProject={actions.createProject}
              onDuplicateProject={actions.duplicateProject}
              onRenameProject={actions.renameProject}
              onDeleteProject={actions.deleteProject}
              onExportProjectToExcel={actions.exportProjectToExcel}
              onProjectFieldChange={projectForm.updateField}
              onSelectProject={actions.selectProject}
            />
            <main className={styles.main}>
              {selectedProject ? (
                <div className={styles.content}>
                  <ProjectSummaryCards project={selectedProject} />
                  <ProjectProductivityPanel
                    project={selectedProject}
                    productivity={projectProductivityForm.productivity}
                    canSubmit={projectProductivityForm.canSubmit}
                    isBusy={isBusy}
                    onChange={projectProductivityForm.updateValue}
                    onSubmit={actions.updateProjectProductivity}
                  />
                  <FunctionEntryForm
                    canSubmit={entryForm.canSubmit}
                    isBusy={isBusy}
                    isEditing={entryForm.isEditing}
                    onCancel={actions.cancelEditingFunctionEntry}
                    preview={entryForm.preview}
                    projectName={selectedProject.name}
                    values={entryForm.values}
                    onFieldChange={entryForm.updateField}
                    onSubmit={actions.submitFunctionEntry}
                  />
                  <FunctionEntryTable
                    entries={selectedProject.entries}
                    isBusy={isBusy}
                    onEditEntry={actions.startEditingFunctionEntry}
                    onDeleteEntry={actions.deleteFunctionEntry}
                  />
                </div>
              ) : (
                <EmptyProjectState />
              )}
            </main>
          </div>
        ) : (
          <div className={styles.settingsContainer}>
            <SettingsPanel
              settings={studioSettings}
              defaultProductivity={defaultProductivityForm.productivity}
              canSubmitDefaultProductivity={defaultProductivityForm.canSubmit}
              isBusy={isBusy}
              onDefaultProductivityChange={defaultProductivityForm.updateValue}
              onSubmitDefaultProductivity={actions.updateDefaultProductivity}
            />
          </div>
        )}
      </div>
      {updateState.status !== 'idle' && (
        <div className={styles.toastContainer}>
          <div className={styles.toastWrapper}>
            <UpdateStatusCard
              state={updateState}
              onCheckForUpdates={updateActions.checkForUpdates}
              onInstallUpdate={updateActions.installUpdate}
              onOpenReleasePage={updateActions.openReleasePage}
            />
          </div>
        </div>
      )}
    </div>
  )
}

export default App

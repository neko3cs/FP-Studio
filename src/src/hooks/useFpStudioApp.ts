import { useCallback, useEffect, useRef, useState } from 'react'

import * as studio from '../commands/studio'
import * as update from '../commands/update'
import type { UpdateState } from '../commands/update'
import { DEFAULT_STUDIO_SETTINGS } from '../domain/fp'
import type { FunctionEntry, ProjectDetail, ProjectSummary, StudioSettings } from '../domain/fp'

import { useFunctionEntryForm } from './useFunctionEntryForm'
import { useProjectForm } from './useProjectForm'
import { useProjectProductivityForm } from './useProjectProductivityForm'

interface UseFpStudioAppResult {
  projects: ProjectSummary[]
  selectedProject: ProjectDetail | null
  selectedProjectId: string | null
  projectForm: ReturnType<typeof useProjectForm>
  entryForm: ReturnType<typeof useFunctionEntryForm>
  projectProductivityForm: ReturnType<typeof useProjectProductivityForm>
  defaultProductivityForm: ReturnType<typeof useProjectProductivityForm>
  studioSettings: StudioSettings
  isLoading: boolean
  isBusy: boolean
  errorMessage: string | null
  updateState: UpdateState
  updateActions: {
    checkForUpdates: () => void
    installUpdate: () => void
    openReleasePage: () => void
  }
  actions: {
    createProject: () => void
    duplicateProject: (projectId: string) => void
    renameProject: (projectId: string, name: string) => void
    selectProject: (projectId: string) => void
    deleteProject: (projectId: string) => void
    submitFunctionEntry: () => void
    startEditingFunctionEntry: (entry: FunctionEntry) => void
    cancelEditingFunctionEntry: () => void
    deleteFunctionEntry: (entryId: string) => void
    updateProjectProductivity: () => void
    exportProjectToExcel: (projectId: string) => void
    updateDefaultProductivity: () => void
  }
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message
  }

  return '予期しないエラーが発生しました。'
}

export function useFpStudioApp(): UseFpStudioAppResult {
  const [studioSettings, setStudioSettings] = useState<StudioSettings>(DEFAULT_STUDIO_SETTINGS)
  const projectForm = useProjectForm()
  const entryForm = useFunctionEntryForm(studioSettings)
  const { editingEntryId, reset: resetEntry } = entryForm
  const projectProductivityForm = useProjectProductivityForm(1)
  const {
    productivity: projectProductivityValue,
    reset: resetProjectProductivity,
    sync: syncProjectProductivity
  } = projectProductivityForm
  // デフォルト生産性の入力も、プロジェクトの生産性と同じ規則（現在値から変化したときだけ保存できる）に従う
  const defaultProductivityForm = useProjectProductivityForm(
    DEFAULT_STUDIO_SETTINGS.defaultProductivity
  )
  const {
    productivity: defaultProductivityValue,
    reset: resetDefaultProductivity,
    sync: syncDefaultProductivity
  } = defaultProductivityForm
  const [projects, setProjects] = useState<ProjectSummary[]>([])
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null)
  const [selectedProject, setSelectedProject] = useState<ProjectDetail | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isBusy, setIsBusy] = useState(false)
  const [dataRevision, setDataRevision] = useState(0)
  const notifiedRevision = useRef(0)
  const appliedRevision = useRef(0)
  const actionVersion = useRef(0)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [externalRefreshError, setExternalRefreshError] = useState<string | null>(null)
  const [updateState, setUpdateState] = useState<UpdateState>({
    status: 'idle',
    message: 'アップデート状態を確認しています…'
  })

  const loadProjectDetail = useCallback(
    async (projectId: string | null) => {
      if (!projectId) {
        setSelectedProject(null)
        return
      }

      const detail = await studio.getProject({ projectId })
      setSelectedProject(detail)

      if (detail) {
        resetProjectProductivity(detail.productivity)
      }
    },
    [resetProjectProductivity]
  )

  const refreshProjects = useCallback(
    async (preferredProjectId?: string | null) => {
      const nextProjects = await studio.listProjects()
      setProjects(nextProjects)

      const fallbackProjectId = preferredProjectId ?? selectedProjectId
      const nextSelectedProjectId = nextProjects.some((project) => project.id === fallbackProjectId)
        ? (fallbackProjectId ?? null)
        : (nextProjects[0]?.id ?? null)

      setSelectedProjectId(nextSelectedProjectId)
      await loadProjectDetail(nextSelectedProjectId)
    },
    [loadProjectDetail, selectedProjectId]
  )

  const loadSettings = useCallback(async () => {
    const nextSettings = await studio.getSettings()
    setStudioSettings(nextSettings)
    resetDefaultProductivity(nextSettings.defaultProductivity)
  }, [resetDefaultProductivity])

  const initialize = useCallback(async () => {
    try {
      const nextProjects = await studio.listProjects()
      setProjects(nextProjects)

      const firstProjectId = nextProjects[0]?.id ?? null
      setSelectedProjectId(firstProjectId)
      await loadProjectDetail(firstProjectId)
      await loadSettings()
    } catch (error) {
      setErrorMessage(getErrorMessage(error))
    } finally {
      setIsLoading(false)
    }
  }, [loadProjectDetail, loadSettings])

  useEffect(() => {
    void initialize()
  }, [initialize])

  useEffect(() => {
    let isMounted = true
    const subscription = update.onUpdateStateChanged(setUpdateState)
    // 取得と購読開始の間の変化を取りこぼさないよう、購読を始めてから現在の状態を取得する
    void subscription
      .then(() => update.getUpdateState())
      .then((state) => {
        if (isMounted) {
          setUpdateState(state)
        }
      })

    return () => {
      isMounted = false
      void subscription.then((unlisten) => unlisten())
    }
  }, [])

  useEffect(() => {
    const subscription = studio.onDataChanged(() => {
      notifiedRevision.current++
      setDataRevision(notifiedRevision.current)
    })

    return () => {
      void subscription.then((unlisten) => unlisten())
    }
  }, [])

  useEffect(() => {
    if (isBusy || isLoading || appliedRevision.current === dataRevision) return

    let canceled = false
    let retryTimer: number | undefined
    const startedAt = actionVersion.current
    const isStale = (): boolean =>
      canceled || startedAt !== actionVersion.current || dataRevision !== notifiedRevision.current

    async function refreshExternalChanges(canRetry: boolean): Promise<void> {
      if (isStale()) return
      try {
        const [nextProjects, nextSettings] = await Promise.all([
          studio.listProjects(),
          studio.getSettings()
        ])
        if (isStale()) return
        const nextId = nextProjects.some((project) => project.id === selectedProjectId)
          ? selectedProjectId
          : (nextProjects[0]?.id ?? null)
        const detail = nextId ? await studio.getProject({ projectId: nextId }) : null
        if (isStale()) return
        appliedRevision.current = dataRevision
        setExternalRefreshError(null)
        setProjects(nextProjects)
        setStudioSettings(nextSettings)
        setSelectedProjectId(nextId)
        setSelectedProject(detail)
        syncDefaultProductivity(nextSettings.defaultProductivity)

        if (nextId !== selectedProjectId) {
          resetEntry()
          resetProjectProductivity(detail?.productivity ?? nextSettings.defaultProductivity)
        } else {
          if (editingEntryId && !detail?.entries.some((entry) => entry.id === editingEntryId)) {
            resetEntry()
          }
          if (detail) syncProjectProductivity(detail.productivity)
        }
      } catch (error) {
        if (isStale()) return
        if (canRetry) {
          retryTimer = window.setTimeout(() => void refreshExternalChanges(false), 250)
          return
        }
        appliedRevision.current = dataRevision
        setExternalRefreshError(getErrorMessage(error))
      }
    }

    void refreshExternalChanges(true)
    return () => {
      canceled = true
      window.clearTimeout(retryTimer)
    }
  }, [
    dataRevision,
    editingEntryId,
    isBusy,
    isLoading,
    resetEntry,
    resetProjectProductivity,
    selectedProjectId,
    syncDefaultProductivity,
    syncProjectProductivity
  ])

  const runAction = useCallback(async (action: () => Promise<void>) => {
    actionVersion.current++
    setIsBusy(true)
    setErrorMessage(null)

    try {
      await action()
    } catch (error) {
      setErrorMessage(getErrorMessage(error))
    } finally {
      setIsBusy(false)
    }
  }, [])

  const updateDefaultProductivity = useCallback(() => {
    void runAction(async () => {
      const nextSettings = await studio.updateSettings({
        defaultProductivity: Number(defaultProductivityValue)
      })
      setStudioSettings(nextSettings)
      resetDefaultProductivity(nextSettings.defaultProductivity)
    })
  }, [defaultProductivityValue, resetDefaultProductivity, runAction])

  const createProject = useCallback(() => {
    void runAction(async () => {
      const detail = await studio.createProject(projectForm.values)
      projectForm.reset()
      entryForm.reset()
      setSelectedProject(detail)
      setSelectedProjectId(detail.id)
      await refreshProjects(detail.id)
    })
  }, [entryForm, projectForm, refreshProjects, runAction])

  const duplicateProject = useCallback(
    (projectId: string) => {
      void runAction(async () => {
        const detail = await studio.duplicateProject({ projectId })
        await refreshProjects(detail.id)
      })
    },
    [refreshProjects, runAction]
  )

  const renameProject = useCallback(
    (projectId: string, name: string) => {
      void runAction(async () => {
        const detail = await studio.renameProject({ projectId, name })
        setSelectedProject((prev) => (prev?.id === projectId ? detail : prev))
        await refreshProjects(selectedProjectId)
      })
    },
    [refreshProjects, runAction, selectedProjectId]
  )

  const selectProject = useCallback(
    (projectId: string) => {
      void runAction(async () => {
        entryForm.reset()
        setSelectedProjectId(projectId)
        await loadProjectDetail(projectId)
      })
    },
    [entryForm, loadProjectDetail, runAction]
  )

  const deleteProject = useCallback(
    (projectId: string) => {
      void runAction(async () => {
        await studio.deleteProject({ projectId })
        const remainingProjects = projects.filter((project) => project.id !== projectId)
        const nextSelectedProjectId =
          selectedProjectId === projectId ? (remainingProjects[0]?.id ?? null) : selectedProjectId
        entryForm.reset()
        await refreshProjects(nextSelectedProjectId)
      })
    },
    [entryForm, projects, refreshProjects, runAction, selectedProjectId]
  )

  const exportProjectToExcel = useCallback(
    (projectId: string) => {
      void runAction(async () => {
        await studio.exportProjectToExcel({ projectId })
      })
    },
    [runAction]
  )

  const submitFunctionEntry = useCallback(() => {
    if (!selectedProjectId) {
      return
    }

    void runAction(async () => {
      const input = {
        projectId: selectedProjectId,
        name: entryForm.values.name,
        functionType: entryForm.values.functionType,
        det: Number(entryForm.values.det),
        referenceCount: Number(entryForm.values.referenceCount),
        note: entryForm.values.note
      }
      const detail = entryForm.editingEntryId
        ? await studio.updateFunctionEntry({
            entryId: entryForm.editingEntryId,
            ...input
          })
        : await studio.createFunctionEntry(input)

      entryForm.reset()
      setSelectedProject(detail)
      await refreshProjects(selectedProjectId)
    })
  }, [entryForm, refreshProjects, runAction, selectedProjectId])

  const startEditingFunctionEntry = useCallback(
    (entry: FunctionEntry) => {
      entryForm.startEditing(entry)
    },
    [entryForm]
  )

  const cancelEditingFunctionEntry = useCallback(() => {
    entryForm.cancelEditing()
  }, [entryForm])

  const deleteFunctionEntry = useCallback(
    (entryId: string) => {
      if (!selectedProjectId) {
        return
      }

      void runAction(async () => {
        const detail = await studio.deleteFunctionEntry({
          projectId: selectedProjectId,
          entryId
        })

        if (entryForm.editingEntryId === entryId) {
          entryForm.reset()
        }
        setSelectedProject(detail)
        await refreshProjects(selectedProjectId)
      })
    },
    [entryForm, refreshProjects, runAction, selectedProjectId]
  )

  const updateProjectProductivity = useCallback(() => {
    if (!selectedProjectId) {
      return
    }

    void runAction(async () => {
      const detail = await studio.updateProjectProductivity({
        projectId: selectedProjectId,
        productivity: Number(projectProductivityValue)
      })

      setSelectedProject(detail)
      resetProjectProductivity(detail.productivity)
      await refreshProjects(selectedProjectId)
    })
  }, [
    projectProductivityValue,
    refreshProjects,
    runAction,
    resetProjectProductivity,
    selectedProjectId
  ])

  const checkForUpdates = useCallback(() => {
    void update.checkForUpdates()
  }, [])

  const installUpdate = useCallback(() => {
    void update.installUpdate()
  }, [])

  const openReleasePage = useCallback(() => {
    void update.openReleasePage()
  }, [])

  return {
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
    errorMessage: errorMessage ?? externalRefreshError,
    updateState,
    updateActions: {
      checkForUpdates,
      installUpdate,
      openReleasePage
    },
    actions: {
      createProject,
      duplicateProject,
      renameProject,
      selectProject,
      deleteProject,
      exportProjectToExcel,
      submitFunctionEntry,
      startEditingFunctionEntry,
      cancelEditingFunctionEntry,
      deleteFunctionEntry,
      updateProjectProductivity,
      updateDefaultProductivity
    }
  }
}

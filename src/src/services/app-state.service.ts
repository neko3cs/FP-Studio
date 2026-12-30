import { DestroyRef, Injectable, effect, inject, signal, computed, untracked } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'

import { StudioCommandsService } from '../commands/studio.service'
import type { UpdateState } from '../domain/update'
import { UpdateCommandsService } from '../commands/update.service'
import {
  DEFAULT_STUDIO_SETTINGS,
  type FunctionEntry,
  type ProjectDetail,
  type ProjectSummary,
  type StudioSettings
} from '../domain/fp'
import { FunctionEntryForm } from '../forms/function-entry-form'
import { ProductivityForm } from '../forms/productivity-form'
import { ProjectForm } from '../forms/project-form'

export type AppView = 'workspace' | 'settings'

const RETRY_DELAY_MS = 250

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : '予期しないエラーが発生しました。'
}

@Injectable({ providedIn: 'root' })
export class AppStateService {
  private readonly studio = inject(StudioCommandsService)
  private readonly update = inject(UpdateCommandsService)
  private readonly destroyRef = inject(DestroyRef)

  private readonly projectList = signal<ProjectSummary[]>([])
  private readonly selected = signal<ProjectDetail | null>(null)
  private readonly settings = signal<StudioSettings>(DEFAULT_STUDIO_SETTINGS)
  private readonly loading = signal(true)
  private readonly busy = signal(false)
  private readonly actionError = signal<string | null>(null)
  private readonly externalRefreshError = signal<string | null>(null)
  private readonly updates = signal<UpdateState>({
    status: 'idle',
    message: 'アップデート状態を確認しています…'
  })
  private readonly dataRevision = signal(0)
  private appliedRevision = 0
  private actionVersion = 0
  private started = false

  readonly view = signal<AppView>('workspace')
  readonly projects = this.projectList.asReadonly()
  readonly selectedProject = this.selected.asReadonly()
  // 詳細から求め、一覧の選択と表示中の詳細が食い違わないようにする。
  readonly selectedProjectId = computed(() => this.selected()?.id ?? null)
  readonly studioSettings = this.settings.asReadonly()
  readonly isLoading = this.loading.asReadonly()
  readonly isBusy = this.busy.asReadonly()
  readonly errorMessage = computed(() => this.actionError() ?? this.externalRefreshError())
  readonly updateState = this.updates.asReadonly()

  readonly projectForm = new ProjectForm(this.isBusy)
  readonly entryForm = new FunctionEntryForm(this.isBusy, this.studioSettings)
  readonly productivityForm = new ProductivityForm(this.isBusy, 1)
  // デフォルト生産性の入力も、プロジェクトの生産性と同じ規則（現在値から変化したときだけ保存できる）に従う
  readonly defaultProductivityForm = new ProductivityForm(
    this.isBusy,
    DEFAULT_STUDIO_SETTINGS.defaultProductivity
  )

  /** 更新の失敗は通知カードに出し、ほかの操作を続けられるようにする。 */
  private readonly showUpdateError = (error: unknown): void => {
    this.updates.set({ status: 'error', message: getErrorMessage(error) })
  }

  constructor() {
    effect((onCleanup) => {
      const revision = this.dataRevision()
      const selectedProjectId = this.selectedProjectId()
      // 編集対象が変わった場合も、読込中の結果を捨てて読み直す。
      this.entryForm.editingEntryId()
      if (this.busy() || this.loading() || this.appliedRevision === revision) return

      let canceled = false
      let retryTimer: number | undefined
      const startedAt = this.actionVersion
      const isStale = (): boolean =>
        canceled || startedAt !== this.actionVersion || revision !== untracked(this.dataRevision)

      const refresh = async (canRetry: boolean): Promise<void> => {
        if (isStale()) return
        try {
          await this.applyExternalChanges(revision, selectedProjectId, isStale)
        } catch (error) {
          if (isStale()) return
          if (canRetry) {
            retryTimer = window.setTimeout(() => void refresh(false), RETRY_DELAY_MS)
            return
          }
          this.appliedRevision = revision
          this.externalRefreshError.set(getErrorMessage(error))
        }
      }

      untracked(() => void refresh(true))
      onCleanup(() => {
        canceled = true
        window.clearTimeout(retryTimer)
      })
    })
  }

  /** イベントを購読して初期データを読み込む。2 回目以降は何もしない。 */
  start(): void {
    if (this.started) return
    this.started = true

    this.update
      .state()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (state) => this.updates.set(state),
        error: this.showUpdateError
      })
    this.studio
      .dataChanged()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.dataRevision.update((revision) => revision + 1))
    void this.load()
  }

  createProject(): void {
    void this.runAction(async () => {
      const detail = await this.studio.createProject(this.projectForm.values())
      this.projectForm.reset()
      this.entryForm.reset()
      this.selected.set(detail)
      await this.refreshProjects(detail.id)
    })
  }

  duplicateProject(projectId: string): void {
    void this.runAction(async () => {
      const detail = await this.studio.duplicateProject({ projectId })
      await this.refreshProjects(detail.id)
    })
  }

  renameProject(projectId: string, name: string): void {
    void this.runAction(async () => {
      const detail = await this.studio.renameProject({ projectId, name })
      this.selected.update((current) => (current?.id === projectId ? detail : current))
      await this.refreshProjects(this.selectedProjectId())
    })
  }

  selectProject(projectId: string): void {
    void this.runAction(() => this.loadProjectDetail(projectId))
  }

  deleteProject(projectId: string): void {
    void this.runAction(async () => {
      await this.studio.deleteProject({ projectId })
      const remaining = this.projectList().filter((project) => project.id !== projectId)
      const selectedId = this.selectedProjectId()
      const nextId = selectedId === projectId ? (remaining[0]?.id ?? null) : selectedId
      this.entryForm.reset()
      await this.refreshProjects(nextId)
    })
  }

  exportProjectToExcel(projectId: string): void {
    void this.runAction(() => this.studio.exportProjectToExcel({ projectId }))
  }

  submitFunctionEntry(): void {
    const projectId = this.selectedProjectId()
    if (!projectId) return

    void this.runAction(async () => {
      const values = this.entryForm.values()
      const input = {
        projectId,
        name: values.name,
        functionType: values.functionType,
        det: Number(values.det),
        referenceCount: Number(values.referenceCount),
        note: values.note
      }
      const entryId = this.entryForm.editingEntryId()
      const detail = entryId
        ? await this.studio.updateFunctionEntry({ entryId, ...input })
        : await this.studio.createFunctionEntry(input)

      this.entryForm.reset()
      this.selected.set(detail)
      await this.refreshProjects(projectId)
    })
  }

  startEditingFunctionEntry(entry: FunctionEntry): void {
    this.entryForm.startEditing(entry)
  }

  cancelEditingFunctionEntry(): void {
    this.entryForm.reset()
  }

  deleteFunctionEntry(entryId: string): void {
    const projectId = this.selectedProjectId()
    if (!projectId) return

    void this.runAction(async () => {
      const detail = await this.studio.deleteFunctionEntry({ projectId, entryId })
      if (this.entryForm.editingEntryId() === entryId) {
        this.entryForm.reset()
      }
      this.selected.set(detail)
      await this.refreshProjects(projectId)
    })
  }

  updateProjectProductivity(): void {
    const projectId = this.selectedProjectId()
    if (!projectId) return

    void this.runAction(async () => {
      const detail = await this.studio.updateProjectProductivity({
        projectId,
        productivity: Number(this.productivityForm.value())
      })
      this.selected.set(detail)
      this.productivityForm.reset(detail.productivity)
      await this.refreshProjects(projectId)
    })
  }

  updateDefaultProductivity(): void {
    void this.runAction(async () => {
      const settings = await this.studio.updateSettings({
        defaultProductivity: Number(this.defaultProductivityForm.value())
      })
      this.settings.set(settings)
      this.defaultProductivityForm.reset(settings.defaultProductivity)
    })
  }

  checkForUpdates(): void {
    void this.update.checkForUpdates().catch(this.showUpdateError)
  }

  installUpdate(): void {
    void this.update.installUpdate().catch(this.showUpdateError)
  }

  openReleasePage(): void {
    void this.update.openReleasePage().catch(this.showUpdateError)
  }

  private async load(): Promise<void> {
    try {
      const projects = await this.studio.listProjects()
      this.projectList.set(projects)

      await this.loadProjectDetail(projects[0]?.id ?? null)

      const settings = await this.studio.getSettings()
      this.settings.set(settings)
      this.defaultProductivityForm.reset(settings.defaultProductivity)
    } catch (error) {
      this.actionError.set(getErrorMessage(error))
    } finally {
      this.loading.set(false)
    }
  }

  /** 読み込めてから表示を切り替える。失敗したときは、元の選択と入力を保つ。 */
  private async loadProjectDetail(projectId: string | null): Promise<void> {
    const detail = projectId ? await this.studio.getProject({ projectId }) : null
    // 別の案件へ移るときは、機能の入力を持ち越さない。
    if (detail?.id !== this.selected()?.id) {
      this.entryForm.reset()
    }
    this.selected.set(detail)
    if (detail) {
      this.productivityForm.reset(detail.productivity)
    }
  }

  private async refreshProjects(preferredId: string | null): Promise<void> {
    const projects = await this.studio.listProjects()
    this.projectList.set(projects)

    const isListed = (id: string | null): boolean => projects.some((project) => project.id === id)
    const fallbackId = preferredId ?? this.selectedProjectId()
    const nextId = isListed(fallbackId) ? fallbackId : (projects[0]?.id ?? null)

    try {
      await this.loadProjectDetail(nextId)
    } finally {
      // 次の案件を読み込めなくても、削除した案件は表示し続けない。
      if (!isListed(this.selectedProjectId())) this.selected.set(null)
    }
  }

  private async applyExternalChanges(
    revision: number,
    selectedProjectId: string | null,
    isStale: () => boolean
  ): Promise<void> {
    const [projects, settings] = await Promise.all([
      this.studio.listProjects(),
      this.studio.getSettings()
    ])
    if (isStale()) return

    const nextId = projects.some((project) => project.id === selectedProjectId)
      ? selectedProjectId
      : (projects[0]?.id ?? null)
    const detail = nextId ? await this.studio.getProject({ projectId: nextId }) : null
    if (isStale()) return

    this.appliedRevision = revision
    this.externalRefreshError.set(null)
    this.projectList.set(projects)
    this.settings.set(settings)
    this.selected.set(detail)
    this.defaultProductivityForm.sync(settings.defaultProductivity)

    if (nextId !== selectedProjectId) {
      this.entryForm.reset()
      this.productivityForm.reset(detail?.productivity ?? settings.defaultProductivity)
      return
    }

    const editingId = this.entryForm.editingEntryId()
    if (editingId && !detail?.entries.some((entry) => entry.id === editingId)) {
      this.entryForm.reset()
    }
    if (detail) this.productivityForm.sync(detail.productivity)
  }

  private async runAction(action: () => Promise<void>): Promise<void> {
    // 画面の無効化が反映される前に届いた操作は受け付けない。
    if (this.busy()) return

    this.actionVersion++
    this.busy.set(true)
    this.actionError.set(null)

    try {
      await action()
    } catch (error) {
      this.actionError.set(getErrorMessage(error))
    } finally {
      this.busy.set(false)
    }
  }
}

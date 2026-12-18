import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core'
import * as api from './commands/studio'
import * as updates from './commands/update'
import { DEFAULT_STUDIO_SETTINGS, type ProjectDetail, type ProjectSummary } from './domain/fp'
import { EntryForm } from './features/measurement/entry-form'
import { ProductivityForm } from './productivity-form'
import { normalizeError } from './rendererErrorUtils'

@Injectable({ providedIn: 'root' })
export class Studio {
  readonly projects = signal<ProjectSummary[]>([])
  readonly selected = signal<ProjectDetail | null>(null)
  readonly selectedId = computed(() => this.selected()?.id ?? null)
  readonly settings = signal(DEFAULT_STUDIO_SETTINGS)
  readonly rate = new ProductivityForm(1)
  readonly defaults = new ProductivityForm(DEFAULT_STUDIO_SETTINGS.defaultProductivity)
  readonly entry = new EntryForm(this.settings)
  readonly loading = signal(true)
  readonly busy = signal(false)
  private readonly failure = signal<string | null>(null)
  private readonly refreshFailure = signal<string | null>(null)
  readonly error = computed(() => this.failure() ?? this.refreshFailure())
  readonly updateState = signal<updates.UpdateState>({
    status: 'idle',
    message: 'アップデート状態を確認しています…'
  })

  private readonly lifetime = inject(DestroyRef)
  private generation = 0
  private pending = false
  private timer?: ReturnType<typeof setTimeout>

  constructor() {
    const changed = api.onDataChanged(() => {
      this.pending = true
      this.refresh()
    })
    const events = updates.onUpdateStateChanged((s) => this.updateState.set(s))

    void events
      .then(() => updates.getUpdateState())
      .then((s) => this.updateState.set(s))
      .catch((e) => this.fail(e))
    void changed.catch((e) => this.fail(e))

    this.lifetime.onDestroy(() => {
      this.generation++
      clearTimeout(this.timer)
      for (const sub of [changed, events]) {
        void sub.then(
          (stop) => stop(),
          () => {}
        )
      }
    })

    void this.initialize()
  }

  private async initialize(): Promise<void> {
    try {
      await this.reload()
      const settings = await api.getSettings()
      this.settings.set(settings)
      this.defaults.reset(settings.defaultProductivity)
    } catch (e) {
      this.fail(e)
    } finally {
      this.loading.set(false)
      this.refresh()
    }
  }

  private fail(e: unknown): void {
    this.failure.set(normalizeError(e).message)
  }

  private async run(action: () => Promise<void>): Promise<boolean> {
    if (this.busy() || this.loading()) return false

    this.generation++
    this.busy.set(true)
    this.failure.set(null)

    try {
      await action()
      return true
    } catch (e) {
      this.fail(e)
      return false
    } finally {
      this.busy.set(false)
      this.refresh()
    }
  }

  private async snapshot(
    preferred: string | null
  ): Promise<{ projects: ProjectSummary[]; detail: ProjectDetail | null }> {
    const projects = await api.listProjects()
    const id = projects.find((p) => p.id === preferred)?.id ?? projects[0]?.id
    return { projects, detail: id ? await api.getProject({ projectId: id }) : null }
  }

  private async reload(preferred = this.selectedId()): Promise<void> {
    const { projects, detail } = await this.snapshot(preferred)
    this.projects.set(projects)
    if (detail?.id !== this.selectedId()) this.entry.reset()
    this.selected.set(detail)
    if (detail) this.rate.reset(detail.productivity)
  }

  // 通知を操作完了まで保留し、世代が変わった読込結果は破棄する。
  private refresh(retry = true): void {
    if (!this.pending || this.loading() || this.busy() || this.lifetime.destroyed) return

    clearTimeout(this.timer)
    const generation = ++this.generation
    const id = this.selectedId()

    void Promise.all([this.snapshot(id), api.getSettings()])
      .then(([{ projects, detail }, settings]) => {
        if (generation !== this.generation) return

        this.pending = false
        this.refreshFailure.set(null)
        this.projects.set(projects)
        this.settings.set(settings)
        this.defaults.sync(settings.defaultProductivity)
        this.selected.set(detail)

        if (id !== this.selectedId()) {
          this.entry.reset()
          this.rate.reset(detail?.productivity ?? settings.defaultProductivity)
        } else {
          const editing = this.entry.editing()
          if (editing && !detail?.entries.some((e) => e.id === editing)) this.entry.reset()
          if (detail) this.rate.sync(detail.productivity)
        }
      })
      .catch((e) => {
        if (generation !== this.generation) return
        if (retry) {
          this.timer = setTimeout(() => this.refresh(false), 250)
          return
        }
        this.pending = false
        this.refreshFailure.set(normalizeError(e).message)
      })
  }

  select(projectId: string): Promise<boolean> {
    return this.run(async () => {
      const detail = await api.getProject({ projectId })
      this.entry.reset()
      this.selected.set(detail)
      if (detail) this.rate.reset(detail.productivity)
    })
  }

  create(name: string, description: string): Promise<boolean> {
    return this.run(async () => {
      const p = await api.createProject({ name, description })
      await this.reload(p.id)
    })
  }

  duplicate(projectId: string): Promise<boolean> {
    return this.run(async () => {
      const p = await api.duplicateProject({ projectId })
      await this.reload(p.id)
    })
  }

  rename(projectId: string, name: string): Promise<boolean> {
    return this.run(async () => {
      await api.renameProject({ projectId, name })
      await this.reload()
    })
  }

  remove(projectId: string): Promise<boolean> {
    return this.run(async () => {
      await api.deleteProject({ projectId })
      this.entry.reset()
      await this.reload()
    })
  }

  exportExcel(projectId: string): Promise<boolean> {
    return this.run(() => api.exportProjectToExcel({ projectId }))
  }

  saveEntry(projectId: string): Promise<boolean> {
    return this.run(async () => {
      const entryId = this.entry.editing()
      const input = this.entry.input(projectId)
      if (entryId) await api.updateFunctionEntry({ ...input, entryId })
      else await api.createFunctionEntry(input)
      this.entry.reset()
      await this.reload()
    })
  }

  deleteEntry(projectId: string, entryId: string): Promise<boolean> {
    return this.run(async () => {
      await api.deleteFunctionEntry({ projectId, entryId })
      if (this.entry.editing() === entryId) this.entry.reset()
      await this.reload()
    })
  }

  saveRate(projectId: string): Promise<boolean> {
    return this.run(async () => {
      await api.updateProjectProductivity({ projectId, productivity: Number(this.rate.value()) })
      await this.reload()
    })
  }

  saveDefault(): Promise<boolean> {
    return this.run(async () => {
      const s = await api.updateSettings({ defaultProductivity: Number(this.defaults.value()) })
      this.settings.set(s)
      this.defaults.reset(s.defaultProductivity)
    })
  }

  async update(action: 'checkForUpdates' | 'installUpdate' | 'openReleasePage'): Promise<void> {
    try {
      await updates[action]()
    } catch (e) {
      this.updateState.set({ status: 'error', message: normalizeError(e).message })
    }
  }
}

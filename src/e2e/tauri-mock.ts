import type { Page } from '@playwright/test'

import type { UpdateState } from '../src/commands/update'

import {
  analyzeFunctionPoint,
  buildProjectSummary,
  DEFAULT_STUDIO_SETTINGS,
  type CreateFunctionEntryInput,
  type CreateProjectInput,
  type ProjectDetail,
  type UpdateFunctionEntryInput
} from '../src/domain/fp'

interface ExternalChange {
  selectedProjectName: string
  newProjectName: string
  entryName: string
}

export interface FakeBackend {
  /** 画面が呼んだコマンド名。 */
  commands: string[]
  applyExternalChange: (change: ExternalChange) => Promise<void>
  deferExcelExport: () => () => void
  setUpdateState: (state: UpdateState) => Promise<void>
}

/** 画面が使うコマンドだけを持つ、メモリ上のバックエンド。再読込しても内容は残る。 */
function createFakeBackend(): {
  invoke: (command: string, input: unknown) => unknown
  applyExternalChange: (change: ExternalChange) => void
} {
  let projects: ProjectDetail[] = []
  let settings = DEFAULT_STUDIO_SETTINGS
  let sequence = 0

  // 並び順（更新日時・作成日時の降順）が操作順になるよう、時刻は呼ぶたびに進める。
  function next(): { id: string; now: string } {
    sequence += 1
    return {
      id: `id-${sequence}`,
      now: new Date(Date.UTC(2026, 0, 1, 0, 0, sequence)).toISOString()
    }
  }

  function findProject(projectId: string): ProjectDetail {
    const project = projects.find((candidate) => candidate.id === projectId)
    if (!project) throw new Error('対象のプロジェクトが見つかりません。')
    return project
  }

  function save(project: ProjectDetail, changes: Partial<ProjectDetail> = {}): ProjectDetail {
    const updated = { ...project, ...changes, updatedAt: next().now }
    const saved = { ...updated, ...buildProjectSummary(updated, updated.entries) }
    projects = [saved, ...projects.filter((candidate) => candidate.id !== saved.id)]
    return saved
  }

  function validatedProductivity(productivity: number): number {
    const rounded = Math.round(productivity * 100) / 100
    if (!Number.isFinite(rounded) || rounded <= 0) {
      throw new Error('生産性は0より大きい数値で入力してください。')
    }
    return rounded
  }

  function analyzed(input: CreateFunctionEntryInput): ReturnType<typeof analyzeFunctionPoint> {
    return analyzeFunctionPoint(input.functionType, input.det, input.referenceCount)
  }

  function invoke(command: string, input: unknown): unknown {
    switch (command) {
      case 'list_projects':
        return projects
      case 'get_project':
        return findProject((input as { projectId: string }).projectId)
      case 'create_project': {
        const { id, now } = next()
        const record = {
          ...(input as CreateProjectInput),
          id,
          productivity: settings.defaultProductivity,
          createdAt: now,
          updatedAt: now
        }
        return save({ ...buildProjectSummary(record, []), entries: [] })
      }
      case 'duplicate_project': {
        const source = findProject((input as { projectId: string }).projectId)
        const { id, now } = next()
        return save({
          ...source,
          id,
          name: `${source.name} コピー`,
          createdAt: now,
          entries: source.entries.map((entry) => ({ ...entry, id: next().id, projectId: id }))
        })
      }
      case 'rename_project': {
        const { projectId, name } = input as { projectId: string; name: string }
        return save(findProject(projectId), { name })
      }
      case 'delete_project': {
        const { projectId } = input as { projectId: string }
        projects = projects.filter((project) => project.id !== projectId)
        return null
      }
      case 'create_function_entry': {
        const entry = input as CreateFunctionEntryInput
        const project = findProject(entry.projectId)
        const { id, now } = next()
        return save(project, {
          entries: [
            { ...entry, ...analyzed(entry), id, createdAt: now, updatedAt: now },
            ...project.entries
          ]
        })
      }
      case 'update_function_entry': {
        const { entryId, ...changes } = input as UpdateFunctionEntryInput
        const project = findProject(changes.projectId)
        return save(project, {
          entries: project.entries.map((entry) =>
            entry.id === entryId ? { ...entry, ...changes, ...analyzed(changes) } : entry
          )
        })
      }
      case 'delete_function_entry': {
        const { projectId, entryId } = input as { projectId: string; entryId: string }
        const project = findProject(projectId)
        return save(project, {
          entries: project.entries.filter((entry) => entry.id !== entryId)
        })
      }
      case 'update_project_productivity': {
        const { projectId, productivity } = input as { projectId: string; productivity: number }
        return save(findProject(projectId), { productivity: validatedProductivity(productivity) })
      }
      case 'get_settings':
        return settings
      case 'update_settings': {
        const { defaultProductivity } = input as { defaultProductivity: number }
        settings = { ...settings, defaultProductivity: validatedProductivity(defaultProductivity) }
        return settings
      }
      default:
        throw new Error(`未対応のコマンドです: ${command}`)
    }
  }

  function applyExternalChange(change: ExternalChange): void {
    const project = projects.find(({ name }) => name === change.selectedProjectName)
    if (!project) throw new Error('外部変更の対象が見つかりません: ' + change.selectedProjectName)

    invoke('create_project', { name: change.newProjectName, description: '' })
    invoke('create_function_entry', {
      projectId: project.id,
      name: change.entryName,
      functionType: 'EI',
      det: 12,
      referenceCount: 2,
      note: ''
    })
  }

  return { invoke, applyExternalChange }
}

/** Tauri の invoke と listen をブラウザー内で動かす。 */
export async function mockTauri(page: Page): Promise<FakeBackend> {
  const backend = createFakeBackend()
  const commands: string[] = []
  let updateState: UpdateState = { status: 'idle' }
  let pendingExcelExport: Promise<null> | undefined

  async function emit(event: string, payload?: UpdateState): Promise<void> {
    await page.evaluate(
      (detail) => window.dispatchEvent(new CustomEvent('fake-tauri-event', { detail })),
      { event, payload }
    )
  }

  async function setUpdateState(state: UpdateState): Promise<void> {
    updateState = state
    await emit('studio:update-state-changed', state)
  }

  await page.exposeFunction('fakeBackend', async (command: string, input: unknown) => {
    commands.push(command)
    try {
      switch (command) {
        case 'get_update_state':
          return { value: updateState }
        case 'check_for_updates':
          await setUpdateState({ status: 'checking', message: '更新を確認しています。' })
          return { value: null }
        case 'install_update':
        case 'open_release_page':
          return { value: null }
        case 'export_project_to_excel': {
          const result = pendingExcelExport
          pendingExcelExport = undefined
          return { value: result ? await result : null }
        }
        default:
          return { value: backend.invoke(command, input) }
      }
    } catch (error) {
      return { error: (error as Error).message }
    }
  })

  await page.addInitScript(() => {
    type EventCallback = (event: { event: string; id: number; payload: unknown }) => void

    let callbackId = 0
    const callbacks = new Map<number, EventCallback>()
    const listeners = new Map<number, string>()

    window.addEventListener('fake-tauri-event', (message) => {
      const { event, payload } = (message as CustomEvent<{ event: string; payload: unknown }>)
        .detail
      for (const [id, name] of listeners) {
        if (name === event) callbacks.get(id)?.({ event, id, payload })
      }
    })

    Object.assign(window, {
      __TAURI_INTERNALS__: {
        transformCallback: (callback: EventCallback) => {
          const id = ++callbackId
          callbacks.set(id, callback)
          return id
        },
        unregisterCallback: (id: number) => callbacks.delete(id),
        invoke: async (
          command: string,
          args?: { input?: unknown; event?: string; handler?: number; eventId?: number }
        ) => {
          if (command === 'plugin:event|listen') {
            const { event, handler } = args ?? {}
            if (event === undefined || handler === undefined) {
              throw new Error('イベント購読の引数がありません。')
            }
            listeners.set(handler, event)
            return handler
          }
          if (command === 'plugin:event|unlisten') {
            if (args?.eventId !== undefined) listeners.delete(args.eventId)
            return
          }

          const fakeBackend = (
            window as unknown as {
              fakeBackend: (
                command: string,
                input: unknown
              ) => Promise<{ value?: unknown; error?: string }>
            }
          ).fakeBackend
          const { value, error } = await fakeBackend(command, args?.input)
          // Rust コマンドの失敗は文字列で返る
          if (error !== undefined) throw error
          return value
        }
      },
      __TAURI_EVENT_PLUGIN_INTERNALS__: {
        unregisterListener: (_event: string, id: number) => callbacks.delete(id)
      }
    })
  })

  return {
    commands,
    async applyExternalChange(change) {
      backend.applyExternalChange(change)
      await emit('studio:data-changed')
    },
    deferExcelExport() {
      const { promise, resolve } = Promise.withResolvers<null>()
      pendingExcelExport = promise
      return () => resolve(null)
    },
    setUpdateState
  }
}

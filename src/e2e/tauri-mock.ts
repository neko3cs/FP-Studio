import type { Page } from '@playwright/test'

import {
  analyzeFunctionPoint,
  buildProjectSummary,
  DEFAULT_STUDIO_SETTINGS,
  type CreateFunctionEntryInput,
  type CreateProjectInput,
  type ProjectDetail,
  type UpdateFunctionEntryInput
} from '../src/domain/fp'

export interface FakeBackend {
  /** 画面が呼んだコマンド名。 */
  commands: string[]
}

/** 画面が使うコマンドだけを持つ、メモリ上のバックエンド。再読込しても内容は残る。 */
function createFakeBackend(): (command: string, input: unknown) => unknown {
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

  function analyzed(input: CreateFunctionEntryInput): ReturnType<typeof analyzeFunctionPoint> {
    return analyzeFunctionPoint(input.functionType, input.det, input.referenceCount)
  }

  return (command, input) => {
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
        return save(findProject(projectId), { productivity })
      }
      case 'export_project_to_excel':
        return null
      case 'get_settings':
        return settings
      case 'update_settings': {
        const { defaultProductivity } = input as { defaultProductivity: number }
        if (defaultProductivity < 0.01) {
          throw new Error('生産性は0より大きい数値で入力してください。')
        }
        settings = { ...settings, defaultProductivity }
        return settings
      }
      case 'get_update_state':
        return { status: 'idle', message: '最新版です。' }
      default:
        throw new Error(`未対応のコマンドです: ${command}`)
    }
  }
}

/** `window.__TAURI_INTERNALS__` を差し込み、`invoke` と `listen` をブラウザーだけで動かす。 */
export async function mockTauri(page: Page): Promise<FakeBackend> {
  const backend = createFakeBackend()
  const commands: string[] = []

  await page.exposeFunction('fakeBackend', (command: string, input: unknown) => {
    commands.push(command)
    try {
      return { value: backend(command, input) }
    } catch (error) {
      return { error: (error as Error).message }
    }
  })

  await page.addInitScript(() => {
    let callbackId = 0
    Object.assign(window, {
      __TAURI_INTERNALS__: {
        transformCallback: () => ++callbackId,
        unregisterCallback: () => undefined,
        invoke: async (command: string, args?: { input?: unknown }) => {
          if (command.startsWith('plugin:event|')) return ++callbackId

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
      __TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener: () => undefined }
    })
  })

  return { commands }
}

import type { Page } from '@playwright/test'

import {
  analyzeFunctionPoint,
  buildProjectSummary,
  DEFAULT_STUDIO_SETTINGS,
  type CreateFunctionEntryInput,
  type CreateProjectInput,
  type ProjectDetail
} from '../src/domain/fp'

/** 画面が使うコマンドだけを持つ、メモリ上のバックエンド。再読込しても内容は残る。 */
function createFakeBackend(): (command: string, input: unknown) => unknown {
  const projects: ProjectDetail[] = []
  let settings = DEFAULT_STUDIO_SETTINGS
  const now = '2026-12-12T00:00:00.000Z'

  function findProject(projectId: string): ProjectDetail {
    const project = projects.find((candidate) => candidate.id === projectId)
    if (!project) throw new Error('対象のプロジェクトが見つかりません。')
    return project
  }

  return (command, input) => {
    switch (command) {
      case 'list_projects':
        return projects
      case 'get_project':
        return findProject((input as { projectId: string }).projectId)
      case 'create_project': {
        const project = {
          ...buildProjectSummary(
            {
              ...(input as CreateProjectInput),
              id: `project-${projects.length + 1}`,
              productivity: settings.defaultProductivity,
              createdAt: now,
              updatedAt: now
            },
            []
          ),
          entries: []
        }
        projects.unshift(project)
        return project
      }
      case 'create_function_entry': {
        const entry = input as CreateFunctionEntryInput
        const project = findProject(entry.projectId)
        project.entries.push({
          ...entry,
          ...analyzeFunctionPoint(entry.functionType, entry.det, entry.referenceCount),
          id: `entry-${project.entries.length + 1}`,
          createdAt: now,
          updatedAt: now
        })
        Object.assign(project, buildProjectSummary(project, project.entries))
        return project
      }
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
export async function mockTauri(page: Page): Promise<void> {
  const backend = createFakeBackend()

  await page.exposeFunction('fakeBackend', (command: string, input: unknown) => {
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
}

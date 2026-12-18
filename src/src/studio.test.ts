import { emit } from '@tauri-apps/api/event'
import { clearMocks, mockIPC } from '@tauri-apps/api/mocks'
import { TestBed } from '@angular/core/testing'
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest'

import {
  DEFAULT_STUDIO_SETTINGS,
  type FunctionEntry,
  type GetProjectInput,
  type ProjectDetail,
  type ProjectSummary,
  type StudioSettings
} from './domain/fp'
import { Studio } from './studio'

function connectBackend(): {
  notifyDataChanged: () => Promise<void>
  listProjects: Mock<() => Promise<ProjectSummary[]>>
  getSettings: Mock<() => Promise<StudioSettings>>
  getProject: Mock<(input: GetProjectInput) => Promise<ProjectDetail | null>>
} {
  const listProjects = vi.fn<() => Promise<ProjectSummary[]>>().mockResolvedValue([])
  const getSettings = vi
    .fn<() => Promise<StudioSettings>>()
    .mockResolvedValue(DEFAULT_STUDIO_SETTINGS)
  const getProject = vi
    .fn<(input: GetProjectInput) => Promise<ProjectDetail | null>>()
    .mockResolvedValue(null)
  mockIPC(
    (command, args) => {
      switch (command) {
        case 'list_projects':
          return listProjects()
        case 'get_settings':
          return getSettings()
        case 'get_project':
          return getProject((args as { input: GetProjectInput }).input)
        case 'get_update_state':
          return { status: 'idle' }
        default:
          throw new Error(`未対応のコマンドです: ${command}`)
      }
    },
    { shouldMockEvents: true }
  )
  return {
    notifyDataChanged: () => emit('studio:data-changed'),
    listProjects,
    getSettings,
    getProject
  }
}

function project(id: string, entries: FunctionEntry[] = []): ProjectDetail {
  return {
    id,
    name: id,
    description: '',
    productivity: 1,
    createdAt: '2026-12-09',
    updatedAt: '2026-12-09',
    functionCount: entries.length,
    totalFunctionPoints: entries.length * 3,
    estimatedEffortDays: entries.length * 3,
    entries
  }
}

afterEach(async () => {
  // 購読解除は非同期なので、モックを外す前に完了させる
  TestBed.resetTestingModule()
  await new Promise((resolve) => setTimeout(resolve))
  clearMocks()
})

describe('GUI に外部変更を取り込む', () => {
  it('選択中の案件が残っている間は選択と未保存入力を保持し、削除された機能の編集を終了する', async () => {
    const studio = connectBackend()
    const entry: FunctionEntry = {
      id: 'entry-1',
      projectId: '案件A',
      name: '受注登録',
      functionType: 'EI',
      det: 4,
      referenceCount: 1,
      difficulty: 'Low',
      functionPoints: 3,
      note: '',
      createdAt: '2026-12-09',
      updatedAt: '2026-12-09'
    }
    const selected = project('案件A', [entry])
    const other = project('案件B')
    studio.listProjects.mockResolvedValue([selected, other])
    studio.getProject.mockResolvedValue(selected)
    const app = TestBed.inject(Studio)
    await vi.waitFor(() => expect(app.loading()).toBe(false))

    {
      app.entry.edit(entry)
      app.rate.value.set('3.5')
    }
    const changed = { ...selected, productivity: 2 }
    studio.listProjects.mockResolvedValue([other, changed])
    studio.getProject.mockResolvedValue(changed)
    await studio.notifyDataChanged()
    await new Promise((resolve) => setTimeout(resolve))

    expect(app.selected()).toEqual(changed)
    expect(app.rate.value()).toBe('3.5')
    expect(app.entry.editing()).toBe(entry.id)

    const removed = { ...project('案件A'), productivity: 2 }
    studio.listProjects.mockResolvedValue([other, removed])
    studio.getProject.mockResolvedValue(removed)
    await studio.notifyDataChanged()
    await new Promise((resolve) => setTimeout(resolve))

    expect(app.selected()).toEqual(removed)
    expect(app.entry.editing()).toBeNull()
    expect(app.rate.value()).toBe('3.5')
  })

  it('選択中の案件が削除されたら先頭の案件を選び、残りが無ければ選択を解除する', async () => {
    const studio = connectBackend()
    const selected = project('案件A')
    const remaining = { ...project('案件B'), productivity: 2 }
    studio.listProjects.mockResolvedValue([selected, remaining])
    studio.getProject.mockResolvedValue(selected)
    const app = TestBed.inject(Studio)
    await vi.waitFor(() => expect(app.loading()).toBe(false))

    app.rate.value.set('3.5')
    studio.listProjects.mockResolvedValue([remaining])
    studio.getProject.mockResolvedValue(remaining)
    await studio.notifyDataChanged()
    await new Promise((resolve) => setTimeout(resolve))

    expect(app.selectedId()).toBe(remaining.id)
    expect(studio.getProject).toHaveBeenLastCalledWith({ projectId: remaining.id })
    expect(app.rate.value()).toBe('2.00')

    studio.listProjects.mockResolvedValue([])
    await studio.notifyDataChanged()
    await new Promise((resolve) => setTimeout(resolve))

    expect(app.selectedId()).toBeNull()
    expect(app.selected()).toBeNull()
  })

  it('一時的な読込エラーの後、次の変更通知が無くても自動で再読込する', async () => {
    const studio = connectBackend()
    const app = TestBed.inject(Studio)
    await vi.waitFor(() => expect(app.loading()).toBe(false))

    studio.listProjects.mockRejectedValueOnce(new Error('一時的な読込エラー'))
    studio.getSettings.mockResolvedValue({ ...DEFAULT_STUDIO_SETTINGS, defaultProductivity: 2.5 })
    await studio.notifyDataChanged()
    await new Promise((resolve) => setTimeout(resolve))

    expect(app.settings().defaultProductivity).toBe(DEFAULT_STUDIO_SETTINGS.defaultProductivity)
    await vi.waitFor(() => expect(app.settings().defaultProductivity).toBe(2.5))
    expect(studio.listProjects).toHaveBeenCalledTimes(3)
    expect(app.error()).toBeNull()
  })

  it('再試行も失敗したときはエラーを表示し、次の通知で更新を再開する', async () => {
    const studio = connectBackend()
    const app = TestBed.inject(Studio)
    await vi.waitFor(() => expect(app.loading()).toBe(false))

    studio.listProjects
      .mockRejectedValueOnce(new Error('初回の読込エラー'))
      .mockRejectedValueOnce(new Error('再試行の読込エラー'))
    studio.getSettings.mockResolvedValue({ ...DEFAULT_STUDIO_SETTINGS, defaultProductivity: 2.5 })
    await studio.notifyDataChanged()
    await new Promise((resolve) => setTimeout(resolve))

    await vi.waitFor(() => expect(app.error()).toBe('再試行の読込エラー'))
    expect(studio.listProjects).toHaveBeenCalledTimes(3)
    expect(app.settings()).toEqual(DEFAULT_STUDIO_SETTINGS)

    await studio.notifyDataChanged()
    await new Promise((resolve) => setTimeout(resolve))
    expect(app.error()).toBeNull()
    expect(app.settings().defaultProductivity).toBe(2.5)
  })

  it('次の変更通知を受けた後は、古い再読込の結果を表示しない', async () => {
    const studio = connectBackend()
    const app = TestBed.inject(Studio)
    await vi.waitFor(() => expect(app.loading()).toBe(false))

    const oldSettings = Promise.withResolvers<StudioSettings>()
    const latestSettings = Promise.withResolvers<StudioSettings>()
    studio.getSettings
      .mockReturnValueOnce(oldSettings.promise)
      .mockReturnValueOnce(latestSettings.promise)
    await studio.notifyDataChanged()
    await new Promise((resolve) => setTimeout(resolve))

    {
      await studio.notifyDataChanged()
      await new Promise((resolve) => setTimeout(resolve))
      oldSettings.resolve({ ...DEFAULT_STUDIO_SETTINGS, defaultProductivity: 2 })
      await oldSettings.promise
    }
    await new Promise((resolve) => setTimeout(resolve))
    expect(app.settings().defaultProductivity).toBe(DEFAULT_STUDIO_SETTINGS.defaultProductivity)

    {
      latestSettings.resolve({ ...DEFAULT_STUDIO_SETTINGS, defaultProductivity: 3 })
      await latestSettings.promise
    }
    await new Promise((resolve) => setTimeout(resolve))
    expect(app.settings().defaultProductivity).toBe(3)
  })
})

describe('バックエンドとの接続', () => {
  it('起動時の読込に失敗したら、コマンドが返したメッセージを表示する', async () => {
    const studio = connectBackend()
    studio.listProjects.mockRejectedValue('データベースを開けません。')

    const app = TestBed.inject(Studio)

    await vi.waitFor(() => expect(app.error()).toBe('データベースを開けません。'))
  })

  it('更新状態の変化を画面に反映する', async () => {
    connectBackend()
    const app = TestBed.inject(Studio)
    await vi.waitFor(() => expect(app.updateState()).toEqual({ status: 'idle' }))

    await emit('studio:update-state-changed', { status: 'ready', version: '1.0.0' })

    expect(app.updateState()).toEqual({ status: 'ready', version: '1.0.0' })
  })

  it('保存・編集・削除は選択した案件を対象とし、処理中の二重送信を防ぐ', async () => {
    const p = project('A')
    const calls = vi.fn((cmd: string) => {
      switch (cmd) {
        case 'list_projects':
          return [p]
        case 'get_settings':
          return DEFAULT_STUDIO_SETTINGS
        case 'get_update_state':
          return { status: 'idle' }
        case 'update_settings':
          return { ...DEFAULT_STUDIO_SETTINGS, defaultProductivity: 2 }
        case 'export_project_to_excel':
          throw new Error('出力失敗')
        case 'check_for_updates':
          throw new Error('更新失敗')
        default:
          return p
      }
    })
    mockIPC(calls, { shouldMockEvents: true })

    const app = TestBed.inject(Studio)
    expect(await app.select('A')).toBe(false)
    await vi.waitFor(() => expect(app.loading()).toBe(false))
    expect(await app.select('A')).toBe(true)

    const first = app.create('A', '案件')
    expect(await app.create('B', '')).toBe(false)
    expect(await first).toBe(true)
    expect(calls.mock.calls.filter(([cmd]) => cmd === 'create_project')).toHaveLength(1)

    await app.duplicate('A')
    await app.rename('A', 'A')

    app.entry.name.set('テスト')
    await app.saveEntry('A')
    expect(app.entry.name()).toBe('')

    const e = {
      id: '1',
      functionType: 'EI' as const,
      det: 5,
      referenceCount: 1,
      note: '',
      name: '入力'
    }
    app.entry.edit(e)
    await app.saveEntry('A')
    expect(app.entry.editing()).toBeNull()

    app.entry.edit(e)
    await app.deleteEntry('A', '2')
    expect(app.entry.editing()).toBe('1')
    await app.deleteEntry('A', '1')
    expect(app.entry.editing()).toBeNull()

    await app.saveRate('A')
    app.defaults.value.set('2')
    await app.saveDefault()
    expect(app.defaults.value()).toBe('2.00')

    expect(await app.exportExcel('A')).toBe(false)
    expect(app.error()).toBe('出力失敗')

    await app.update('checkForUpdates')
    expect(app.updateState()).toEqual({ status: 'error', message: '更新失敗' })
    expect(app.error()).toBe('出力失敗')

    await app.remove('A')
    expect(app.error()).toBeNull()
    expect(calls.mock.calls.map(([cmd]) => cmd)).toEqual(
      expect.arrayContaining([
        'duplicate_project',
        'rename_project',
        'create_function_entry',
        'update_function_entry',
        'delete_function_entry',
        'update_project_productivity',
        'delete_project'
      ])
    )
  })
})

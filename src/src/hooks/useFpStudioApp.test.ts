import { emit } from '@tauri-apps/api/event'
import { clearMocks, mockIPC } from '@tauri-apps/api/mocks'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest'

import {
  DEFAULT_STUDIO_SETTINGS,
  type FunctionEntry,
  type GetProjectInput,
  type ProjectDetail,
  type ProjectSummary,
  type StudioSettings
} from '../domain/fp'
import { useFpStudioApp } from './useFpStudioApp'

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
  cleanup()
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
    const { result } = renderHook(useFpStudioApp)
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    act(() => {
      result.current.actions.startEditingFunctionEntry(entry)
      result.current.projectProductivityForm.updateValue('3.5')
    })
    const changed = { ...selected, productivity: 2 }
    studio.listProjects.mockResolvedValue([other, changed])
    studio.getProject.mockResolvedValue(changed)
    await act(() => studio.notifyDataChanged())

    expect(result.current.selectedProject).toEqual(changed)
    expect(result.current.projectProductivityForm.productivity).toBe('3.5')
    expect(result.current.entryForm.editingEntryId).toBe(entry.id)

    const removed = { ...project('案件A'), productivity: 2 }
    studio.listProjects.mockResolvedValue([other, removed])
    studio.getProject.mockResolvedValue(removed)
    await act(() => studio.notifyDataChanged())

    expect(result.current.selectedProject).toEqual(removed)
    expect(result.current.entryForm.editingEntryId).toBeNull()
    expect(result.current.projectProductivityForm.productivity).toBe('3.5')
  })

  it('選択中の案件が削除されたら先頭の案件を選び、残りが無ければ選択を解除する', async () => {
    const studio = connectBackend()
    const selected = project('案件A')
    const remaining = { ...project('案件B'), productivity: 2 }
    studio.listProjects.mockResolvedValue([selected, remaining])
    studio.getProject.mockResolvedValue(selected)
    const { result } = renderHook(useFpStudioApp)
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    act(() => result.current.projectProductivityForm.updateValue('3.5'))
    studio.listProjects.mockResolvedValue([remaining])
    studio.getProject.mockResolvedValue(remaining)
    await act(() => studio.notifyDataChanged())

    expect(result.current.selectedProjectId).toBe(remaining.id)
    expect(studio.getProject).toHaveBeenLastCalledWith({ projectId: remaining.id })
    expect(result.current.projectProductivityForm.productivity).toBe('2.00')

    studio.listProjects.mockResolvedValue([])
    await act(() => studio.notifyDataChanged())

    expect(result.current.selectedProjectId).toBeNull()
    expect(result.current.selectedProject).toBeNull()
  })

  it('一時的な読込エラーの後、次の変更通知が無くても自動で再読込する', async () => {
    const studio = connectBackend()
    const { result } = renderHook(useFpStudioApp)
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    studio.listProjects.mockRejectedValueOnce(new Error('一時的な読込エラー'))
    studio.getSettings.mockResolvedValue({ ...DEFAULT_STUDIO_SETTINGS, defaultProductivity: 2.5 })
    await act(() => studio.notifyDataChanged())

    expect(result.current.studioSettings.defaultProductivity).toBe(
      DEFAULT_STUDIO_SETTINGS.defaultProductivity
    )
    await waitFor(() => expect(result.current.studioSettings.defaultProductivity).toBe(2.5))
    expect(studio.listProjects).toHaveBeenCalledTimes(3)
    expect(result.current.errorMessage).toBeNull()
  })

  it('再試行も失敗したときはエラーを表示し、次の通知で更新を再開する', async () => {
    const studio = connectBackend()
    const { result } = renderHook(useFpStudioApp)
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    studio.listProjects
      .mockRejectedValueOnce(new Error('初回の読込エラー'))
      .mockRejectedValueOnce(new Error('再試行の読込エラー'))
    studio.getSettings.mockResolvedValue({ ...DEFAULT_STUDIO_SETTINGS, defaultProductivity: 2.5 })
    await act(() => studio.notifyDataChanged())

    await waitFor(() => expect(result.current.errorMessage).toBe('再試行の読込エラー'))
    expect(studio.listProjects).toHaveBeenCalledTimes(3)
    expect(result.current.studioSettings).toEqual(DEFAULT_STUDIO_SETTINGS)

    await act(() => studio.notifyDataChanged())
    expect(result.current.errorMessage).toBeNull()
    expect(result.current.studioSettings.defaultProductivity).toBe(2.5)
  })

  it('次の変更通知を受けた後は、古い再読込の結果を表示しない', async () => {
    const studio = connectBackend()
    const { result } = renderHook(useFpStudioApp)
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    const oldSettings = Promise.withResolvers<StudioSettings>()
    const latestSettings = Promise.withResolvers<StudioSettings>()
    studio.getSettings
      .mockReturnValueOnce(oldSettings.promise)
      .mockReturnValueOnce(latestSettings.promise)
    await act(() => studio.notifyDataChanged())

    await act(async () => {
      await studio.notifyDataChanged()
      oldSettings.resolve({ ...DEFAULT_STUDIO_SETTINGS, defaultProductivity: 2 })
      await oldSettings.promise
    })
    expect(result.current.studioSettings.defaultProductivity).toBe(
      DEFAULT_STUDIO_SETTINGS.defaultProductivity
    )

    await act(async () => {
      latestSettings.resolve({ ...DEFAULT_STUDIO_SETTINGS, defaultProductivity: 3 })
      await latestSettings.promise
    })
    expect(result.current.studioSettings.defaultProductivity).toBe(3)
  })
})

describe('バックエンドとの接続', () => {
  it('起動時の読込に失敗したら、コマンドが返したメッセージを表示する', async () => {
    const studio = connectBackend()
    studio.listProjects.mockRejectedValue('データベースを開けません。')

    const { result } = renderHook(useFpStudioApp)

    await waitFor(() => expect(result.current.errorMessage).toBe('データベースを開けません。'))
  })

  it('更新状態の変化を画面に反映する', async () => {
    connectBackend()
    const { result } = renderHook(useFpStudioApp)
    await waitFor(() => expect(result.current.updateState).toEqual({ status: 'idle' }))

    await act(() => emit('studio:update-state-changed', { status: 'ready', version: '1.0.0' }))

    expect(result.current.updateState).toEqual({ status: 'ready', version: '1.0.0' })
  })
})

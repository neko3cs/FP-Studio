import { emit } from '@tauri-apps/api/event'
import { clearMocks, mockIPC } from '@tauri-apps/api/mocks'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { StudioCommandsService } from './studio.service'

const studio = new StudioCommandsService()
const project = { projectId: 'project-1' }
const entryInput = {
  ...project,
  name: '受注登録',
  functionType: 'EI' as const,
  det: 4,
  referenceCount: 1,
  note: ''
}

afterEach(() => {
  clearMocks()
})

describe('業務データのコマンド', () => {
  const cases: [string, () => Promise<unknown>, string, object][] = [
    ['listProjects', () => studio.listProjects(), 'list_projects', {}],
    ['getProject', () => studio.getProject(project), 'get_project', { input: project }],
    [
      'createProject',
      () => studio.createProject({ name: '受注管理', description: '' }),
      'create_project',
      { input: { name: '受注管理', description: '' } }
    ],
    [
      'duplicateProject',
      () => studio.duplicateProject(project),
      'duplicate_project',
      { input: project }
    ],
    [
      'renameProject',
      () => studio.renameProject({ ...project, name: '新名称' }),
      'rename_project',
      { input: { ...project, name: '新名称' } }
    ],
    ['deleteProject', () => studio.deleteProject(project), 'delete_project', { input: project }],
    [
      'createFunctionEntry',
      () => studio.createFunctionEntry(entryInput),
      'create_function_entry',
      { input: entryInput }
    ],
    [
      'updateFunctionEntry',
      () => studio.updateFunctionEntry({ ...entryInput, entryId: 'entry-1' }),
      'update_function_entry',
      { input: { ...entryInput, entryId: 'entry-1' } }
    ],
    [
      'deleteFunctionEntry',
      () => studio.deleteFunctionEntry({ ...project, entryId: 'entry-1' }),
      'delete_function_entry',
      { input: { ...project, entryId: 'entry-1' } }
    ],
    [
      'updateProjectProductivity',
      () => studio.updateProjectProductivity({ ...project, productivity: 1.5 }),
      'update_project_productivity',
      { input: { ...project, productivity: 1.5 } }
    ],
    ['getSettings', () => studio.getSettings(), 'get_settings', {}],
    [
      'updateSettings',
      () => studio.updateSettings({ defaultProductivity: 2 }),
      'update_settings',
      { input: { defaultProductivity: 2 } }
    ],
    [
      'exportProjectToExcel',
      () => studio.exportProjectToExcel(project),
      'export_project_to_excel',
      { input: project }
    ]
  ]

  it.each(cases)(
    '%s は対応する Rust コマンドを呼び、戻り値を返す',
    async (_, call, command, args) => {
      const handler = vi.fn(() => ({ from: command }))
      mockIPC(handler)

      await expect(call()).resolves.toEqual({ from: command })
      expect(handler).toHaveBeenCalledExactlyOnceWith(command, args)
    }
  )

  it('文字列で返るコマンドの失敗は、同じメッセージの Error にする', async () => {
    mockIPC(() => Promise.reject('対象のプロジェクトが見つかりません。'))

    await expect(studio.getProject(project)).rejects.toStrictEqual(
      new Error('対象のプロジェクトが見つかりません。')
    )
  })

  it('文字列以外の失敗はそのまま伝える', async () => {
    const failure = new TypeError('IPC failure')
    mockIPC(() => Promise.reject(failure))

    await expect(studio.listProjects()).rejects.toBe(failure)
  })
})

describe('保存データの変更通知', () => {
  it('解除するまで通知を受け取る', async () => {
    mockIPC(() => undefined, { shouldMockEvents: true })
    const listener = vi.fn()

    const subscription = studio.dataChanged().subscribe(() => listener())
    // 登録は非同期のため、届くようになるまで送り直す。
    await vi.waitFor(async () => {
      listener.mockClear()
      await emit('studio:data-changed')
      expect(listener).toHaveBeenCalledExactlyOnceWith()
    })

    subscription.unsubscribe()
    await vi.waitFor(async () => {
      listener.mockClear()
      await emit('studio:data-changed')
      expect(listener).not.toHaveBeenCalled()
    })
  })
})

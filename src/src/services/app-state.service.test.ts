import { TestBed } from '@angular/core/testing'
import { emit } from '@tauri-apps/api/event'
import { clearMocks, mockIPC } from '@tauri-apps/api/mocks'
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest'

import {
  DEFAULT_STUDIO_SETTINGS,
  type FunctionEntry,
  type ProjectDetail,
  type StudioSettings
} from '../domain/fp'
import { AppStateService } from './app-state.service'

type Handler = (input: Record<string, unknown>) => unknown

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

function project(id: string, changes: Partial<ProjectDetail> = {}): ProjectDetail {
  return {
    id,
    name: id,
    description: '',
    productivity: 1,
    createdAt: '2026-12-09',
    updatedAt: '2026-12-09',
    functionCount: 0,
    totalFunctionPoints: 0,
    estimatedEffortDays: 0,
    entries: [],
    ...changes
  }
}

interface Backend {
  stored: { projects: ProjectDetail[]; settings: StudioSettings }
}

type Command =
  | 'list_projects'
  | 'get_project'
  | 'get_settings'
  | 'create_project'
  | 'duplicate_project'
  | 'rename_project'
  | 'delete_project'
  | 'create_function_entry'
  | 'update_function_entry'
  | 'delete_function_entry'
  | 'update_project_productivity'
  | 'update_settings'
  | 'export_project_to_excel'
  | 'get_update_state'
  | 'check_for_updates'
  | 'install_update'
  | 'open_release_page'

type Handlers = Record<Command, Mock<Handler>>

/** 保存内容を持つ IPC モック。コマンドごとの失敗や遅延は `handlers` を差し替えて作る。 */
function connectBackend(initial: ProjectDetail[] = []): Backend & { handlers: Handlers } {
  const stored: { projects: ProjectDetail[]; settings: StudioSettings } = {
    projects: initial,
    settings: DEFAULT_STUDIO_SETTINGS
  }
  const detail = (projectId: unknown): ProjectDetail | null =>
    stored.projects.find((candidate) => candidate.id === projectId) ?? null
  const handlers: Handlers = {
    list_projects: vi.fn<Handler>(() => stored.projects),
    get_project: vi.fn<Handler>(({ projectId }) => detail(projectId)),
    get_settings: vi.fn<Handler>(() => stored.settings),
    create_project: vi.fn<Handler>(({ name }) => {
      const created = project(name as string)
      stored.projects = [created, ...stored.projects]
      return created
    }),
    duplicate_project: vi.fn<Handler>(({ projectId }) => {
      const copy = project(`${String(projectId)} コピー`)
      stored.projects = [copy, ...stored.projects]
      return copy
    }),
    rename_project: vi.fn<Handler>(({ projectId, name }) => {
      const renamed = { ...detail(projectId)!, name: name as string }
      stored.projects = stored.projects.map((item) => (item.id === projectId ? renamed : item))
      return renamed
    }),
    delete_project: vi.fn<Handler>(({ projectId }) => {
      stored.projects = stored.projects.filter((item) => item.id !== projectId)
    }),
    create_function_entry: vi.fn<Handler>(({ projectId }) => detail(projectId)),
    update_function_entry: vi.fn<Handler>(({ projectId }) => detail(projectId)),
    delete_function_entry: vi.fn<Handler>(({ projectId }) => detail(projectId)),
    update_project_productivity: vi.fn<Handler>(({ projectId, productivity }) => {
      const updated = { ...detail(projectId)!, productivity: productivity as number }
      stored.projects = stored.projects.map((item) => (item.id === projectId ? updated : item))
      return updated
    }),
    update_settings: vi.fn<Handler>(({ defaultProductivity }) => {
      stored.settings = {
        ...stored.settings,
        defaultProductivity: defaultProductivity as number
      }
      return stored.settings
    }),
    export_project_to_excel: vi.fn<Handler>(() => undefined),
    get_update_state: vi.fn<Handler>(() => ({ status: 'idle' })),
    check_for_updates: vi.fn<Handler>(() => undefined),
    install_update: vi.fn<Handler>(() => undefined),
    open_release_page: vi.fn<Handler>(() => undefined)
  }
  mockIPC(
    (command, args) => {
      const handler = handlers[command as Command]
      return handler((args as { input?: Record<string, unknown> }).input ?? {})
    },
    { shouldMockEvents: true }
  )
  return { stored, handlers }
}

async function start(): Promise<AppStateService> {
  const state = TestBed.inject(AppStateService)
  state.start()
  await vi.waitFor(() => expect(state.isLoading()).toBe(false))
  return state
}

/** 操作の完了（処理中フラグが下りる）まで待つ。 */
async function finish(state: AppStateService): Promise<void> {
  await vi.waitFor(() => expect(state.isBusy()).toBe(false))
}

/** 予約済みの非同期処理と effect を流す。 */
async function flush(): Promise<void> {
  for (let i = 0; i < 3; i++) {
    TestBed.tick()
    await new Promise((resolve) => setTimeout(resolve))
  }
}

async function notifyDataChanged(): Promise<void> {
  await emit('studio:data-changed')
  await flush()
}

afterEach(async () => {
  // 購読の解除は非同期なので、モックを外す前に完了させる
  TestBed.resetTestingModule()
  await new Promise((resolve) => setTimeout(resolve))
  clearMocks()
})

describe('起動', () => {
  it('先頭の案件と設定を読み込み、入力欄に保存値を反映する', async () => {
    const backend = connectBackend([project('案件A', { productivity: 2 }), project('案件B')])
    backend.stored.settings = { ...DEFAULT_STUDIO_SETTINGS, defaultProductivity: 1.5 }

    const state = await start()

    expect(state.projects()).toHaveLength(2)
    expect(state.selectedProjectId()).toBe('案件A')
    expect(state.selectedProject()?.name).toBe('案件A')
    expect(state.productivityForm.value()).toBe('2.00')
    expect(state.defaultProductivityForm.value()).toBe('1.50')
    expect(state.view()).toBe('workspace')
    expect(state.errorMessage()).toBeNull()
  })

  it('2 回目以降の開始では読み直さない', async () => {
    const backend = connectBackend()
    const state = await start()

    state.start()
    await flush()

    expect(backend.handlers.list_projects).toHaveBeenCalledTimes(1)
  })

  it('読込に失敗したら、コマンドが返したメッセージを表示する', async () => {
    const backend = connectBackend()
    backend.handlers.list_projects.mockImplementation(() =>
      Promise.reject('データベースを開けません。')
    )

    const state = await start()

    expect(state.errorMessage()).toBe('データベースを開けません。')
  })

  it('更新状態の変化を反映する', async () => {
    connectBackend()
    const state = await start()
    await vi.waitFor(() => expect(state.updateState()).toEqual({ status: 'idle' }))

    await emit('studio:update-state-changed', { status: 'ready', version: '1.0.0' })

    expect(state.updateState()).toEqual({ status: 'ready', version: '1.0.0' })
  })

  it('アップデートの操作は対応するコマンドを呼ぶ', async () => {
    const backend = connectBackend()
    const state = await start()

    state.checkForUpdates()
    state.installUpdate()
    state.openReleasePage()

    await vi.waitFor(() => expect(backend.handlers.open_release_page).toHaveBeenCalledTimes(1))
    expect(backend.handlers.check_for_updates).toHaveBeenCalledTimes(1)
    expect(backend.handlers.install_update).toHaveBeenCalledTimes(1)
  })
})

describe('アップデートの失敗', () => {
  it('更新状態を取得できなければ、更新状態を error にして理由を持たせる', async () => {
    const backend = connectBackend()
    backend.handlers.get_update_state.mockImplementation(() =>
      Promise.reject('更新状態を取得できません。')
    )

    const state = await start()

    await vi.waitFor(() =>
      expect(state.updateState()).toEqual({
        status: 'error',
        message: '更新状態を取得できません。'
      })
    )
  })

  it.each([
    ['更新の確認', 'check_for_updates', 'checkForUpdates'],
    ['インストール', 'install_update', 'installUpdate'],
    ['リリースページの表示', 'open_release_page', 'openReleasePage']
  ] as const)(
    '%sに失敗したら、更新状態を error にして理由を持たせる',
    async (_, command, operation) => {
      const backend = connectBackend()
      const state = await start()
      await vi.waitFor(() => expect(state.updateState()).toEqual({ status: 'idle' }))
      backend.handlers[command].mockImplementationOnce(() => Promise.reject('更新に失敗しました。'))

      state[operation]()

      await vi.waitFor(() =>
        expect(state.updateState()).toEqual({ status: 'error', message: '更新に失敗しました。' })
      )
    }
  )
})

describe('プロジェクトの操作', () => {
  it('作成すると入力を消して作成した案件を選ぶ', async () => {
    const backend = connectBackend([project('案件A')])
    const state = await start()
    state.projectForm.setName('新規案件')

    state.createProject()
    expect(state.isBusy()).toBe(true)
    await finish(state)

    expect(backend.handlers.create_project).toHaveBeenCalledWith({
      name: '新規案件',
      description: ''
    })
    expect(state.selectedProjectId()).toBe('新規案件')
    expect(state.projects()).toHaveLength(2)
    expect(state.projectForm.values().name).toBe('')
  })

  it('複製すると複製先を選び、機能の編集を終える', async () => {
    connectBackend([project('案件A', { entries: [entry] })])
    const state = await start()
    state.startEditingFunctionEntry(entry)

    state.duplicateProject('案件A')
    await finish(state)

    expect(state.selectedProject()?.id).toBe('案件A コピー')
    expect(state.entryForm.editingEntryId()).toBeNull()
  })

  it.each([
    ['案件A', '新名称'],
    ['案件B', '案件A']
  ])('%s の名前を変えても選択は変えない', async (target, selectedName) => {
    connectBackend([project('案件A'), project('案件B')])
    const state = await start()

    state.renameProject(target, '新名称')
    await finish(state)

    expect(state.selectedProjectId()).toBe('案件A')
    expect(state.selectedProject()?.name).toBe(selectedName)
    expect(state.projects().find((item) => item.id === target)?.name).toBe('新名称')
  })

  it('先頭でない案件を選んでいるとき、ほかの案件を操作しても選択を保つ', async () => {
    connectBackend([project('案件A'), project('案件B')])
    const state = await start()
    state.selectProject('案件B')
    await finish(state)

    state.renameProject('案件A', '新名称')
    await finish(state)

    expect(state.selectedProjectId()).toBe('案件B')
  })

  it('選択すると詳細を読み込み、機能の編集を終える', async () => {
    connectBackend([project('案件A'), project('案件B', { productivity: 3 })])
    const state = await start()
    state.startEditingFunctionEntry(entry)

    state.selectProject('案件B')
    await finish(state)

    expect(state.selectedProject()?.id).toBe('案件B')
    expect(state.productivityForm.value()).toBe('3.00')
    expect(state.entryForm.editingEntryId()).toBeNull()
  })

  it('選択中の案件を選び直しても、機能の編集を続けられる', async () => {
    connectBackend([project('案件A', { entries: [entry] })])
    const state = await start()
    state.startEditingFunctionEntry(entry)

    state.selectProject('案件A')
    await finish(state)

    expect(state.entryForm.editingEntryId()).toBe('entry-1')
  })

  it.each([
    ['選択', (state: AppStateService) => state.selectProject('案件B')],
    ['複製', (state: AppStateService) => state.duplicateProject('案件A')]
  ])('%sした案件の詳細を読み込めなければ、元の案件の選択と入力を保つ', async (_, operate) => {
    const backend = connectBackend([project('案件A', { entries: [entry] }), project('案件B')])
    const state = await start()
    state.startEditingFunctionEntry(entry)
    backend.handlers.get_project.mockImplementationOnce(() =>
      Promise.reject('案件を読み込めません。')
    )

    operate(state)
    await finish(state)

    expect(state.errorMessage()).toBe('案件を読み込めません。')
    expect(state.selectedProjectId()).toBe('案件A')
    expect(state.selectedProject()?.id).toBe('案件A')
    expect(state.entryForm.editingEntryId()).toBe('entry-1')
  })

  it('処理中に届いた別の操作は受け付けない', async () => {
    const backend = connectBackend([project('案件A'), project('案件B')])
    const state = await start()
    const exporting = Promise.withResolvers<void>()
    backend.handlers.export_project_to_excel.mockImplementationOnce(() => exporting.promise)
    state.exportProjectToExcel('案件A')

    state.selectProject('案件B')
    await flush()
    expect(state.isBusy()).toBe(true)

    exporting.resolve()
    await finish(state)
    expect(state.selectedProjectId()).toBe('案件A')
  })

  it('選択中の案件を削除すると残りの先頭を選ぶ', async () => {
    connectBackend([project('案件A'), project('案件B')])
    const state = await start()

    state.deleteProject('案件A')
    await finish(state)

    expect(state.selectedProjectId()).toBe('案件B')
  })

  it('次に選ぶ案件が外部で削除されていたら、残っている案件を選ぶ', async () => {
    const backend = connectBackend([project('案件A'), project('案件B'), project('案件C')])
    const state = await start()
    backend.stored.projects = [project('案件A'), project('案件C')]

    state.deleteProject('案件A')
    await finish(state)

    expect(state.selectedProjectId()).toBe('案件C')
  })

  it('削除した後に次の案件を読み込めなければ、選択を解除する', async () => {
    const backend = connectBackend([project('案件A'), project('案件B')])
    const state = await start()
    backend.handlers.get_project.mockImplementationOnce(() =>
      Promise.reject('案件を読み込めません。')
    )

    state.deleteProject('案件A')
    await finish(state)

    expect(state.errorMessage()).toBe('案件を読み込めません。')
    expect(state.projects().map((item) => item.id)).toEqual(['案件B'])
    expect(state.selectedProject()).toBeNull()
  })

  it('選択していない案件を削除しても選択を保つ', async () => {
    connectBackend([project('案件A'), project('案件B'), project('案件C')])
    const state = await start()
    state.selectProject('案件B')
    await finish(state)

    state.deleteProject('案件A')
    await finish(state)

    expect(state.selectedProjectId()).toBe('案件B')
  })

  it('最後の案件を削除すると選択を解除する', async () => {
    connectBackend([project('案件A')])
    const state = await start()

    state.deleteProject('案件A')
    await finish(state)

    expect(state.selectedProjectId()).toBeNull()
    expect(state.selectedProject()).toBeNull()
  })

  it('Excel 出力は選んだ案件を指定する', async () => {
    const backend = connectBackend([project('案件A')])
    const state = await start()

    state.exportProjectToExcel('案件A')
    await finish(state)

    expect(backend.handlers.export_project_to_excel).toHaveBeenCalledWith({
      projectId: '案件A'
    })
  })
})

describe('機能の操作', () => {
  const input = {
    projectId: '案件A',
    name: '受注登録',
    functionType: 'EI',
    det: 4,
    referenceCount: 1,
    note: ''
  }

  it('追加すると数値に変換して保存し、入力欄を戻す', async () => {
    const backend = connectBackend([project('案件A')])
    const state = await start()
    state.entryForm.fields.name().value.set('受注登録')

    state.submitFunctionEntry()
    await finish(state)

    expect(backend.handlers.create_function_entry).toHaveBeenCalledWith(input)
    expect(state.entryForm.values().name).toBe('')
  })

  it('編集中の送信は対象の機能を更新する', async () => {
    const backend = connectBackend([project('案件A', { entries: [entry] })])
    const state = await start()
    state.startEditingFunctionEntry(entry)

    state.submitFunctionEntry()
    await finish(state)

    expect(backend.handlers.update_function_entry).toHaveBeenCalledWith({
      ...input,
      entryId: 'entry-1'
    })
    expect(backend.handlers.create_function_entry).not.toHaveBeenCalled()
    expect(state.entryForm.isEditing()).toBe(false)
  })

  it('編集をキャンセルすると追加モードに戻る', async () => {
    connectBackend([project('案件A', { entries: [entry] })])
    const state = await start()
    state.startEditingFunctionEntry(entry)

    state.cancelEditingFunctionEntry()

    expect(state.entryForm.isEditing()).toBe(false)
  })

  it.each([
    ['entry-1', null],
    ['entry-2', 'entry-1']
  ])('%s を削除した後の編集対象は %s', async (deletedId, editingId) => {
    const backend = connectBackend([project('案件A', { entries: [entry] })])
    const state = await start()
    state.startEditingFunctionEntry(entry)

    state.deleteFunctionEntry(deletedId)
    await finish(state)

    expect(backend.handlers.delete_function_entry).toHaveBeenCalledWith({
      projectId: '案件A',
      entryId: deletedId
    })
    expect(state.entryForm.editingEntryId()).toBe(editingId)
  })

  it('案件を選んでいないときは保存も削除もしない', async () => {
    const backend = connectBackend()
    const state = await start()

    state.submitFunctionEntry()
    state.deleteFunctionEntry('entry-1')
    state.updateProjectProductivity()
    await flush()

    expect(backend.handlers.create_function_entry).not.toHaveBeenCalled()
    expect(backend.handlers.delete_function_entry).not.toHaveBeenCalled()
    expect(backend.handlers.update_project_productivity).not.toHaveBeenCalled()
    expect(state.isBusy()).toBe(false)
  })
})

describe('生産性の保存', () => {
  it('プロジェクトの生産性を保存して新しい現在値にする', async () => {
    const backend = connectBackend([project('案件A')])
    const state = await start()
    state.productivityForm.fields.productivity().value.set('1.5')

    state.updateProjectProductivity()
    await finish(state)

    expect(backend.handlers.update_project_productivity).toHaveBeenCalledWith({
      projectId: '案件A',
      productivity: 1.5
    })
    expect(state.productivityForm.value()).toBe('1.50')
    expect(state.productivityForm.canSubmit()).toBe(false)
  })

  it('デフォルト生産性を保存して新しい現在値にする', async () => {
    connectBackend()
    const state = await start()
    state.defaultProductivityForm.fields.productivity().value.set('2.5')

    state.updateDefaultProductivity()
    await finish(state)

    expect(state.studioSettings().defaultProductivity).toBe(2.5)
    expect(state.defaultProductivityForm.value()).toBe('2.50')
    expect(state.defaultProductivityForm.canSubmit()).toBe(false)
  })
})

describe('操作の失敗', () => {
  it('メッセージを表示し、次の操作を始めると消す', async () => {
    const backend = connectBackend([project('案件A')])
    const state = await start()
    backend.handlers.export_project_to_excel.mockImplementationOnce(() =>
      Promise.reject('保存できませんでした。')
    )

    state.exportProjectToExcel('案件A')
    await finish(state)
    expect(state.errorMessage()).toBe('保存できませんでした。')

    state.exportProjectToExcel('案件A')
    expect(state.errorMessage()).toBeNull()
    await finish(state)
  })

  it('Error でない失敗は汎用メッセージを表示する', async () => {
    const backend = connectBackend([project('案件A')])
    const state = await start()
    backend.handlers.export_project_to_excel.mockImplementationOnce(() => Promise.reject(500))

    state.exportProjectToExcel('案件A')
    await finish(state)

    expect(state.errorMessage()).toBe('予期しないエラーが発生しました。')
  })
})

describe('外部変更の取り込み', () => {
  it('選択中の案件が残る間は未保存の入力を保ち、消えた機能の編集を終える', async () => {
    const selected = project('案件A', { entries: [entry] })
    const backend = connectBackend([selected, project('案件B')])
    const state = await start()
    state.startEditingFunctionEntry(entry)
    state.productivityForm.fields.productivity().value.set('3.5')

    const changed = { ...selected, productivity: 2 }
    backend.stored.projects = [project('案件B'), changed]
    await notifyDataChanged()

    expect(state.selectedProject()).toEqual(changed)
    expect(state.productivityForm.value()).toBe('3.5')
    expect(state.entryForm.editingEntryId()).toBe('entry-1')

    backend.stored.projects = [project('案件B'), project('案件A', { productivity: 2 })]
    await notifyDataChanged()

    expect(state.entryForm.editingEntryId()).toBeNull()
    expect(state.productivityForm.value()).toBe('3.5')
  })

  it('選択中の案件が消えたら先頭を選び、残りがなければ解除する', async () => {
    const backend = connectBackend([project('案件A'), project('案件B', { productivity: 2 })])
    const state = await start()
    state.startEditingFunctionEntry(entry)
    state.productivityForm.fields.productivity().value.set('3.5')

    backend.stored.projects = [project('案件B', { productivity: 2 })]
    await notifyDataChanged()

    expect(state.selectedProjectId()).toBe('案件B')
    expect(state.productivityForm.value()).toBe('2.00')
    expect(state.entryForm.editingEntryId()).toBeNull()

    backend.stored.projects = []
    backend.stored.settings = { ...DEFAULT_STUDIO_SETTINGS, defaultProductivity: 4 }
    await notifyDataChanged()

    expect(state.selectedProjectId()).toBeNull()
    expect(state.selectedProject()).toBeNull()
    expect(state.productivityForm.value()).toBe('4.00')
    expect(state.defaultProductivityForm.value()).toBe('4.00')
  })

  it('一時的な失敗は、通知がなくても自動で再読込する', async () => {
    const backend = connectBackend()
    const state = await start()
    backend.handlers.list_projects.mockImplementationOnce(() =>
      Promise.reject('一時的な読込エラー')
    )
    backend.stored.settings = { ...DEFAULT_STUDIO_SETTINGS, defaultProductivity: 2.5 }

    await notifyDataChanged()
    expect(state.studioSettings()).toEqual(DEFAULT_STUDIO_SETTINGS)

    await vi.waitFor(() => expect(state.studioSettings().defaultProductivity).toBe(2.5))
    expect(backend.handlers.list_projects).toHaveBeenCalledTimes(3)
    expect(state.errorMessage()).toBeNull()
  })

  it('再試行も失敗したら表示し、次の通知で取り込みを再開する', async () => {
    const backend = connectBackend()
    const state = await start()
    backend.handlers.list_projects
      .mockImplementationOnce(() => Promise.reject('初回の読込エラー'))
      .mockImplementationOnce(() => Promise.reject('再試行の読込エラー'))

    await notifyDataChanged()

    await vi.waitFor(() => expect(state.errorMessage()).toBe('再試行の読込エラー'))
    await flush()
    expect(backend.handlers.list_projects).toHaveBeenCalledTimes(3)

    await notifyDataChanged()
    expect(state.errorMessage()).toBeNull()
  })

  it('次の通知を受けた後は、古い読込結果を捨てる', async () => {
    const backend = connectBackend()
    const state = await start()
    const older = Promise.withResolvers<StudioSettings>()
    const latest = Promise.withResolvers<StudioSettings>()
    backend.handlers.get_settings
      .mockImplementationOnce(() => older.promise)
      .mockImplementationOnce(() => latest.promise)

    await notifyDataChanged()
    await notifyDataChanged()
    older.resolve({ ...DEFAULT_STUDIO_SETTINGS, defaultProductivity: 2 })
    await flush()
    expect(state.studioSettings()).toEqual(DEFAULT_STUDIO_SETTINGS)

    latest.resolve({ ...DEFAULT_STUDIO_SETTINGS, defaultProductivity: 3 })
    await flush()
    expect(state.studioSettings().defaultProductivity).toBe(3)
  })

  it('古い読込の失敗は表示せず、再試行もしない', async () => {
    const backend = connectBackend()
    const state = await start()
    const older = Promise.withResolvers<StudioSettings>()
    backend.handlers.get_settings.mockImplementationOnce(() => older.promise)

    await notifyDataChanged()
    await notifyDataChanged()
    older.reject('古い読込エラー')
    await flush()

    expect(state.errorMessage()).toBeNull()
    expect(backend.handlers.get_settings).toHaveBeenCalledTimes(3)
  })

  it('詳細の読込中に次の通知が来たら、古い詳細を反映しない', async () => {
    const backend = connectBackend([project('案件A')])
    const state = await start()
    const older = Promise.withResolvers<ProjectDetail>()
    backend.handlers.get_project.mockImplementationOnce(() => older.promise)

    await notifyDataChanged()
    backend.stored.projects = [project('案件A', { name: '最新の名称' })]
    await notifyDataChanged()
    older.resolve(project('案件A', { name: '古い名称' }))
    await flush()

    expect(state.selectedProject()?.name).toBe('最新の名称')
  })

  it('読込中に GUI の操作が始まったら結果を捨て、操作の完了後に読み直す', async () => {
    const backend = connectBackend([project('案件A')])
    const state = await start()
    const older = Promise.withResolvers<StudioSettings>()
    backend.handlers.get_settings.mockImplementationOnce(() => older.promise)
    await notifyDataChanged()

    const exporting = Promise.withResolvers<void>()
    backend.handlers.export_project_to_excel.mockImplementationOnce(() => exporting.promise)
    state.exportProjectToExcel('案件A')
    older.resolve({ ...DEFAULT_STUDIO_SETTINGS, defaultProductivity: 9 })
    await flush()
    expect(state.studioSettings()).toEqual(DEFAULT_STUDIO_SETTINGS)

    backend.stored.settings = { ...DEFAULT_STUDIO_SETTINGS, defaultProductivity: 3 }
    exporting.resolve()
    await finish(state)
    await flush()

    expect(state.studioSettings().defaultProductivity).toBe(3)
  })

  it('処理中に届いた通知は、操作の完了後に取り込む', async () => {
    const backend = connectBackend([project('案件A')])
    const state = await start()
    const exporting = Promise.withResolvers<void>()
    backend.handlers.export_project_to_excel.mockImplementationOnce(() => exporting.promise)
    state.exportProjectToExcel('案件A')

    await notifyDataChanged()
    expect(backend.handlers.get_settings).toHaveBeenCalledTimes(1)

    exporting.resolve()
    await finish(state)
    await flush()

    expect(backend.handlers.get_settings).toHaveBeenCalledTimes(2)
  })
})

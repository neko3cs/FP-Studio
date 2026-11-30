import { afterEach, beforeEach, describe, expect, it, vi, type Mocked } from 'vitest'

import { createStudioService, type StudioService } from './studio-service'
import type { StudioRepository } from '../repositories/studio-repository'
import {
  DEFAULT_STUDIO_SETTINGS,
  type CreateFunctionEntryInput,
  type FunctionEntry,
  type StudioSettings,
  type UpdateFunctionEntryInput
} from '@shared/fp'

type ProjectRecord = NonNullable<ReturnType<StudioRepository['getProject']>>

const NOW = '2026-01-01T00:00:00.000Z'
const PAST = '2025-12-31T00:00:00.000Z'
const FIRST_UUID = '11111111-1111-4111-8111-111111111111'
const SECOND_UUID = '22222222-2222-4222-8222-222222222222'

const PRODUCTIVITY_ERROR = '生産性は0より大きい数値で入力してください。'

function buildProject(overrides: Partial<ProjectRecord> = {}): ProjectRecord {
  return {
    id: 'project-1',
    name: '案件A',
    description: '',
    createdAt: PAST,
    updatedAt: PAST,
    productivity: 1,
    ...overrides
  }
}

function buildEntry(overrides: Partial<FunctionEntry> = {}): FunctionEntry {
  return {
    id: 'entry-1',
    projectId: 'project-1',
    name: '顧客登録',
    functionType: 'EI',
    det: 5,
    referenceCount: 2,
    difficulty: 'Average',
    functionPoints: 4,
    note: '',
    createdAt: PAST,
    updatedAt: PAST,
    ...overrides
  }
}

function buildCreateEntryInput(
  overrides: Partial<CreateFunctionEntryInput> = {}
): CreateFunctionEntryInput {
  return {
    projectId: 'project-1',
    name: '顧客登録',
    functionType: 'EI',
    det: 5,
    referenceCount: 2,
    note: '',
    ...overrides
  }
}

function buildUpdateEntryInput(
  overrides: Partial<UpdateFunctionEntryInput> = {}
): UpdateFunctionEntryInput {
  return { ...buildCreateEntryInput(), entryId: 'entry-1', ...overrides }
}

function createTestSettings(overrides: Partial<StudioSettings> = {}): StudioSettings {
  return { ...DEFAULT_STUDIO_SETTINGS, ...overrides }
}

/**
 * EI だけを書き換えた設定。DET 3 以上・FTR 1 以上で High になり、High の重みは 60。
 * 標準値なら DET=4・FTR=1 は Low（3 FP）なので、どちらが使われたかを区別できる。
 */
function createCustomEiSettings(): StudioSettings {
  return createTestSettings({
    difficultyRules: DEFAULT_STUDIO_SETTINGS.difficultyRules.map((rule) =>
      rule.functionType === 'EI' ? { functionType: 'EI', det: [1, 2], reference: [0, 0] } : rule
    ),
    weightTable: {
      ...DEFAULT_STUDIO_SETTINGS.weightTable,
      EI: { Low: 30, Average: 40, High: 60 }
    }
  })
}

interface RepositoryState {
  /** `getProject` の戻り値。`null` で「プロジェクトが存在しない」状態にする。 */
  project?: ProjectRecord | null
  projects?: ProjectRecord[]
  entries?: FunctionEntry[]
  settings?: StudioSettings
}

function createRepositoryMock({
  project = buildProject(),
  projects = [],
  entries = [],
  settings = createTestSettings()
}: RepositoryState = {}): Mocked<StudioRepository> {
  return {
    listProjects: vi.fn<StudioRepository['listProjects']>().mockReturnValue(projects),
    getProject: vi.fn<StudioRepository['getProject']>().mockReturnValue(project),
    createProject: vi.fn<StudioRepository['createProject']>(),
    updateProjectTimestamp: vi.fn<StudioRepository['updateProjectTimestamp']>(),
    renameProject: vi.fn<StudioRepository['renameProject']>(),
    deleteProject: vi.fn<StudioRepository['deleteProject']>(),
    listFunctionEntries: vi.fn<StudioRepository['listFunctionEntries']>().mockReturnValue(entries),
    createFunctionEntry: vi.fn<StudioRepository['createFunctionEntry']>(),
    updateFunctionEntry: vi.fn<StudioRepository['updateFunctionEntry']>(),
    deleteFunctionEntry: vi.fn<StudioRepository['deleteFunctionEntry']>(),
    getSettings: vi.fn<StudioRepository['getSettings']>().mockReturnValue(settings),
    setDefaultProductivity: vi.fn<StudioRepository['setDefaultProductivity']>(),
    setProjectProductivity: vi.fn<StudioRepository['setProjectProductivity']>(),
    transaction: vi.fn(<T>(work: () => T): T => work()) as Mocked<StudioRepository>['transaction'],
    close: vi.fn<StudioRepository['close']>()
  }
}

const WRITE_METHODS = [
  'createProject',
  'updateProjectTimestamp',
  'renameProject',
  'setProjectProductivity',
  'setDefaultProductivity',
  'deleteProject',
  'createFunctionEntry',
  'updateFunctionEntry',
  'deleteFunctionEntry'
] as const

function expectNoWrites(repository: Mocked<StudioRepository>): void {
  for (const method of WRITE_METHODS) {
    expect(repository[method]).not.toHaveBeenCalled()
  }
}

/** トランザクションの外で呼ばれた書き込みの名前を記録する。 */
function trackWritesOutsideTransaction(repository: Mocked<StudioRepository>): string[] {
  const writesOutside: string[] = []
  let depth = 0

  repository.transaction.mockImplementation((work) => {
    depth += 1
    try {
      return work()
    } finally {
      depth -= 1
    }
  })

  for (const method of WRITE_METHODS) {
    repository[method].mockImplementation(() => {
      if (depth === 0) {
        writesOutside.push(method)
      }
    })
  }

  return writesOutside
}

// specification.md「入力の検証」「エラー・通知仕様」: 機能の追加・編集で共通の入力エラー
const INVALID_ENTRY_INPUTS = [
  { label: '機能名が空文字', input: { name: '' }, message: '機能名は必須です。' },
  { label: '機能名が空白のみ', input: { name: '   ' }, message: '機能名は必須です。' },
  { label: 'DET が 0', input: { det: 0 }, message: 'DETは1以上の整数で入力してください。' },
  { label: 'DET が負数', input: { det: -1 }, message: 'DETは1以上の整数で入力してください。' },
  {
    label: 'DET が整数でない',
    input: { det: 1.5 },
    message: 'DETは1以上の整数で入力してください。'
  },
  {
    label: 'FTR/RET が負数',
    input: { referenceCount: -1 },
    message: 'FTR/RETは0以上の整数で入力してください。'
  },
  {
    label: 'FTR/RET が整数でない',
    input: { referenceCount: 0.5 },
    message: 'FTR/RETは0以上の整数で入力してください。'
  }
] satisfies { label: string; input: Partial<CreateFunctionEntryInput>; message: string }[]

// specification.md「入力の検証」の生産性の行: プロジェクト生産性・デフォルト生産性で共通
const INVALID_PRODUCTIVITIES = [
  { label: '0', value: 0 },
  { label: '負数', value: -1 },
  { label: 'NaN', value: Number.NaN },
  { label: '無限大', value: Number.POSITIVE_INFINITY },
  { label: '丸めると 0 になる値（0.004）', value: 0.004 }
]

const PRODUCTIVITY_ROUNDING_CASES = [
  { input: 2.456, expected: 2.46 },
  { input: 1.234, expected: 1.23 },
  { input: 0.005, expected: 0.01 },
  { input: 0.006, expected: 0.01 },
  { input: 1.005, expected: 1.01 }
]

describe('見積り業務サービス', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(NOW))
    vi.spyOn(globalThis.crypto, 'randomUUID')
      .mockReturnValueOnce(FIRST_UUID)
      .mockReturnValueOnce(SECOND_UUID)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  describe('プロジェクト', () => {
    describe('一覧の取得', () => {
      it('プロジェクト個別の生産性で集計した一覧を返す', () => {
        const project = buildProject({ description: '説明', productivity: 1.5 })
        const repository = createRepositoryMock({
          projects: [project],
          entries: [buildEntry()],
          settings: createTestSettings({ defaultProductivity: 3 })
        })

        expect(createStudioService(repository).listProjects()).toEqual([
          { ...project, functionCount: 1, totalFunctionPoints: 4, estimatedEffortDays: 6 }
        ])
      })

      it('生産性が数値として読めない（NaN）プロジェクトはデフォルト生産性で集計する', () => {
        const project = buildProject({ productivity: Number.NaN })
        const repository = createRepositoryMock({
          projects: [project],
          entries: [buildEntry()],
          settings: createTestSettings({ defaultProductivity: 3 })
        })

        expect(createStudioService(repository).listProjects()).toEqual([
          {
            ...project,
            productivity: 3,
            functionCount: 1,
            totalFunctionPoints: 4,
            estimatedEffortDays: 12
          }
        ])
      })
    })

    describe('詳細の取得', () => {
      it('存在しないプロジェクトは null を返す', () => {
        const repository = createRepositoryMock({ project: null })

        expect(createStudioService(repository).getProjectDetail('missing')).toBeNull()
      })

      it('生産性が数値として読めない（NaN）ときはデフォルト生産性で集計した詳細を返す', () => {
        const project = buildProject({ productivity: Number.NaN })
        const entry = buildEntry({ name: '顧客照会', functionType: 'EQ', det: 8 })
        const repository = createRepositoryMock({
          project,
          entries: [entry],
          settings: createTestSettings({ defaultProductivity: 2.5 })
        })

        expect(createStudioService(repository).getProjectDetail('project-1')).toEqual({
          ...project,
          productivity: 2.5,
          functionCount: 1,
          totalFunctionPoints: 4,
          estimatedEffortDays: 10,
          entries: [entry]
        })
      })
    })

    describe('新規作成', () => {
      it('名前と説明の前後の空白を除去し、その時点のデフォルト生産性で作成する', () => {
        const repository = createRepositoryMock({
          settings: createTestSettings({ defaultProductivity: 1.25 })
        })
        const created = {
          id: FIRST_UUID,
          name: '新規案件',
          description: '説明',
          createdAt: NOW,
          updatedAt: NOW,
          productivity: 1.25
        }

        const detail = createStudioService(repository).createProject({
          name: '  新規案件  ',
          description: '  説明  '
        })

        expect(detail).toEqual({
          ...created,
          functionCount: 0,
          totalFunctionPoints: 0,
          estimatedEffortDays: 0,
          entries: []
        })
        expect(repository.createProject).toHaveBeenCalledWith(created)
      })

      it.each(['', '   '])('プロジェクト名が「%s」のときは何も保存せずエラーにする', (name) => {
        const repository = createRepositoryMock()

        expect(() =>
          createStudioService(repository).createProject({ name, description: '' })
        ).toThrow('プロジェクト名は必須です。')
        expectNoWrites(repository)
      })
    })

    describe('複製', () => {
      it('名前に「コピー」を付け、説明と生産性を引き継いだ新しいプロジェクトを作成する', () => {
        const repository = createRepositoryMock({
          project: buildProject({ description: '説明', productivity: 1.5 }),
          settings: createTestSettings({ defaultProductivity: 3 })
        })

        const result = createStudioService(repository).duplicateProject({ projectId: 'project-1' })

        expect(result).toMatchObject({
          id: FIRST_UUID,
          name: '案件A コピー',
          description: '説明',
          productivity: 1.5
        })
        expect(repository.createProject).toHaveBeenCalledWith({
          id: FIRST_UUID,
          name: '案件A コピー',
          description: '説明',
          createdAt: NOW,
          updatedAt: NOW,
          productivity: 1.5
        })
      })

      it('元の機能をすべて新しい ID で複製先へコピーする', () => {
        const sourceEntry = buildEntry()
        const repository = createRepositoryMock()
        repository.listFunctionEntries
          .mockReturnValueOnce([sourceEntry])
          .mockReturnValueOnce([{ ...sourceEntry, id: SECOND_UUID, projectId: FIRST_UUID }])

        const result = createStudioService(repository).duplicateProject({ projectId: 'project-1' })

        expect(repository.createFunctionEntry).toHaveBeenCalledWith({
          ...sourceEntry,
          id: SECOND_UUID,
          projectId: FIRST_UUID,
          createdAt: NOW,
          updatedAt: NOW
        })
        expect(result.entries).toHaveLength(1)
        expect(result.entries[0].name).toBe('顧客登録')
      })

      // specification.md「プロジェクトの複製と削除」: 複製元の生産性が未設定
      it('複製元の生産性が未設定ならデフォルト生産性を複製先の生産性にする', () => {
        const repository = createRepositoryMock({
          project: buildProject({ productivity: undefined as unknown as number }),
          settings: createTestSettings({ defaultProductivity: 2.5 })
        })

        createStudioService(repository).duplicateProject({ projectId: 'project-1' })

        expect(repository.createProject).toHaveBeenCalledWith(
          expect.objectContaining({ productivity: 2.5 })
        )
      })

      it('複製元のプロジェクトが存在しなければ何も保存せずエラーにする', () => {
        const repository = createRepositoryMock({ project: null })

        expect(() =>
          createStudioService(repository).duplicateProject({ projectId: 'missing' })
        ).toThrow('複製対象のプロジェクトが見つかりません。')
        expectNoWrites(repository)
      })
    })

    describe('名前変更', () => {
      it('名前の前後の空白を除去して変更し、更新日時を更新した詳細を返す', () => {
        const repository = createRepositoryMock({ project: buildProject({ name: '旧名称' }) })

        const result = createStudioService(repository).renameProject({
          projectId: 'project-1',
          name: '  新名称  '
        })

        expect(result).toMatchObject({ name: '新名称', updatedAt: NOW })
        expect(repository.renameProject).toHaveBeenCalledWith('project-1', '新名称', NOW)
      })

      it.each(['', '   '])('プロジェクト名が「%s」のときは何も保存せずエラーにする', (name) => {
        const repository = createRepositoryMock()

        expect(() =>
          createStudioService(repository).renameProject({ projectId: 'project-1', name })
        ).toThrow('プロジェクト名は必須です。')
        expectNoWrites(repository)
      })

      it('プロジェクトが存在しなければ何も保存せずエラーにする', () => {
        const repository = createRepositoryMock({ project: null })

        expect(() =>
          createStudioService(repository).renameProject({ projectId: 'missing', name: '新名称' })
        ).toThrow('対象プロジェクトが見つかりません。')
        expectNoWrites(repository)
      })
    })

    describe('削除', () => {
      it('存在するプロジェクトを削除する', () => {
        const repository = createRepositoryMock()

        expect(createStudioService(repository).deleteProject('project-1')).toBeUndefined()
        expect(repository.deleteProject).toHaveBeenCalledWith('project-1')
      })

      it('プロジェクトが存在しなければ何も削除せずエラーにする', () => {
        const repository = createRepositoryMock({ project: null })

        expect(() => createStudioService(repository).deleteProject('missing')).toThrow(
          '削除対象のプロジェクトが見つかりません。'
        )
        expectNoWrites(repository)
      })
    })
  })

  describe('機能', () => {
    describe('追加', () => {
      it('難易度と FP を判定して保存し、プロジェクトの更新日時を更新した集計済みの詳細を返す', () => {
        const storedEntry = buildEntry({
          id: FIRST_UUID,
          note: 'メモ',
          createdAt: NOW,
          updatedAt: NOW
        })
        const repository = createRepositoryMock({
          project: buildProject({ productivity: 2 }),
          entries: [storedEntry]
        })

        const detail = createStudioService(repository).createFunctionEntry(
          buildCreateEntryInput({ name: '  顧客登録  ', note: '  メモ  ' })
        )

        expect(detail).toEqual({
          ...buildProject({ productivity: 2, updatedAt: NOW }),
          functionCount: 1,
          totalFunctionPoints: 4,
          estimatedEffortDays: 8,
          entries: [storedEntry]
        })
        expect(repository.createFunctionEntry).toHaveBeenCalledWith(storedEntry)
        expect(repository.updateProjectTimestamp).toHaveBeenCalledWith('project-1', NOW)
      })

      it('設定に保持された難易度ルールと重みで難易度と FP を判定する', () => {
        const repository = createRepositoryMock({
          entries: [buildEntry({ difficulty: 'High', functionPoints: 60 })],
          settings: createCustomEiSettings()
        })

        const detail = createStudioService(repository).createFunctionEntry(
          buildCreateEntryInput({ det: 4, referenceCount: 1 })
        )

        expect(detail.entries[0]).toMatchObject({ difficulty: 'High', functionPoints: 60 })
        expect(repository.createFunctionEntry).toHaveBeenCalledWith(
          expect.objectContaining({ difficulty: 'High', functionPoints: 60 })
        )
      })

      it('DET=1・FTR/RET=0 の最小入力を受け付ける', () => {
        const repository = createRepositoryMock()

        createStudioService(repository).createFunctionEntry(
          buildCreateEntryInput({ det: 1, referenceCount: 0 })
        )

        expect(repository.createFunctionEntry).toHaveBeenCalledWith(
          expect.objectContaining({
            det: 1,
            referenceCount: 0,
            difficulty: 'Low',
            functionPoints: 3
          })
        )
      })

      it('プロジェクトが存在しなければ何も保存せずエラーにする', () => {
        const repository = createRepositoryMock({ project: null })

        expect(() =>
          createStudioService(repository).createFunctionEntry(
            buildCreateEntryInput({ projectId: 'missing' })
          )
        ).toThrow('対象プロジェクトが見つかりません。')
        expectNoWrites(repository)
      })

      it.each(INVALID_ENTRY_INPUTS)(
        '$label のときは何も保存せず「$message」のエラーにする',
        ({ input, message }) => {
          const repository = createRepositoryMock()

          expect(() =>
            createStudioService(repository).createFunctionEntry(buildCreateEntryInput(input))
          ).toThrow(message)
          expectNoWrites(repository)
        }
      )
    })

    describe('編集', () => {
      const currentEntry = buildEntry({
        name: '旧機能',
        det: 4,
        referenceCount: 1,
        difficulty: 'Low',
        functionPoints: 3
      })

      it('難易度と FP を再計算して保存し、プロジェクトの更新日時を更新した集計済みの詳細を返す', () => {
        const updatedEntry = buildEntry({
          name: '更新後',
          functionType: 'EO',
          det: 20,
          referenceCount: 4,
          difficulty: 'High',
          functionPoints: 7,
          note: '更新',
          updatedAt: NOW
        })
        const repository = createRepositoryMock()
        repository.listFunctionEntries
          .mockReturnValueOnce([currentEntry])
          .mockReturnValueOnce([updatedEntry])

        const detail = createStudioService(repository).updateFunctionEntry(
          buildUpdateEntryInput({
            name: '  更新後  ',
            functionType: 'EO',
            det: 20,
            referenceCount: 4,
            note: '  更新  '
          })
        )

        expect(detail).toEqual({
          ...buildProject({ updatedAt: NOW }),
          functionCount: 1,
          totalFunctionPoints: 7,
          estimatedEffortDays: 7,
          entries: [updatedEntry]
        })
        // 作成日時は変えない
        expect(repository.updateFunctionEntry).toHaveBeenCalledWith(updatedEntry)
        expect(repository.updateProjectTimestamp).toHaveBeenCalledWith('project-1', NOW)
      })

      it('設定に保持された難易度ルールと重みで難易度と FP を再計算する', () => {
        const repository = createRepositoryMock({ settings: createCustomEiSettings() })
        repository.listFunctionEntries
          .mockReturnValueOnce([currentEntry])
          .mockReturnValueOnce([{ ...currentEntry, difficulty: 'High', functionPoints: 60 }])

        const detail = createStudioService(repository).updateFunctionEntry(
          buildUpdateEntryInput({ det: 4, referenceCount: 1 })
        )

        expect(detail.entries[0]).toMatchObject({ difficulty: 'High', functionPoints: 60 })
        expect(repository.updateFunctionEntry).toHaveBeenCalledWith(
          expect.objectContaining({ difficulty: 'High', functionPoints: 60 })
        )
      })

      it('DET=1・FTR/RET=0 の最小入力を受け付ける', () => {
        const repository = createRepositoryMock({ entries: [currentEntry] })

        createStudioService(repository).updateFunctionEntry(
          buildUpdateEntryInput({ det: 1, referenceCount: 0 })
        )

        expect(repository.updateFunctionEntry).toHaveBeenCalledWith(
          expect.objectContaining({
            det: 1,
            referenceCount: 0,
            difficulty: 'Low',
            functionPoints: 3
          })
        )
      })

      it('プロジェクトが存在しなければ何も保存せずエラーにする', () => {
        const repository = createRepositoryMock({ project: null, entries: [currentEntry] })

        expect(() =>
          createStudioService(repository).updateFunctionEntry(
            buildUpdateEntryInput({ projectId: 'missing' })
          )
        ).toThrow('対象プロジェクトが見つかりません。')
        expectNoWrites(repository)
      })

      it.each([
        { label: 'プロジェクトに機能が 1 件も無い', entries: [] },
        { label: 'entryId が一致する機能が無い', entries: [buildEntry({ id: 'another-entry' })] }
      ])('$label ときは何も保存せずエラーにする', ({ entries }) => {
        const repository = createRepositoryMock({ entries })

        expect(() =>
          createStudioService(repository).updateFunctionEntry(buildUpdateEntryInput())
        ).toThrow('更新対象の機能が見つかりません。')
        expectNoWrites(repository)
      })

      it.each(INVALID_ENTRY_INPUTS)(
        '$label のときは何も保存せず「$message」のエラーにする',
        ({ input, message }) => {
          const repository = createRepositoryMock({ entries: [currentEntry] })

          expect(() =>
            createStudioService(repository).updateFunctionEntry(buildUpdateEntryInput(input))
          ).toThrow(message)
          expectNoWrites(repository)
        }
      )
    })

    describe('削除', () => {
      it('機能を削除し、プロジェクトの更新日時を更新して集計し直した詳細を返す', () => {
        const repository = createRepositoryMock({
          settings: createTestSettings({ defaultProductivity: 1.25 })
        })
        repository.listFunctionEntries.mockReturnValueOnce([buildEntry()]).mockReturnValueOnce([])

        const detail = createStudioService(repository).deleteFunctionEntry({
          projectId: 'project-1',
          entryId: 'entry-1'
        })

        expect(detail).toEqual({
          ...buildProject({ updatedAt: NOW }),
          functionCount: 0,
          totalFunctionPoints: 0,
          estimatedEffortDays: 0,
          entries: []
        })
        expect(repository.deleteFunctionEntry).toHaveBeenCalledWith('entry-1')
        expect(repository.updateProjectTimestamp).toHaveBeenCalledWith('project-1', NOW)
      })

      it('プロジェクトが存在しなければ何も削除せずエラーにする', () => {
        const repository = createRepositoryMock({ project: null, entries: [buildEntry()] })

        expect(() =>
          createStudioService(repository).deleteFunctionEntry({
            projectId: 'missing',
            entryId: 'entry-1'
          })
        ).toThrow('対象プロジェクトが見つかりません。')
        expectNoWrites(repository)
      })

      it.each([
        { label: 'プロジェクトに機能が 1 件も無い', entries: [] },
        { label: 'entryId が一致する機能が無い', entries: [buildEntry({ id: 'another-entry' })] }
      ])('$label ときは何も削除せずエラーにする', ({ entries }) => {
        const repository = createRepositoryMock({ entries })

        expect(() =>
          createStudioService(repository).deleteFunctionEntry({
            projectId: 'project-1',
            entryId: 'entry-1'
          })
        ).toThrow('削除対象の機能が見つかりません。')
        expectNoWrites(repository)
      })
    })
  })

  describe('生産性', () => {
    describe('プロジェクト生産性の保存', () => {
      it('丸めた値を保存し、その値で集計した詳細を返す', () => {
        const repository = createRepositoryMock()

        const detail = createStudioService(repository).updateProjectProductivity({
          projectId: 'project-1',
          productivity: 2.456
        })

        expect(detail).toMatchObject({ productivity: 2.46, updatedAt: NOW })
        expect(repository.setProjectProductivity).toHaveBeenCalledWith('project-1', 2.46, NOW)
      })

      it.each(PRODUCTIVITY_ROUNDING_CASES)(
        '小数第3位を四捨五入して保存する（$input → $expected）',
        ({ input, expected }) => {
          const repository = createRepositoryMock()

          createStudioService(repository).updateProjectProductivity({
            projectId: 'project-1',
            productivity: input
          })

          expect(repository.setProjectProductivity).toHaveBeenCalledWith('project-1', expected, NOW)
        }
      )

      it.each(INVALID_PRODUCTIVITIES)('$label は保存せず入力エラーにする', ({ value }) => {
        const repository = createRepositoryMock()

        expect(() =>
          createStudioService(repository).updateProjectProductivity({
            projectId: 'project-1',
            productivity: value
          })
        ).toThrow(PRODUCTIVITY_ERROR)
        expectNoWrites(repository)
      })

      it('プロジェクトが存在しなければ何も保存せずエラーにする', () => {
        const repository = createRepositoryMock({ project: null })

        expect(() =>
          createStudioService(repository).updateProjectProductivity({
            projectId: 'missing',
            productivity: 1.5
          })
        ).toThrow('対象プロジェクトが見つかりません。')
        expectNoWrites(repository)
      })
    })

    describe('デフォルト生産性の保存', () => {
      it('現在の設定を取得できる', () => {
        const settings = createTestSettings({ defaultProductivity: 1.23 })

        expect(createStudioService(createRepositoryMock({ settings })).getSettings()).toEqual(
          settings
        )
      })

      it('保存後の設定を返す', () => {
        const settings = createTestSettings({ defaultProductivity: 1.23 })
        const repository = createRepositoryMock({ settings })

        expect(
          createStudioService(repository).updateSettings({ defaultProductivity: 1.234 })
        ).toEqual(settings)
      })

      it.each(PRODUCTIVITY_ROUNDING_CASES)(
        '小数第3位を四捨五入して保存する（$input → $expected）',
        ({ input, expected }) => {
          const repository = createRepositoryMock()

          createStudioService(repository).updateSettings({ defaultProductivity: input })

          expect(repository.setDefaultProductivity).toHaveBeenCalledWith(expected)
        }
      )

      it.each(INVALID_PRODUCTIVITIES)('$label は保存せず入力エラーにする', ({ value }) => {
        const repository = createRepositoryMock()

        expect(() =>
          createStudioService(repository).updateSettings({ defaultProductivity: value })
        ).toThrow(PRODUCTIVITY_ERROR)
        expectNoWrites(repository)
      })

      it('デフォルト生産性の指定が無いときは何も保存せず現在の設定を返す', () => {
        const repository = createRepositoryMock({
          settings: createTestSettings({ defaultProductivity: 1.5 })
        })

        const settings = createStudioService(repository).updateSettings({})

        expect(settings.defaultProductivity).toBe(1.5)
        expectNoWrites(repository)
      })
    })
  })

  // architecture.md「トランザクションと整合性」: 1つの操作に伴う書き込みは1つのトランザクションにまとめる
  describe('トランザクション境界', () => {
    it.each<{
      operation: string
      run: (service: StudioService) => unknown
      writes: (typeof WRITE_METHODS)[number][]
    }>([
      {
        operation: '複製は、プロジェクトの作成と全機能の作成',
        run: (service) => service.duplicateProject({ projectId: 'project-1' }),
        writes: ['createProject', 'createFunctionEntry']
      },
      {
        operation: '機能の追加は、機能の作成とプロジェクト更新日時の更新',
        run: (service) => service.createFunctionEntry(buildCreateEntryInput()),
        writes: ['createFunctionEntry', 'updateProjectTimestamp']
      },
      {
        operation: '機能の編集は、機能の更新とプロジェクト更新日時の更新',
        run: (service) => service.updateFunctionEntry(buildUpdateEntryInput()),
        writes: ['updateFunctionEntry', 'updateProjectTimestamp']
      },
      {
        operation: '機能の削除は、機能の削除とプロジェクト更新日時の更新',
        run: (service) =>
          service.deleteFunctionEntry({ projectId: 'project-1', entryId: 'entry-1' }),
        writes: ['deleteFunctionEntry', 'updateProjectTimestamp']
      }
    ])('$operation を1つのトランザクションの中で行う', ({ run, writes }) => {
      const repository = createRepositoryMock({ entries: [buildEntry()] })
      const writesOutside = trackWritesOutsideTransaction(repository)

      run(createStudioService(repository))

      for (const method of writes) {
        expect(repository[method]).toHaveBeenCalledTimes(1)
      }
      expect(repository.transaction).toHaveBeenCalledTimes(1)
      expect(writesOutside).toEqual([])
    })
  })
})

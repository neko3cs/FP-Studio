import { BrowserWindow, dialog } from 'electron'
import type { Workbook } from 'exceljs'
import { buildProjectWorkbook, buildDefaultExportFileName } from '../export/project-excel'

import { describe, expect, it, vi, beforeEach } from 'vitest'

import type { ProjectDetail, ProjectSummary, StudioSettings } from '@shared/fp'
import { DEFAULT_STUDIO_SETTINGS } from '@shared/fp'

import { createStudioIpcHandlers } from './handlers'
import type { StudioService } from '../services/studio-service'

vi.mock('electron', () => ({
  BrowserWindow: {
    getFocusedWindow: vi.fn()
  },
  dialog: {
    showSaveDialog: vi.fn()
  }
}))

vi.mock('../export/project-excel', () => ({
  buildProjectWorkbook: vi.fn(),
  buildDefaultExportFileName: vi.fn()
}))

const projectSummary: ProjectSummary = {
  id: 'p1',
  name: 'A',
  description: '',
  productivity: 1,
  functionCount: 0,
  totalFunctionPoints: 0,
  estimatedEffortDays: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z'
}

const projectDetail: ProjectDetail = {
  ...projectSummary,
  entries: []
}

const settings: StudioSettings = DEFAULT_STUDIO_SETTINGS

function createMockService(overrides: Partial<StudioService> = {}): StudioService {
  return {
    listProjects: vi.fn<StudioService['listProjects']>(() => [projectSummary]),
    getProjectDetail: vi.fn<StudioService['getProjectDetail']>(() => projectDetail),
    createProject: vi.fn<StudioService['createProject']>((input) => ({
      ...projectDetail,
      name: input.name,
      description: input.description
    })),
    deleteProject: vi.fn<StudioService['deleteProject']>(),
    createFunctionEntry: vi.fn<StudioService['createFunctionEntry']>(() => projectDetail),
    updateFunctionEntry: vi.fn<StudioService['updateFunctionEntry']>(() => projectDetail),
    deleteFunctionEntry: vi.fn<StudioService['deleteFunctionEntry']>(() => projectDetail),
    getSettings: vi.fn<StudioService['getSettings']>(() => settings),
    updateSettings: vi.fn<StudioService['updateSettings']>((input) => ({
      ...DEFAULT_STUDIO_SETTINGS,
      defaultProductivity: input.defaultProductivity ?? DEFAULT_STUDIO_SETTINGS.defaultProductivity
    })),
    duplicateProject: vi.fn<StudioService['duplicateProject']>(() => projectDetail),
    renameProject: vi.fn<StudioService['renameProject']>(() => projectDetail),
    updateProjectProductivity: vi.fn<StudioService['updateProjectProductivity']>(
      () => projectDetail
    ),
    ...overrides
  }
}

describe('業務用 IPC ハンドラー', () => {
  describe('サービス層への委譲', () => {
    it('全サービスメソッドの呼び出しを IPC ハンドラーから委譲する', async () => {
      const service = createMockService({
        getProjectDetail: vi.fn<StudioService['getProjectDetail']>(() => null)
      })
      const handlers = createStudioIpcHandlers(service)

      await expect(handlers.getProject({ projectId: 'p1' })).resolves.toBeNull()
      await expect(handlers.listProjects()).resolves.toHaveLength(1)
      await expect(
        handlers.createFunctionEntry({
          projectId: 'p1',
          name: '新規機能',
          functionType: 'EI',
          det: 4,
          referenceCount: 1,
          note: '備考'
        })
      ).resolves.toEqual(projectDetail)
      await handlers.createProject({ name: '新規案件', description: '説明' })
      await expect(handlers.duplicateProject({ projectId: 'p1' })).resolves.toEqual(projectDetail)
      await expect(handlers.renameProject({ projectId: 'p1', name: '改名案件' })).resolves.toEqual(
        projectDetail
      )
      await handlers.deleteProject({ projectId: 'p1' })
      await handlers.updateFunctionEntry({
        projectId: 'p1',
        entryId: 'f1',
        name: '機能',
        functionType: 'EI',
        det: 4,
        referenceCount: 1,
        note: ''
      })
      await expect(
        handlers.deleteFunctionEntry({
          projectId: 'p1',
          entryId: 'f1'
        })
      ).resolves.toEqual(projectDetail)
      await expect(handlers.getSettings()).resolves.toEqual(settings)
      await handlers.updateSettings({ defaultProductivity: 1.25 })
      await handlers.updateProjectProductivity({ projectId: 'p1', productivity: 1.5 })

      expect(service.listProjects).toHaveBeenCalledTimes(1)
      expect(service.getProjectDetail).toHaveBeenCalledWith('p1')
      expect(service.createProject).toHaveBeenCalledWith({ name: '新規案件', description: '説明' })
      expect(service.duplicateProject).toHaveBeenCalledWith({ projectId: 'p1' })
      expect(service.renameProject).toHaveBeenCalledWith({ projectId: 'p1', name: '改名案件' })
      expect(service.createFunctionEntry).toHaveBeenCalledWith({
        projectId: 'p1',
        name: '新規機能',
        functionType: 'EI',
        det: 4,
        referenceCount: 1,
        note: '備考'
      })
      expect(service.deleteProject).toHaveBeenCalledWith('p1')
      expect(service.updateFunctionEntry).toHaveBeenCalledWith({
        projectId: 'p1',
        entryId: 'f1',
        name: '機能',
        functionType: 'EI',
        det: 4,
        referenceCount: 1,
        note: ''
      })
      expect(service.deleteFunctionEntry).toHaveBeenCalledWith({
        projectId: 'p1',
        entryId: 'f1'
      })
      expect(service.getSettings).toHaveBeenCalledTimes(1)
      expect(service.updateSettings).toHaveBeenCalledWith({ defaultProductivity: 1.25 })
      expect(service.updateProjectProductivity).toHaveBeenCalledWith({
        projectId: 'p1',
        productivity: 1.5
      })
    })
  })

  describe('Excel エクスポート', () => {
    beforeEach(() => {
      vi.clearAllMocks()
    })

    it('対象プロジェクトが存在しないときはエラーになる', async () => {
      const service = createMockService({
        getProjectDetail: vi.fn(() => null)
      })
      const handlers = createStudioIpcHandlers(service)

      await expect(handlers.exportProjectToExcel({ projectId: projectSummary.id })).rejects.toThrow(
        '対象のプロジェクトが見つかりません。'
      )
    })

    it('保存ダイアログをキャンセルするとファイルを書き込まない', async () => {
      const workbook = { xlsx: { writeFile: vi.fn() } } as unknown as Workbook
      vi.mocked(buildProjectWorkbook).mockReturnValue(workbook)
      vi.mocked(buildDefaultExportFileName).mockReturnValue('出力ファイル.xlsx')
      vi.mocked(BrowserWindow.getFocusedWindow).mockReturnValue(null)
      vi.mocked(dialog.showSaveDialog).mockResolvedValue({ canceled: true, filePath: '' })

      const handlers = createStudioIpcHandlers(createMockService())

      await handlers.exportProjectToExcel({ projectId: projectSummary.id })

      expect(dialog.showSaveDialog).toHaveBeenCalledWith({
        defaultPath: '出力ファイル.xlsx',
        filters: [{ name: 'Excel Workbook', extensions: ['xlsx'] }],
        title: 'Excelへエクスポート'
      })
      expect(workbook.xlsx.writeFile).not.toHaveBeenCalled()
    })

    it('保存先パスが空のときはキャンセルでなくても書き込まない', async () => {
      const workbook = { xlsx: { writeFile: vi.fn() } } as unknown as Workbook
      vi.mocked(buildProjectWorkbook).mockReturnValue(workbook)
      vi.mocked(buildDefaultExportFileName).mockReturnValue('出力ファイル.xlsx')
      vi.mocked(BrowserWindow.getFocusedWindow).mockReturnValue(null)
      vi.mocked(dialog.showSaveDialog).mockResolvedValue({ canceled: false, filePath: '' })

      const handlers = createStudioIpcHandlers(createMockService())

      await handlers.exportProjectToExcel({ projectId: projectSummary.id })

      expect(workbook.xlsx.writeFile).not.toHaveBeenCalled()
    })

    it('保存ダイアログを確定すると指定パスにワークブックを書き込む', async () => {
      const workbook = { xlsx: { writeFile: vi.fn() } } as unknown as Workbook
      const dummyWindow = { id: 'window' } as unknown as BrowserWindow
      vi.mocked(buildProjectWorkbook).mockReturnValue(workbook)
      vi.mocked(buildDefaultExportFileName).mockReturnValue('出力ファイル.xlsx')
      vi.mocked(BrowserWindow.getFocusedWindow).mockReturnValue(dummyWindow)
      vi.mocked(dialog.showSaveDialog).mockResolvedValue({
        canceled: false,
        filePath: '/tmp/export.xlsx'
      })

      const handlers = createStudioIpcHandlers(createMockService())

      await handlers.exportProjectToExcel({ projectId: projectSummary.id })

      // 同梱する難易度ルールと重みに設定の値を使うため、設定も渡す
      expect(buildProjectWorkbook).toHaveBeenCalledWith(projectDetail, settings)
      expect(dialog.showSaveDialog).toHaveBeenCalledWith(dummyWindow, {
        defaultPath: '出力ファイル.xlsx',
        filters: [{ name: 'Excel Workbook', extensions: ['xlsx'] }],
        title: 'Excelへエクスポート'
      })
      expect(workbook.xlsx.writeFile).toHaveBeenCalledWith('/tmp/export.xlsx')
    })
  })
})

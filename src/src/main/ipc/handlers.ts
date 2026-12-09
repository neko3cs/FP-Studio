import type {
  CreateFunctionEntryInput,
  CreateProjectInput,
  DeleteFunctionEntryInput,
  DeleteProjectInput,
  DuplicateProjectInput,
  GetProjectInput,
  ProjectDetail,
  ProjectSummary,
  RenameProjectInput,
  StudioSettings,
  UpdateFunctionEntryInput,
  UpdateProjectProductivityInput,
  UpdateSettingsInput
} from '@shared/fp'
import { BrowserWindow, dialog } from 'electron'

import { buildDefaultExportFileName, buildProjectWorkbook } from '../export/project-excel'

import type { StudioDatabase } from '../database/studio-database'
import type { StudioService } from '../services/studio-service'

export interface StudioIpcHandlers {
  listProjects: () => Promise<ProjectSummary[]>
  getProject: (input: GetProjectInput) => Promise<ProjectDetail | null>
  createProject: (input: CreateProjectInput) => Promise<ProjectDetail>
  duplicateProject: (input: DuplicateProjectInput) => Promise<ProjectDetail>
  renameProject: (input: RenameProjectInput) => Promise<ProjectDetail>
  deleteProject: (input: DeleteProjectInput) => Promise<void>
  createFunctionEntry: (input: CreateFunctionEntryInput) => Promise<ProjectDetail>
  updateFunctionEntry: (input: UpdateFunctionEntryInput) => Promise<ProjectDetail>
  deleteFunctionEntry: (input: DeleteFunctionEntryInput) => Promise<ProjectDetail>
  getSettings: () => Promise<StudioSettings>
  updateSettings: (input: UpdateSettingsInput) => Promise<StudioSettings>
  updateProjectProductivity: (input: UpdateProjectProductivityInput) => Promise<ProjectDetail>
  exportProjectToExcel: (input: { projectId: string }) => Promise<void>
}

function execute<T>(operation: () => T): T {
  return operation()
}

export function createStudioIpcHandlers(
  service: StudioService,
  { read, write }: Pick<StudioDatabase, 'read' | 'write'> = { read: execute, write: execute }
): StudioIpcHandlers {
  return {
    listProjects: async () => read(() => service.listProjects()),
    getProject: async (input) => read(() => service.getProjectDetail(input.projectId)),
    createProject: async (input) => write(() => service.createProject(input)),
    duplicateProject: async (input) => write(() => service.duplicateProject(input)),
    renameProject: async (input) => write(() => service.renameProject(input)),
    deleteProject: async (input) => write(() => service.deleteProject(input.projectId)),
    createFunctionEntry: async (input) => write(() => service.createFunctionEntry(input)),
    updateFunctionEntry: async (input) => write(() => service.updateFunctionEntry(input)),
    deleteFunctionEntry: async (input) => write(() => service.deleteFunctionEntry(input)),
    getSettings: async () => read(() => service.getSettings()),
    updateSettings: async (input) => write(() => service.updateSettings(input)),
    updateProjectProductivity: async (input) =>
      write(() => service.updateProjectProductivity(input)),
    exportProjectToExcel: async (input) => {
      const { workbook, defaultFilename } = read(() => {
        const project = service.getProjectDetail(input.projectId)
        if (!project) throw new Error('対象のプロジェクトが見つかりません。')

        return {
          workbook: buildProjectWorkbook(project, service.getSettings()),
          defaultFilename: buildDefaultExportFileName(project.name)
        }
      })
      const parentWindow = BrowserWindow.getFocusedWindow()
      const saveDialogOptions = {
        defaultPath: defaultFilename,
        filters: [
          {
            name: 'Excel Workbook',
            extensions: ['xlsx']
          }
        ],
        title: 'Excelへエクスポート'
      }
      const { canceled, filePath } = parentWindow
        ? await dialog.showSaveDialog(parentWindow, saveDialogOptions)
        : await dialog.showSaveDialog(saveDialogOptions)

      if (canceled || !filePath) {
        return
      }

      await workbook.xlsx.writeFile(filePath)
    }
  }
}

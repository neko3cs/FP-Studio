import { listen, type UnlistenFn } from '@tauri-apps/api/event'

import type {
  CreateFunctionEntryInput,
  CreateProjectInput,
  DeleteFunctionEntryInput,
  DeleteProjectInput,
  DuplicateProjectInput,
  ExportProjectInput,
  GetProjectInput,
  ProjectDetail,
  ProjectSummary,
  RenameProjectInput,
  StudioSettings,
  UpdateFunctionEntryInput,
  UpdateProjectProductivityInput,
  UpdateSettingsInput
} from '../domain/fp'
import { invokeCommand } from './invoke'

export function listProjects(): Promise<ProjectSummary[]> {
  return invokeCommand('list_projects')
}

export function getProject(input: GetProjectInput): Promise<ProjectDetail | null> {
  return invokeCommand('get_project', { input })
}

export function createProject(input: CreateProjectInput): Promise<ProjectDetail> {
  return invokeCommand('create_project', { input })
}

export function duplicateProject(input: DuplicateProjectInput): Promise<ProjectDetail> {
  return invokeCommand('duplicate_project', { input })
}

export function renameProject(input: RenameProjectInput): Promise<ProjectDetail> {
  return invokeCommand('rename_project', { input })
}

export function deleteProject(input: DeleteProjectInput): Promise<void> {
  return invokeCommand('delete_project', { input })
}

export function createFunctionEntry(input: CreateFunctionEntryInput): Promise<ProjectDetail> {
  return invokeCommand('create_function_entry', { input })
}

export function updateFunctionEntry(input: UpdateFunctionEntryInput): Promise<ProjectDetail> {
  return invokeCommand('update_function_entry', { input })
}

export function deleteFunctionEntry(input: DeleteFunctionEntryInput): Promise<ProjectDetail> {
  return invokeCommand('delete_function_entry', { input })
}

export function updateProjectProductivity(
  input: UpdateProjectProductivityInput
): Promise<ProjectDetail> {
  return invokeCommand('update_project_productivity', { input })
}

export function getSettings(): Promise<StudioSettings> {
  return invokeCommand('get_settings')
}

export function updateSettings(input: UpdateSettingsInput): Promise<StudioSettings> {
  return invokeCommand('update_settings', { input })
}

export function exportProjectToExcel(input: ExportProjectInput): Promise<void> {
  return invokeCommand('export_project_to_excel', { input })
}

/** GUI の外（CLI など）で保存データが変わったときに通知する。 */
export function onDataChanged(listener: () => void): Promise<UnlistenFn> {
  return listen('studio:data-changed', () => listener())
}

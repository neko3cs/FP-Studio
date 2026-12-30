import { Injectable } from '@angular/core'
import { listen } from '@tauri-apps/api/event'
import type { Observable } from 'rxjs'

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
import { fromTauriListener } from './from-tauri-listener'
import { invokeCommand } from './invoke'

@Injectable({ providedIn: 'root' })
export class StudioCommandsService {
  listProjects(): Promise<ProjectSummary[]> {
    return invokeCommand('list_projects')
  }

  getProject(input: GetProjectInput): Promise<ProjectDetail | null> {
    return invokeCommand('get_project', { input })
  }

  createProject(input: CreateProjectInput): Promise<ProjectDetail> {
    return invokeCommand('create_project', { input })
  }

  duplicateProject(input: DuplicateProjectInput): Promise<ProjectDetail> {
    return invokeCommand('duplicate_project', { input })
  }

  renameProject(input: RenameProjectInput): Promise<ProjectDetail> {
    return invokeCommand('rename_project', { input })
  }

  deleteProject(input: DeleteProjectInput): Promise<void> {
    return invokeCommand('delete_project', { input })
  }

  createFunctionEntry(input: CreateFunctionEntryInput): Promise<ProjectDetail> {
    return invokeCommand('create_function_entry', { input })
  }

  updateFunctionEntry(input: UpdateFunctionEntryInput): Promise<ProjectDetail> {
    return invokeCommand('update_function_entry', { input })
  }

  deleteFunctionEntry(input: DeleteFunctionEntryInput): Promise<ProjectDetail> {
    return invokeCommand('delete_function_entry', { input })
  }

  updateProjectProductivity(input: UpdateProjectProductivityInput): Promise<ProjectDetail> {
    return invokeCommand('update_project_productivity', { input })
  }

  getSettings(): Promise<StudioSettings> {
    return invokeCommand('get_settings')
  }

  updateSettings(input: UpdateSettingsInput): Promise<StudioSettings> {
    return invokeCommand('update_settings', { input })
  }

  exportProjectToExcel(input: ExportProjectInput): Promise<void> {
    return invokeCommand('export_project_to_excel', { input })
  }

  /** GUI の外（CLI など）で保存データが変わるたびに流れる。 */
  dataChanged(): Observable<void> {
    return fromTauriListener((subscriber) => listen('studio:data-changed', () => subscriber.next()))
  }
}

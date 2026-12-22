import { listen, type UnlistenFn } from '@tauri-apps/api/event'

import { invokeCommand } from './invoke'

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'ready'
  | 'manual'
  | 'error'

export interface UpdateProgress {
  percent: number
  transferred: number
  total: number
}

export interface UpdateState {
  status: UpdateStatus
  message?: string
  version?: string
  progress?: UpdateProgress
}

export function getUpdateState(): Promise<UpdateState> {
  return invokeCommand('get_update_state')
}

export function checkForUpdates(): Promise<void> {
  return invokeCommand('check_for_updates')
}

export function installUpdate(): Promise<void> {
  return invokeCommand('install_update')
}

export function openReleasePage(): Promise<void> {
  return invokeCommand('open_release_page')
}

export function onUpdateStateChanged(listener: (state: UpdateState) => void): Promise<UnlistenFn> {
  return listen<UpdateState>('studio:update-state-changed', (event) => listener(event.payload))
}

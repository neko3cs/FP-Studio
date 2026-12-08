import { describe, expect, it } from 'vitest'

import { STUDIO_CHANNELS, UPDATE_CHANNELS, UPDATE_EVENTS } from './ipc'

describe('IPC チャンネル定義', () => {
  it('IPC チャンネル名を固定値として公開する', () => {
    expect(STUDIO_CHANNELS).toEqual({
      listProjects: 'studio:list-projects',
      getProject: 'studio:get-project',
      createProject: 'studio:create-project',
      deleteProject: 'studio:delete-project',
      createFunctionEntry: 'studio:create-function-entry',
      updateFunctionEntry: 'studio:update-function-entry',
      deleteFunctionEntry: 'studio:delete-function-entry',
      getSettings: 'studio:get-settings',
      updateSettings: 'studio:update-settings',
      updateProjectProductivity: 'studio:update-project-productivity',
      exportProjectToExcel: 'studio:export-project-to-excel',
      duplicateProject: 'studio:duplicate-project',
      renameProject: 'studio:rename-project'
    })
  })

  it('各チャンネル名が重複しない', () => {
    const values = Object.values(STUDIO_CHANNELS)

    expect(new Set(values).size).toBe(values.length)
    expect(values.every((value) => value.startsWith('studio:'))).toBe(true)
  })

  it('アップデート用チャンネル名とイベント名を固定値として公開する', () => {
    expect(UPDATE_CHANNELS).toEqual({
      getUpdateState: 'studio:get-update-state',
      checkForUpdates: 'studio:check-for-updates',
      installUpdate: 'studio:install-update',
      openReleasePage: 'studio:open-release-page'
    })
    expect(UPDATE_EVENTS).toEqual({
      stateChanged: 'studio:update-state-changed'
    })
  })
})

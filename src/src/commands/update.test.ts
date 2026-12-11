import { emit } from '@tauri-apps/api/event'
import { clearMocks, mockIPC } from '@tauri-apps/api/mocks'
import { afterEach, describe, expect, it, vi } from 'vitest'

import * as update from './update'

afterEach(() => {
  clearMocks()
})

describe('自動更新のコマンド', () => {
  it.each([
    ['getUpdateState', update.getUpdateState, 'get_update_state'],
    ['checkForUpdates', update.checkForUpdates, 'check_for_updates'],
    ['installUpdate', update.installUpdate, 'install_update'],
    ['openReleasePage', update.openReleasePage, 'open_release_page']
  ])('%s は引数なしで対応する Rust コマンドを呼び、戻り値を返す', async (_, call, command) => {
    const handler = vi.fn(() => ({ status: 'idle' }))
    mockIPC(handler)

    await expect(call()).resolves.toEqual({ status: 'idle' })
    expect(handler).toHaveBeenCalledExactlyOnceWith(command, {})
  })

  it('状態の変化を、解除するまで通知する', async () => {
    mockIPC(() => undefined, { shouldMockEvents: true })
    const listener = vi.fn()

    const unlisten = await update.onUpdateStateChanged(listener)
    await emit('studio:update-state-changed', { status: 'ready', version: '1.0.0' })
    expect(listener).toHaveBeenCalledExactlyOnceWith({ status: 'ready', version: '1.0.0' })

    unlisten()
    await vi.waitFor(async () => {
      listener.mockClear()
      await emit('studio:update-state-changed', { status: 'idle' })
      expect(listener).not.toHaveBeenCalled()
    })
  })
})

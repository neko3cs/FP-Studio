import { emit } from '@tauri-apps/api/event'
import { clearMocks, mockIPC } from '@tauri-apps/api/mocks'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { UpdateCommandsService } from './update.service'

const update = new UpdateCommandsService()

afterEach(() => {
  clearMocks()
})

describe('自動更新のコマンド', () => {
  it.each([
    ['getUpdateState', () => update.getUpdateState(), 'get_update_state'],
    ['checkForUpdates', () => update.checkForUpdates(), 'check_for_updates'],
    ['installUpdate', () => update.installUpdate(), 'install_update'],
    ['openReleasePage', () => update.openReleasePage(), 'open_release_page']
  ])('%s は引数なしで対応する Rust コマンドを呼び、戻り値を返す', async (_, call, command) => {
    const handler = vi.fn(() => ({ status: 'idle' }))
    mockIPC(handler)

    await expect(call()).resolves.toEqual({ status: 'idle' })
    expect(handler).toHaveBeenCalledExactlyOnceWith(command, {})
  })

  it('現在の状態を流した後、解除するまで変化を通知する', async () => {
    mockIPC(() => ({ status: 'checking' }), { shouldMockEvents: true })
    const listener = vi.fn()

    const subscription = update.state().subscribe(listener)
    await vi.waitFor(() => expect(listener).toHaveBeenCalledExactlyOnceWith({ status: 'checking' }))

    listener.mockClear()
    await emit('studio:update-state-changed', { status: 'ready', version: '1.0.0' })
    expect(listener).toHaveBeenCalledExactlyOnceWith({ status: 'ready', version: '1.0.0' })

    subscription.unsubscribe()
    await vi.waitFor(async () => {
      listener.mockClear()
      await emit('studio:update-state-changed', { status: 'idle' })
      expect(listener).not.toHaveBeenCalled()
    })
  })
})

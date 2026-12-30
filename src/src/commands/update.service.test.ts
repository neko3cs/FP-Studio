import { clearMocks, mockIPC } from '@tauri-apps/api/mocks'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { UpdateCommandsService } from './update.service'

afterEach(async () => {
  await new Promise((resolve) => setTimeout(resolve))
  clearMocks()
})

describe('更新状態の購読', () => {
  it('現在の状態を取得できなかったら、購読者にエラーを伝える', async () => {
    mockIPC(
      () => {
        throw new Error('状態を取得できません')
      },
      { shouldMockEvents: true }
    )
    const error = vi.fn()

    const subscription = new UpdateCommandsService().state().subscribe({ error })

    await vi.waitFor(() =>
      expect(error).toHaveBeenCalledExactlyOnceWith(new Error('状態を取得できません'))
    )
    subscription.unsubscribe()
  })
})

import { describe, expect, it, vi } from 'vitest'

import { fromTauriListener } from './from-tauri-listener'

describe('Tauri のイベント購読', () => {
  it('登録した通知を流し、解除すると unlisten する', async () => {
    const unlisten = vi.fn()
    const next = vi.fn()

    const subscription = fromTauriListener<string>(async (subscriber) => {
      subscriber.next('通知')
      return unlisten
    }).subscribe(next)

    expect(next).toHaveBeenCalledExactlyOnceWith('通知')
    expect(unlisten).not.toHaveBeenCalled()

    subscription.unsubscribe()
    await vi.waitFor(() => expect(unlisten).toHaveBeenCalledExactlyOnceWith())
  })

  it('登録に失敗したら、購読者にエラーを伝える', async () => {
    const failure = new Error('登録できません')
    const error = vi.fn()

    fromTauriListener(() => Promise.reject(failure)).subscribe({ error })

    await vi.waitFor(() => expect(error).toHaveBeenCalledExactlyOnceWith(failure))
  })
})

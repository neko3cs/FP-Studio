import { describe, expect, it } from 'vitest'
import { Errors } from './errors'
import { normalizeError, reloadRenderer } from './rendererErrorUtils'

describe('Errors', () => {
  it('例外と未処理の拒否理由を再読込画面に伝える', () => {
    const errors = new Errors()
    expect(errors.message()).toBeNull()

    const error = new Error('描画失敗')
    expect(normalizeError(error)).toBe(error)

    errors.handleError(error)
    expect(errors.message()).toBe('描画失敗')

    errors.handleError('保存失敗')
    expect(errors.message()).toBe('保存失敗')

    for (const reason of ['', null, 42]) {
      errors.handleError(reason)
      expect(errors.message()).toBe('予期しないエラーが発生しました。')
    }

    expect(errors.reload).toBe(reloadRenderer)
  })
})

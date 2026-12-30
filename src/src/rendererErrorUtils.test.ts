import { afterEach, describe, expect, it, vi } from 'vitest'

import { normalizeError, reloadRenderer } from './rendererErrorUtils'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('エラーの正規化', () => {
  it('Error インスタンスはそのまま返す', () => {
    const error = new Error('boom')

    expect(normalizeError(error)).toBe(error)
  })

  it('文字列は同じメッセージの Error にする', () => {
    expect(normalizeError('ネットワークエラー')).toStrictEqual(new Error('ネットワークエラー'))
  })

  it.each(['', null, undefined, { code: 'E_UNKNOWN' }])(
    'メッセージを取り出せない値（%o）は汎用メッセージにする',
    (value) => {
      expect(normalizeError(value)).toStrictEqual(new Error('予期しないエラーが発生しました。'))
    }
  )
})

describe('画面の再読み込み', () => {
  it('window.location.reload を実行する', () => {
    const reload = vi.fn()
    vi.stubGlobal('location', { reload })

    reloadRenderer()

    expect(reload).toHaveBeenCalledExactlyOnceWith()
  })
})

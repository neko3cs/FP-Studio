import { afterEach, describe, expect, it, vi } from 'vitest'

import { normalizeError, reloadRenderer, showStartupFailure } from './rendererErrorUtils'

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

describe('起動に失敗したときの案内', () => {
  afterEach(() => {
    document.body.replaceChildren()
  })

  it('画面が空のままなら、起動できなかったことを表示する', () => {
    document.body.innerHTML = '<app-root></app-root>'

    showStartupFailure()

    const root = document.querySelector('app-root')
    expect(root?.querySelector('[role="alert"]')?.textContent).toContain(
      'FP Studio を起動できませんでした。'
    )
  })

  it('表示が残っていれば書き換えない', () => {
    document.body.innerHTML = '<app-root>FP Studio を起動しています…</app-root>'

    showStartupFailure()

    expect(document.body.innerHTML).toBe('<app-root>FP Studio を起動しています…</app-root>')
  })
})

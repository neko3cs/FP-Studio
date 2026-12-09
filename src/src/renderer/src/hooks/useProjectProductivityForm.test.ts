import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { useProjectProductivityForm } from './useProjectProductivityForm'

describe('生産性入力フォームの状態管理', () => {
  describe('初期状態と入力更新', () => {
    it('初期値を小数第 2 位の文字列で保持する', () => {
      const { result } = renderHook(() => useProjectProductivityForm(1.25))

      expect(result.current.productivity).toBe('1.25')
      expect(result.current.canSubmit).toBe(false)
    })

    it('現在値と異なる正の数値へ更新すると保存できる状態になる', () => {
      const { result } = renderHook(() => useProjectProductivityForm(1))

      act(() => {
        result.current.updateValue('1.5')
      })

      expect(result.current.productivity).toBe('1.5')
      expect(result.current.canSubmit).toBe(true)
    })
  })

  describe('送信可否の判定', () => {
    it('現在値と同じ生産性を入力したときは保存できない', () => {
      const { result } = renderHook(() => useProjectProductivityForm(1.25))

      act(() => {
        result.current.updateValue('1.5')
      })
      expect(result.current.canSubmit).toBe(true)

      act(() => {
        result.current.updateValue('1.25')
      })
      expect(result.current.canSubmit).toBe(false)
    })

    it.each(['0', '-1', 'abc', ''])('不正な値（%s）では保存できない', (invalidValue) => {
      const { result } = renderHook(() => useProjectProductivityForm(1))

      act(() => {
        result.current.updateValue(invalidValue)
      })

      expect(result.current.canSubmit).toBe(false)
    })
  })

  describe('外部変更の反映', () => {
    it('未編集なら外部の保存値を表示する', () => {
      const { result } = renderHook(() => useProjectProductivityForm(1))

      act(() => result.current.sync(2.5))

      expect(result.current.productivity).toBe('2.50')
      expect(result.current.canSubmit).toBe(false)
    })

    it('未保存の入力を保持し、保存可否は外部の保存値を基準に判定する', () => {
      const { result } = renderHook(() => useProjectProductivityForm(1))
      act(() => result.current.updateValue('1.50'))

      act(() => result.current.sync(2.5))
      expect(result.current.productivity).toBe('1.50')
      expect(result.current.canSubmit).toBe(true)

      act(() => result.current.sync(1.5))
      expect(result.current.productivity).toBe('1.50')
      expect(result.current.canSubmit).toBe(false)
    })
  })

  describe('リセット', () => {
    it('リセットすると新しい現在値を基準に揃えて保存不可へ戻す', () => {
      const { result } = renderHook(() => useProjectProductivityForm(1))

      act(() => {
        result.current.updateValue('1.5')
        result.current.reset(1.5)
      })

      expect(result.current.productivity).toBe('1.50')
      expect(result.current.canSubmit).toBe(false)
    })
  })
})

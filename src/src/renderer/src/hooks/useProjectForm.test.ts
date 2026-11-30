import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { useProjectForm } from './useProjectForm'

describe('プロジェクト入力フォームの状態管理', () => {
  describe('入力更新と送信可否', () => {
    it('プロジェクト名と説明を更新すると送信できる状態になる', () => {
      const { result } = renderHook(() => useProjectForm())

      expect(result.current.canSubmit).toBe(false)
      expect(result.current.values).toEqual({ name: '', description: '' })

      act(() => {
        result.current.updateField('name', '顧客管理システム')
        result.current.updateField('description', '初期案件')
      })

      expect(result.current.values).toEqual({
        name: '顧客管理システム',
        description: '初期案件'
      })
      expect(result.current.canSubmit).toBe(true)
    })

    it('空白だけのプロジェクト名では送信できない', () => {
      const { result } = renderHook(() => useProjectForm())

      act(() => {
        result.current.updateField('name', '   ')
      })

      expect(result.current.canSubmit).toBe(false)
    })
  })

  describe('リセット', () => {
    it('リセットで入力値と送信可否が初期状態へ戻る', () => {
      const { result } = renderHook(() => useProjectForm())

      act(() => {
        result.current.updateField('name', '案件A')
        result.current.updateField('description', '説明')
        result.current.reset()
      })

      expect(result.current.values).toEqual({ name: '', description: '' })
      expect(result.current.canSubmit).toBe(false)
    })
  })
})

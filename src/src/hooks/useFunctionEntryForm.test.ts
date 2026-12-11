import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { DEFAULT_WEIGHT_TABLE } from '../domain/fp'

import { useFunctionEntryForm } from './useFunctionEntryForm'

describe('機能入力フォームの状態管理', () => {
  describe('初期状態とプレビュー算出', () => {
    it('初期値から難易度プレビューを返す', () => {
      const { result } = renderHook(() => useFunctionEntryForm())

      expect(result.current.referenceLabel).toBe('FTR')
      expect(result.current.preview).toEqual({
        difficulty: 'Low',
        functionPoints: 3
      })
      expect(result.current.canSubmit).toBe(false)
    })

    it('機能種別と入力値に応じて参照ラベルとプレビューを更新する', () => {
      const { result } = renderHook(() => useFunctionEntryForm())

      act(() => {
        result.current.updateField('name', '顧客マスタ')
        result.current.updateField('functionType', 'ILF')
        result.current.updateField('det', '30')
        result.current.updateField('referenceCount', '3')
      })

      expect(result.current.referenceLabel).toBe('RET')
      expect(result.current.preview).toEqual({
        difficulty: 'Average',
        functionPoints: 10
      })
      expect(result.current.canSubmit).toBe(true)
    })

    // specification.md「機能の登録・編集・削除」: プレビューも保存時も設定の難易度ルールと重みで算出する
    it('設定に保持された難易度ルールと重みでプレビューを算出する', () => {
      const { result } = renderHook(() =>
        useFunctionEntryForm({
          difficultyRules: [{ functionType: 'EI', det: [2, 3], reference: [0, 0] }],
          weightTable: { ...DEFAULT_WEIGHT_TABLE, EI: { Low: 30, Average: 40, High: 60 } }
        })
      )

      // 初期値 EI・DET=4・FTR=1 は、標準値なら Low / 3
      expect(result.current.preview).toEqual({
        difficulty: 'High',
        functionPoints: 60
      })
    })

    it('最小値の DET=1 と FTR/RET=0 でもプレビューと送信ができる', () => {
      const { result } = renderHook(() => useFunctionEntryForm())

      act(() => {
        result.current.updateField('name', '最小境界')
        result.current.updateField('det', '1')
        result.current.updateField('referenceCount', '0')
      })

      expect(result.current.preview).toEqual({
        difficulty: 'Low',
        functionPoints: 3
      })
      expect(result.current.canSubmit).toBe(true)
    })
  })

  describe('入力検証と送信可否', () => {
    it('DET が 1 未満のときはプレビューを返さず送信できない', () => {
      const { result } = renderHook(() => useFunctionEntryForm())

      act(() => {
        result.current.updateField('name', '売上照会')
        result.current.updateField('det', '0')
      })

      expect(result.current.preview).toBeNull()
      expect(result.current.canSubmit).toBe(false)
    })

    it('FTR/RET が負数のときはプレビューを返さず送信できない', () => {
      const { result } = renderHook(() => useFunctionEntryForm())

      act(() => {
        result.current.updateField('name', '売上照会')
        result.current.updateField('referenceCount', '-1')
      })

      expect(result.current.preview).toBeNull()
      expect(result.current.canSubmit).toBe(false)
    })

    it('空白だけの機能名ではプレビューを返すが送信できない', () => {
      const { result } = renderHook(() => useFunctionEntryForm())

      act(() => {
        result.current.updateField('name', '   ')
        result.current.updateField('det', '4')
        result.current.updateField('referenceCount', '1')
      })

      expect(result.current.preview).toEqual({
        difficulty: 'Low',
        functionPoints: 3
      })
      expect(result.current.canSubmit).toBe(false)
    })
  })

  describe('編集モードの開始・キャンセル・リセット', () => {
    const existingEntry = {
      id: 'entry-1',
      projectId: 'project-1',
      name: '顧客照会',
      functionType: 'EQ' as const,
      det: 8,
      referenceCount: 2,
      difficulty: 'Average' as const,
      functionPoints: 4,
      note: '既存機能',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z'
    }

    it('既存エントリを編集状態に読み込み、キャンセルで初期値へ戻せる', () => {
      const { result } = renderHook(() => useFunctionEntryForm())

      act(() => {
        result.current.startEditing(existingEntry)
      })

      expect(result.current.isEditing).toBe(true)
      expect(result.current.editingEntryId).toBe('entry-1')
      expect(result.current.values).toMatchObject({
        name: '顧客照会',
        functionType: 'EQ',
        det: '8',
        referenceCount: '2',
        note: '既存機能'
      })

      act(() => {
        result.current.cancelEditing()
      })

      expect(result.current.isEditing).toBe(false)
      expect(result.current.editingEntryId).toBeNull()
      expect(result.current.values.name).toBe('')
    })

    it('リセットでも編集状態を解除して初期値へ戻せる', () => {
      const { result } = renderHook(() => useFunctionEntryForm())

      act(() => {
        result.current.startEditing(existingEntry)
        result.current.reset()
      })

      expect(result.current.isEditing).toBe(false)
      expect(result.current.editingEntryId).toBeNull()
      expect(result.current.values).toEqual({
        name: '',
        functionType: 'EI',
        det: '4',
        referenceCount: '1',
        note: ''
      })
    })
  })
})

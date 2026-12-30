import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { describe, expect, it } from 'vitest'

import {
  DEFAULT_WEIGHT_TABLE,
  type AnalyzeFunctionPointOptions,
  type FunctionEntry
} from '../domain/fp'
import { FunctionEntryForm, type FunctionEntryValues } from './function-entry-form'

const existingEntry: FunctionEntry = {
  id: 'entry-1',
  projectId: 'project-1',
  name: '顧客照会',
  functionType: 'EQ',
  det: 8,
  referenceCount: 2,
  difficulty: 'Average',
  functionPoints: 4,
  note: '既存機能',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z'
}

const initialValues = { name: '', functionType: 'EI', det: '4', referenceCount: '1', note: '' }

function createForm(
  rules: AnalyzeFunctionPointOptions = {},
  isBusy = signal(false)
): FunctionEntryForm {
  return TestBed.runInInjectionContext(() => new FunctionEntryForm(isBusy, signal(rules)))
}

function input(form: FunctionEntryForm, values: Partial<FunctionEntryValues>): void {
  for (const [field, value] of Object.entries(values)) {
    form.fields[field as keyof FunctionEntryValues]().value.set(value)
  }
}

describe('機能入力フォーム', () => {
  describe('初期状態とプレビュー算出', () => {
    it('初期値からプレビューを返し、機能名が空の間は送信できない', () => {
      const form = createForm()

      expect(form.values()).toEqual(initialValues)
      expect(form.referenceLabel()).toBe('FTR')
      expect(form.preview()).toEqual({ difficulty: 'Low', functionPoints: 3 })
      expect(form.canSubmit()).toBe(false)
      expect(form.isEditing()).toBe(false)
    })

    it('機能種別と入力値に応じて参照ラベルとプレビューを更新する', () => {
      const form = createForm()

      input(form, { name: '顧客マスタ', functionType: 'ILF', det: '30', referenceCount: '3' })

      expect(form.referenceLabel()).toBe('RET')
      expect(form.preview()).toEqual({ difficulty: 'Average', functionPoints: 10 })
      expect(form.canSubmit()).toBe(true)
    })

    it('設定に保持された難易度ルールと重みでプレビューを算出する', () => {
      const form = createForm({
        difficultyRules: [{ functionType: 'EI', det: [2, 3], reference: [0, 0] }],
        weightTable: { ...DEFAULT_WEIGHT_TABLE, EI: { Low: 30, Average: 40, High: 60 } }
      })

      expect(form.preview()).toEqual({ difficulty: 'High', functionPoints: 60 })
    })

    it('最小値の DET=1 と FTR/RET=0 でもプレビューと送信ができる', () => {
      const form = createForm()

      input(form, { name: '最小境界', det: '1', referenceCount: '0' })

      expect(form.preview()).toEqual({ difficulty: 'Low', functionPoints: 3 })
      expect(form.canSubmit()).toBe(true)
    })
  })

  describe('入力検証と送信可否', () => {
    it.each([
      ['det', '0'],
      ['det', '1.5'],
      ['det', 'abc'],
      ['det', ''],
      ['det', ' '],
      ['referenceCount', '-1'],
      ['referenceCount', '0.5'],
      ['referenceCount', 'abc'],
      ['referenceCount', ''],
      ['referenceCount', ' ']
    ])('%s が「%s」のときはプレビューを返さず送信できない', (field, value) => {
      const form = createForm()

      input(form, { name: '売上照会', [field]: value })

      expect(form.preview()).toBeNull()
      expect(form.canSubmit()).toBe(false)
    })

    it('空白だけの機能名ではプレビューを返すが送信できない', () => {
      const form = createForm()

      input(form, { name: '   ' })

      expect(form.preview()).not.toBeNull()
      expect(form.canSubmit()).toBe(false)
    })
  })

  describe('処理中の扱い', () => {
    it('処理中は入力欄を無効にする', () => {
      const isBusy = signal(false)
      const form = createForm({}, isBusy)
      expect(form.fields.name().disabled()).toBe(false)

      isBusy.set(true)

      expect(form.fields.name().disabled()).toBe(true)
      expect(form.fields.det().disabled()).toBe(true)
    })
  })

  describe('編集モード', () => {
    it('登録済みの機能を入力欄に読み込む', () => {
      const form = createForm()

      form.startEditing(existingEntry)

      expect(form.isEditing()).toBe(true)
      expect(form.editingEntryId()).toBe('entry-1')
      expect(form.values()).toEqual({
        name: '顧客照会',
        functionType: 'EQ',
        det: '8',
        referenceCount: '2',
        note: '既存機能'
      })
    })

    it('リセットすると編集状態を解除して初期値に戻す', () => {
      const form = createForm()
      form.startEditing(existingEntry)

      form.reset()

      expect(form.isEditing()).toBe(false)
      expect(form.editingEntryId()).toBeNull()
      expect(form.values()).toEqual(initialValues)
    })
  })
})

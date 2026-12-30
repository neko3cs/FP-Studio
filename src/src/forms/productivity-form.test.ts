import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { describe, expect, it } from 'vitest'

import {
  ProductivityForm,
  formatProductivity,
  isProductivitySubmittable
} from './productivity-form'

function createForm(initialValue: number, isBusy = signal(false)): ProductivityForm {
  return TestBed.runInInjectionContext(() => new ProductivityForm(isBusy, initialValue))
}

function input(form: ProductivityForm, value: string): void {
  form.fields.productivity().value.set(value)
}

describe('生産性入力フォーム', () => {
  describe('表示形式と保存可否の判定', () => {
    it('小数第 2 位の文字列にする', () => {
      expect(formatProductivity(1)).toBe('1.00')
    })

    it.each([
      ['1.50', true],
      ['0.01', true],
      ['1.00', false],
      ['0', false],
      ['-1', false],
      ['abc', false],
      ['', false],
      ['Infinity', false]
    ])('現在値が 1.00 のとき「%s」の保存可否は %s', (value, expected) => {
      expect(isProductivitySubmittable(value, '1.00')).toBe(expected)
    })
  })

  describe('入力', () => {
    it('現在値を表示し、変えるまで保存できない', () => {
      const form = createForm(1.25)
      expect(form.value()).toBe('1.25')
      expect(form.canSubmit()).toBe(false)

      input(form, '1.5')

      expect(form.value()).toBe('1.5')
      expect(form.canSubmit()).toBe(true)
    })

    it('処理中は入力欄を無効にする', () => {
      const isBusy = signal(false)
      const form = createForm(1, isBusy)
      expect(form.fields.productivity().disabled()).toBe(false)

      isBusy.set(true)

      expect(form.fields.productivity().disabled()).toBe(true)
    })
  })

  describe('保存値の反映', () => {
    it('リセットすると新しい現在値に揃えて保存できなくする', () => {
      const form = createForm(1)
      input(form, '1.5')

      form.reset(1.5)

      expect(form.value()).toBe('1.50')
      expect(form.canSubmit()).toBe(false)
    })

    it('未編集なら外部の保存値を表示する', () => {
      const form = createForm(1)

      form.sync(2.5)

      expect(form.value()).toBe('2.50')
      expect(form.canSubmit()).toBe(false)
    })

    it('未保存の入力は保持し、保存可否は外部の保存値を基準にする', () => {
      const form = createForm(1)
      input(form, '1.50')

      form.sync(2.5)
      expect(form.value()).toBe('1.50')
      expect(form.canSubmit()).toBe(true)

      form.sync(1.5)
      expect(form.value()).toBe('1.50')
      expect(form.canSubmit()).toBe(false)
    })
  })
})

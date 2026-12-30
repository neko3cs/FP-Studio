import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { describe, expect, it } from 'vitest'

import { ProjectForm, isProjectNameSubmittable } from './project-form'

function createForm(isBusy = signal(false)): ProjectForm {
  return TestBed.runInInjectionContext(() => new ProjectForm(isBusy))
}

describe('プロジェクト入力フォーム', () => {
  describe('プロジェクト名の検証', () => {
    it.each([
      ['', false],
      ['   ', false],
      ['案件', true],
      ['  案件  ', true]
    ])('「%s」の送信可否は %s', (name, expected) => {
      expect(isProjectNameSubmittable(name)).toBe(expected)
    })
  })

  describe('入力とリセット', () => {
    it('名前と説明を入力すると送信でき、リセットすると初期状態に戻る', () => {
      const form = createForm()
      expect(form.values()).toEqual({ name: '', description: '' })
      expect(form.canSubmit()).toBe(false)

      form.setName('顧客管理システム')
      form.fields.description().value.set('初期案件')

      expect(form.values()).toEqual({ name: '顧客管理システム', description: '初期案件' })
      expect(form.canSubmit()).toBe(true)

      form.reset()

      expect(form.values()).toEqual({ name: '', description: '' })
      expect(form.canSubmit()).toBe(false)
    })

    it('処理中は入力欄を無効にする', () => {
      const isBusy = signal(false)
      const form = createForm(isBusy)
      expect(form.fields.name().disabled()).toBe(false)

      isBusy.set(true)

      expect(form.fields.name().disabled()).toBe(true)
    })
  })
})

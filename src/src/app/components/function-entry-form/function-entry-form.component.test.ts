import { signal } from '@angular/core'
import { TestBed, type ComponentFixture } from '@angular/core/testing'
import { describe, expect, it, vi } from 'vitest'

import { FunctionEntryForm } from '../../../forms/function-entry-form'
import { FunctionEntryFormComponent } from './function-entry-form.component'
import { byTestId } from '../test-helpers'

interface Rendered {
  fixture: ComponentFixture<FunctionEntryFormComponent>
  form: FunctionEntryForm
  setBusy: (busy: boolean) => Promise<void>
}

async function render(): Promise<Rendered> {
  const isBusy = signal(false)
  const form = TestBed.runInInjectionContext(() => new FunctionEntryForm(isBusy, signal({})))
  const fixture = TestBed.createComponent(FunctionEntryFormComponent)
  document.body.append(fixture.nativeElement as HTMLElement)
  fixture.componentRef.setInput('form', form)
  fixture.componentRef.setInput('projectName', 'プロジェクト')
  fixture.componentRef.setInput('isBusy', false)
  await fixture.whenStable()
  return {
    fixture,
    form,
    setBusy: async (busy) => {
      isBusy.set(busy)
      fixture.componentRef.setInput('isBusy', busy)
      await fixture.whenStable()
    }
  }
}

async function click(rendered: Rendered, testId: string): Promise<void> {
  byTestId(testId)?.click()
  await rendered.fixture.whenStable()
}

function heading(): HTMLElement | null {
  return document.querySelector('h3')
}

function submitButton(): HTMLButtonElement {
  return byTestId<HTMLButtonElement>('add-function-button')!
}

const entry = {
  id: 'entry-1',
  projectId: 'project-1',
  name: '顧客照会',
  functionType: 'EQ' as const,
  det: 8,
  referenceCount: 2,
  difficulty: 'Average' as const,
  functionPoints: 4,
  note: '',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z'
}

describe('機能入力フォームの画面', () => {
  describe('モードによる見出し', () => {
    it('追加モードでは「機能を追加」と表示する', async () => {
      await render()

      expect(heading()?.textContent?.trim()).toBe('機能を追加')
      expect(heading()?.getAttribute('aria-label')).toBe('プロジェクト の機能を追加')
      expect(byTestId('cancel-edit-button')).toBeNull()
    })

    it('編集モードでは「機能を編集」と表示する', async () => {
      const { fixture, form } = await render()

      form.startEditing(entry)
      await fixture.whenStable()

      expect(heading()?.textContent?.trim()).toBe('機能を編集')
      expect(submitButton().textContent?.trim()).toBe('変更を保存')
    })
  })

  describe('プレビュー', () => {
    it('算出できるときは難易度と FP を、できないときは「入力待ち」を表示する', async () => {
      const { fixture, form } = await render()
      expect(byTestId('function-preview')?.textContent?.trim()).toBe('Low / 3 FP')

      form.fields.det().value.set('0')
      await fixture.whenStable()

      expect(byTestId('function-preview')?.textContent?.trim()).toBe('入力待ち')
    })
  })

  describe('折りたたみ', () => {
    it('追加モードでは入力欄を隠せる', async () => {
      const rendered = await render()
      expect(byTestId('det-input')).not.toBeNull()

      await click(rendered, 'function-form-accordion-button')

      expect(byTestId('det-input')).toBeNull()
    })

    it('編集モードでは折りたたまない', async () => {
      const rendered = await render()
      rendered.form.startEditing(entry)

      await click(rendered, 'function-form-accordion-button')

      expect(byTestId('det-input')).not.toBeNull()
      expect(byTestId('cancel-edit-button')).not.toBeNull()
    })
  })

  describe('操作の可否と通知', () => {
    it('送信できない入力では追加ボタンを無効にする', async () => {
      await render()

      expect(submitButton().disabled).toBe(true)
    })

    it('送信できる入力で追加ボタンを押すと保存を要求する', async () => {
      const rendered = await render()
      const save = vi.fn()
      rendered.fixture.componentInstance.save.subscribe(save)
      rendered.form.fields.name().value.set('受注登録')
      await rendered.fixture.whenStable()

      await click(rendered, 'add-function-button')

      expect(save).toHaveBeenCalledTimes(1)
    })

    it('処理中は入力欄と追加ボタンを無効にする', async () => {
      const { form, setBusy } = await render()
      form.fields.name().value.set('受注登録')

      await setBusy(true)

      expect(submitButton().disabled).toBe(true)
      expect(byTestId('det-input')?.querySelector('input')?.disabled).toBe(true)
    })

    it.each([
      ['送信できない入力', '', false],
      ['処理中', '受注登録', true]
    ])('%sでは追加ボタンを押しても保存を要求しない', async (_, name, busy) => {
      const rendered = await render()
      const save = vi.fn()
      rendered.fixture.componentInstance.save.subscribe(save)
      rendered.form.fields.name().value.set(name)
      await rendered.setBusy(busy)

      await click(rendered, 'add-function-button')

      expect(save).not.toHaveBeenCalled()
    })

    it.each(['det-input', 'reference-count-input'])(
      '%s では数字用のキーボードを使う',
      async (testId) => {
        await render()

        expect(byTestId(testId)?.querySelector('input')?.getAttribute('inputmode')).toBe('numeric')
      }
    )

    it('編集をキャンセルするとキャンセルを要求する', async () => {
      const rendered = await render()
      const cancel = vi.fn()
      rendered.fixture.componentInstance.cancelEdit.subscribe(cancel)
      rendered.form.startEditing(entry)
      await rendered.fixture.whenStable()

      await click(rendered, 'cancel-edit-button')

      expect(cancel).toHaveBeenCalledTimes(1)
    })
  })

  describe('用語ヘルプ', () => {
    it.each([
      ['functionType', 'Function Type とは？', 'EI（External Input）'],
      ['det', 'DET とは？', 'Data Element'],
      ['reference', 'FTR/RET とは？', 'FTR（File Type Referenced）']
    ])('%s のヘルプを開いて閉じる', async (topic, title, description) => {
      const rendered = await render()
      expect(byTestId('function-help-dialog-title')).toBeNull()

      await click(rendered, `function-help-button-${topic}`)

      expect(byTestId('function-help-dialog-title')?.textContent?.trim()).toBe(title)
      expect(byTestId('function-help-dialog-description')?.textContent).toContain(description)

      await click(rendered, 'function-help-dialog-close')

      await vi.waitFor(() => expect(byTestId('function-help-dialog-title')).toBeNull())
    })
  })
})

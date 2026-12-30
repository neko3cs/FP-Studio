import { signal, type WritableSignal } from '@angular/core'
import { TestBed, type ComponentFixture } from '@angular/core/testing'
import { describe, expect, it, vi, type Mock } from 'vitest'

import { DEFAULT_STUDIO_SETTINGS } from '../../domain/fp'
import { ProductivityForm } from '../../forms/productivity-form'
import { SettingsPanelComponent } from './settings-panel.component'
import { byTestId } from './test-helpers'

interface Rendered {
  fixture: ComponentFixture<SettingsPanelComponent>
  form: ProductivityForm
  isBusy: WritableSignal<boolean>
  save: Mock
}

async function render(): Promise<Rendered> {
  const isBusy = signal(false)
  const form = TestBed.runInInjectionContext(() => new ProductivityForm(isBusy, 1.25))
  const fixture = TestBed.createComponent(SettingsPanelComponent)
  document.body.append(fixture.nativeElement as HTMLElement)
  fixture.componentRef.setInput('settings', DEFAULT_STUDIO_SETTINGS)
  fixture.componentRef.setInput('form', form)
  fixture.componentRef.setInput('isBusy', false)
  await fixture.whenStable()
  const save = vi.fn()
  fixture.componentInstance.save.subscribe(save)
  return { fixture, form, isBusy, save }
}

function getInput(): HTMLInputElement {
  return byTestId('default-productivity-input')!.querySelector('input')!
}

function getSaveButton(): HTMLButtonElement {
  return byTestId<HTMLButtonElement>('default-productivity-save-button')!
}

async function type(fixture: ComponentFixture<unknown>, value: string): Promise<void> {
  getInput().value = value
  getInput().dispatchEvent(new Event('input'))
  await fixture.whenStable()
}

describe('設定ビュー', () => {
  describe('デフォルト生産性', () => {
    it('現在値を表示し、変えるまで保存できない', async () => {
      await render()

      expect(getInput().value).toBe('1.25')
      expect(getSaveButton().disabled).toBe(true)
    })

    it('値を変えて保存ボタンを押すと保存を要求する', async () => {
      const { fixture, form, save } = await render()

      await type(fixture, '2.5')
      expect(form.value()).toBe('2.5')
      getSaveButton().click()

      expect(save).toHaveBeenCalledTimes(1)
    })

    it.each([
      ['保存できない値', '1.25', false],
      ['処理中', '2.5', true]
    ])('%sではフォームが送信されても保存を要求しない', async (_, value, busy) => {
      const { fixture, isBusy, save } = await render()
      await type(fixture, value)
      isBusy.set(busy)
      fixture.componentRef.setInput('isBusy', busy)
      await fixture.whenStable()

      const element = fixture.nativeElement as HTMLElement
      const event = new Event('submit', { cancelable: true })
      element.querySelector('form')!.dispatchEvent(event)

      expect(save).not.toHaveBeenCalled()
      expect(event.defaultPrevented).toBe(true)
    })

    it('処理中は入力欄と保存ボタンを無効にする', async () => {
      const { fixture, isBusy } = await render()
      await type(fixture, '2.5')

      isBusy.set(true)
      fixture.componentRef.setInput('isBusy', true)
      await fixture.whenStable()

      expect(getInput().disabled).toBe(true)
      expect(getSaveButton().disabled).toBe(true)
    })
  })

  describe('IFPUG 参照値', () => {
    it('難易度ルールと重みを表で表示し、編集する入力欄を持たない', async () => {
      const { fixture } = await render()
      const element = fixture.nativeElement as HTMLElement

      const tables = [...element.querySelectorAll('table')]
      expect(tables).toHaveLength(2)
      expect(tables[0]?.textContent).toContain('ILF（RET）')
      expect(tables[1]?.querySelectorAll('tbody tr')).toHaveLength(5)
      for (const table of tables) {
        expect(table.querySelectorAll('input, textarea, select, [contenteditable]')).toHaveLength(0)
      }
      expect(element.querySelectorAll('input, textarea, select')).toHaveLength(1)
    })
  })
})

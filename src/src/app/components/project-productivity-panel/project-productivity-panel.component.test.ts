import { signal } from '@angular/core'
import { TestBed, type ComponentFixture } from '@angular/core/testing'
import { describe, expect, it, vi, type Mock } from 'vitest'

import { ProductivityForm } from '../../../forms/productivity-form'
import { ProjectProductivityPanelComponent } from './project-productivity-panel.component'
import { byTestId } from '../test-helpers'

interface Rendered {
  fixture: ComponentFixture<ProjectProductivityPanelComponent>
  form: ProductivityForm
  save: Mock
}

/** 入力欄を開いた状態で表示する。 */
async function renderOpened(isBusy = false): Promise<Rendered> {
  const form = TestBed.runInInjectionContext(() => new ProductivityForm(signal(isBusy), 1.25))
  const fixture = TestBed.createComponent(ProjectProductivityPanelComponent)
  document.body.append(fixture.nativeElement as HTMLElement)
  fixture.componentRef.setInput('form', form)
  fixture.componentRef.setInput('isBusy', isBusy)
  const save = vi.fn()
  fixture.componentInstance.save.subscribe(save)
  await fixture.whenStable()
  byTestId('project-productivity-accordion-button')?.click()
  await fixture.whenStable()
  return { fixture, form, save }
}

describe('プロジェクト生産性パネル', () => {
  it('現在値を小数用のキーボードで入力できる', async () => {
    await renderOpened()

    const input = byTestId('project-productivity-input')?.querySelector('input')
    expect(input?.value).toBe('1.25')
    expect(input?.getAttribute('inputmode')).toBe('decimal')
  })

  it.each([
    ['変更した値は保存を要求する', '2.5', false, 1],
    ['現在値のままでは保存を要求しない', '1.25', false, 0],
    ['処理中は保存を要求しない', '2.5', true, 0]
  ])('保存ボタンを押したとき、%s', async (_, value, isBusy, count) => {
    const { fixture, form, save } = await renderOpened(isBusy)
    form.fields.productivity().value.set(value)
    await fixture.whenStable()

    byTestId('project-productivity-save-button')?.click()

    expect(save).toHaveBeenCalledTimes(count)
  })
})

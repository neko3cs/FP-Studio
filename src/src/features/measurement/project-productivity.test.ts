import { TestBed } from '@angular/core/testing'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ProductivityForm } from '../../productivity-form'
import { ProjectProductivity } from './project-productivity'

afterEach(() => {
  TestBed.resetTestingModule()
})

describe('ProjectProductivity', () => {
  it('初期状態は折りたたまれ、クリックで開閉できる', async () => {
    const fixture = TestBed.createComponent(ProjectProductivity)
    fixture.componentRef.setInput('productivity', 1.25)
    fixture.componentRef.setInput('form', new ProductivityForm(1.25))
    await fixture.whenStable()

    const root: HTMLElement = fixture.nativeElement
    const toggle = root.querySelector(
      '[data-testid="project-productivity-accordion-button"]'
    ) as HTMLButtonElement

    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(toggle.textContent).toContain('1.25 人日 / FP')
    expect(root.querySelector('[data-testid="project-productivity-input"]')).toBeNull()

    toggle.click()
    await fixture.whenStable()

    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(root.querySelector('[data-testid="project-productivity-input"]')).not.toBeNull()
  })

  it('値を変更すると保存ボタンが有効になり、クリックで save を発火する', async () => {
    const form = new ProductivityForm(1.25)
    const fixture = TestBed.createComponent(ProjectProductivity)
    const onSave = vi.fn()
    fixture.componentRef.setInput('productivity', 1.25)
    fixture.componentRef.setInput('form', form)
    fixture.componentInstance.save.subscribe(onSave)
    fixture.componentInstance.expanded.set(true)
    await fixture.whenStable()

    const root: HTMLElement = fixture.nativeElement
    const input = root.querySelector(
      '[data-testid="project-productivity-input"]'
    ) as HTMLInputElement
    const saveButton = root.querySelector(
      '[data-testid="project-productivity-save-button"]'
    ) as HTMLButtonElement

    expect(saveButton.disabled).toBe(true)

    input.value = '1.50'
    input.dispatchEvent(new Event('input'))
    await fixture.whenStable()

    expect(form.value()).toBe('1.50')
    expect(saveButton.disabled).toBe(false)

    saveButton.click()
    expect(onSave).toHaveBeenCalledTimes(1)

    fixture.componentRef.setInput('busy', true)
    await fixture.whenStable()
    expect(input.disabled).toBe(true)
    expect(saveButton.disabled).toBe(true)
  })
})

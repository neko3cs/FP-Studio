import { TestBed } from '@angular/core/testing'
import { MatDialog } from '@angular/material/dialog'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_STUDIO_SETTINGS } from '../../domain/fp'
import { EntryForm } from './entry-form'
import { FunctionEntryForm } from './function-entry-form'
import { FunctionHelpDialog } from './function-help-dialog'

afterEach(() => {
  TestBed.resetTestingModule()
})

describe('FunctionEntryForm', () => {
  it('追加モードで見出し・プレビュー・送信可否を表示し、折りたたみを切り替えられる', async () => {
    const open = vi.fn()
    TestBed.configureTestingModule({
      providers: [{ provide: MatDialog, useValue: { open } }]
    })

    const form = new EntryForm(() => DEFAULT_STUDIO_SETTINGS)
    const fixture = TestBed.createComponent(FunctionEntryForm)
    const onSave = vi.fn()
    fixture.componentRef.setInput('projectName', '販売管理')
    fixture.componentRef.setInput('form', form)
    fixture.componentInstance.save.subscribe(onSave)
    await fixture.whenStable()

    const root: HTMLElement = fixture.nativeElement
    const accordion = root.querySelector(
      '[data-testid="function-form-accordion-button"]'
    ) as HTMLButtonElement
    const preview = root.querySelector('[data-testid="function-preview"]') as HTMLElement
    const submit = root.querySelector('[data-testid="add-function-button"]') as HTMLButtonElement

    expect(accordion.textContent).toContain('機能を追加')
    expect(accordion.disabled).toBe(false)
    expect(preview.textContent).toContain('Low / 3 FP')
    expect(submit.disabled).toBe(true)

    const nameInput = root.querySelector('[data-testid="function-name-input"]') as HTMLInputElement
    nameInput.value = '顧客登録'
    nameInput.dispatchEvent(new Event('input'))
    await fixture.whenStable()

    expect(submit.disabled).toBe(false)
    submit.click()
    expect(onSave).toHaveBeenCalledTimes(1)

    accordion.click()
    await fixture.whenStable()
    expect(accordion.getAttribute('aria-expanded')).toBe('false')
    expect(root.querySelector('[data-testid="function-name-input"]')).toBeNull()
  })

  it('Function Type・DET・参照数・備考の入力と無効値時の「入力待ち」表示を反映する', async () => {
    const open = vi.fn()
    TestBed.configureTestingModule({
      providers: [{ provide: MatDialog, useValue: { open } }]
    })

    const form = new EntryForm(() => DEFAULT_STUDIO_SETTINGS)
    const fixture = TestBed.createComponent(FunctionEntryForm)
    fixture.componentRef.setInput('projectName', '販売管理')
    fixture.componentRef.setInput('form', form)
    await fixture.whenStable()

    const root: HTMLElement = fixture.nativeElement
    const typeSelect = root.querySelector(
      '[data-testid="function-type-select"]'
    ) as HTMLSelectElement
    const detInput = root.querySelector('[data-testid="det-input"]') as HTMLInputElement
    const refInput = root.querySelector('[data-testid="reference-count-input"]') as HTMLInputElement
    const noteInput = root.querySelector(
      '[data-testid="function-note-input"]'
    ) as HTMLTextAreaElement

    typeSelect.value = 'ILF'
    typeSelect.dispatchEvent(new Event('change'))
    await fixture.whenStable()
    expect(form.type()).toBe('ILF')
    expect(form.label()).toBe('RET')

    // 定義外の種別は無視する
    fixture.componentInstance.changeType('UNKNOWN')
    expect(form.type()).toBe('ILF')

    detInput.value = '0'
    detInput.dispatchEvent(new Event('input'))
    refInput.value = '2'
    refInput.dispatchEvent(new Event('input'))
    noteInput.value = '補足メモ'
    noteInput.dispatchEvent(new Event('input'))
    await fixture.whenStable()

    expect(form.note()).toBe('補足メモ')
    expect(root.querySelector('[data-testid="function-preview"]')?.textContent).toContain(
      '入力待ち'
    )
  })

  it('編集モードでは折りたたみを無効化し、キャンセルボタンでフォームを初期化する', async () => {
    const form = new EntryForm(() => DEFAULT_STUDIO_SETTINGS)
    form.edit({
      id: 'e1',
      name: '既存機能',
      functionType: 'EO',
      det: 10,
      referenceCount: 2,
      note: '備考'
    })

    const fixture = TestBed.createComponent(FunctionEntryForm)
    fixture.componentRef.setInput('projectName', '販売管理')
    fixture.componentRef.setInput('form', form)
    await fixture.whenStable()

    const root: HTMLElement = fixture.nativeElement
    const accordion = root.querySelector(
      '[data-testid="function-form-accordion-button"]'
    ) as HTMLButtonElement
    const submit = root.querySelector('[data-testid="add-function-button"]') as HTMLButtonElement
    const cancel = Array.from(root.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('編集をキャンセル')
    ) as HTMLButtonElement

    expect(accordion.textContent).toContain('販売管理 の機能を編集')
    expect(accordion.disabled).toBe(true)
    expect(submit.textContent).toContain('変更を保存')
    expect(cancel).toBeDefined()

    cancel.click()
    await fixture.whenStable()
    expect(form.editing()).toBeNull()
    expect(form.name()).toBe('')
  })

  it('各ヘルプボタンから対応するトピックで FunctionHelpDialog を開く', async () => {
    const open = vi.fn()
    TestBed.configureTestingModule({
      providers: [{ provide: MatDialog, useValue: { open } }]
    })

    const fixture = TestBed.createComponent(FunctionEntryForm)
    fixture.componentRef.setInput('projectName', '販売管理')
    fixture.componentRef.setInput('form', new EntryForm(() => DEFAULT_STUDIO_SETTINGS))
    await fixture.whenStable()

    const root: HTMLElement = fixture.nativeElement
    ;(
      root.querySelector('[data-testid="function-help-button-functionType"]') as HTMLButtonElement
    ).click()
    ;(root.querySelector('[data-testid="function-help-button-det"]') as HTMLButtonElement).click()
    ;(
      root.querySelector('[data-testid="function-help-button-referenceCount"]') as HTMLButtonElement
    ).click()

    expect(open).toHaveBeenNthCalledWith(1, FunctionHelpDialog, {
      data: 'Function Type',
      width: '540px'
    })
    expect(open).toHaveBeenNthCalledWith(2, FunctionHelpDialog, { data: 'DET', width: '540px' })
    expect(open).toHaveBeenNthCalledWith(3, FunctionHelpDialog, { data: 'FTR/RET', width: '540px' })
  })
})

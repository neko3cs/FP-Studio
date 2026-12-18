import { TestBed } from '@angular/core/testing'
import { MAT_DIALOG_DATA } from '@angular/material/dialog'
import { afterEach, describe, expect, it } from 'vitest'
import { FunctionHelpDialog, type FunctionHelpTopic } from './function-help-dialog'

afterEach(() => {
  TestBed.resetTestingModule()
})

describe('FunctionHelpDialog', () => {
  it.each<[FunctionHelpTopic, string]>([
    ['Function Type', 'EI（外部入力）'],
    ['DET', '利用者が識別できるデータ項目の数'],
    ['FTR/RET', 'FTR は EI・EO・EQ']
  ])('%s の見出しと説明を表示する', async (topic, expectedText) => {
    TestBed.configureTestingModule({
      providers: [{ provide: MAT_DIALOG_DATA, useValue: topic }]
    })
    const fixture = TestBed.createComponent(FunctionHelpDialog)
    await fixture.whenStable()
    const root: HTMLElement = fixture.nativeElement

    expect(root.querySelector('[data-testid="function-help-dialog-title"]')?.textContent).toContain(
      `${topic} とは？`
    )
    expect(
      root.querySelector('[data-testid="function-help-dialog-description"]')?.textContent
    ).toContain(expectedText)
  })
})

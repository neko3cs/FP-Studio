import { TestBed } from '@angular/core/testing'
import { MAT_DIALOG_DATA } from '@angular/material/dialog'
import { afterEach, describe, expect, it } from 'vitest'
import { NoteDetailDialog } from './note-detail-dialog'

afterEach(() => {
  TestBed.resetTestingModule()
})

describe('NoteDetailDialog', () => {
  it('渡された備考テキストをダイアログ本文に表示する', async () => {
    TestBed.configureTestingModule({
      providers: [{ provide: MAT_DIALOG_DATA, useValue: '1行目\n2行目の備考' }]
    })
    const fixture = TestBed.createComponent(NoteDetailDialog)
    await fixture.whenStable()
    const root: HTMLElement = fixture.nativeElement

    expect(root.querySelector('h2')?.textContent).toContain('備考')
    expect(
      root.querySelector('[data-testid="function-note-dialog-content"]')?.textContent
    ).toContain('1行目\n2行目の備考')
  })
})

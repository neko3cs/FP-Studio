import { TestBed } from '@angular/core/testing'
import { MatDialog } from '@angular/material/dialog'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FunctionEntry } from '../../domain/fp'
import { FunctionEntryTable } from './function-entry-table'
import { NoteDetailDialog } from './note-detail-dialog'

const sampleEntries: FunctionEntry[] = [
  {
    id: 'e1',
    projectId: 'p1',
    name: '顧客登録',
    functionType: 'EI',
    det: 5,
    referenceCount: 2,
    difficulty: 'Average',
    functionPoints: 4,
    note: '入力項目を確認する',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z'
  },
  {
    id: 'e2',
    projectId: 'p1',
    name: '顧客一覧',
    functionType: 'EQ',
    det: 4,
    referenceCount: 1,
    difficulty: 'Low',
    functionPoints: 3,
    note: '',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z'
  }
]

afterEach(() => {
  TestBed.resetTestingModule()
})

describe('FunctionEntryTable', () => {
  it('機能が 0 件のときは空状態メッセージを表示する', async () => {
    const fixture = TestBed.createComponent(FunctionEntryTable)
    fixture.componentRef.setInput('entries', [])
    await fixture.whenStable()
    const root: HTMLElement = fixture.nativeElement

    expect(root.querySelector('table')).toBeNull()
    expect(root.textContent).toContain('まだ機能が登録されていません')
  })

  it('機能一覧と備考詳細・編集・削除操作を表示し、処理中は操作ボタンを無効化する', async () => {
    const open = vi.fn()
    TestBed.configureTestingModule({
      providers: [{ provide: MatDialog, useValue: { open } }]
    })

    const fixture = TestBed.createComponent(FunctionEntryTable)
    const onEdit = vi.fn()
    const onRemove = vi.fn()
    fixture.componentRef.setInput('entries', sampleEntries)
    fixture.componentInstance.edit.subscribe(onEdit)
    fixture.componentInstance.remove.subscribe(onRemove)
    await fixture.whenStable()

    const root: HTMLElement = fixture.nativeElement
    const rows = root.querySelectorAll('[data-testid="function-entry-table-body"] tr')
    expect(rows).toHaveLength(2)

    const noteButton = root.querySelector(
      '[data-testid="function-entry-note-detail-e1"]'
    ) as HTMLButtonElement
    expect(noteButton).not.toBeNull()
    expect(root.querySelector('[data-testid="function-entry-note-detail-e2"]')).toBeNull()

    noteButton.click()
    expect(open).toHaveBeenCalledWith(NoteDetailDialog, { data: '入力項目を確認する' })

    const editButton = root.querySelector(
      'button[aria-label="顧客登録 を編集"]'
    ) as HTMLButtonElement
    const deleteButton = root.querySelector(
      'button[aria-label="顧客登録 を削除"]'
    ) as HTMLButtonElement
    editButton.click()
    deleteButton.click()

    expect(onEdit).toHaveBeenCalledWith(sampleEntries[0])
    expect(onRemove).toHaveBeenCalledWith('e1')

    fixture.componentRef.setInput('busy', true)
    await fixture.whenStable()
    expect(editButton.disabled).toBe(true)
    expect(deleteButton.disabled).toBe(true)
  })
})

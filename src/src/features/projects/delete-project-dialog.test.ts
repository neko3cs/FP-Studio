import { TestBed } from '@angular/core/testing'
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ProjectSummary } from '../../domain/fp'
import { Studio } from '../../studio'
import { DeleteProjectDialog } from './delete-project-dialog'

const targetProject: ProjectSummary = {
  id: 'p1',
  name: '削除対象プロジェクト',
  description: '',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  productivity: 1.25,
  functionCount: 0,
  totalFunctionPoints: 0,
  estimatedEffortDays: 0
}

afterEach(() => {
  TestBed.resetTestingModule()
})

describe('DeleteProjectDialog', () => {
  it('対象プロジェクト名を表示し、削除確定で remove とダイアログ終了を呼ぶ', async () => {
    const remove = vi.fn().mockResolvedValue(true)
    const close = vi.fn()
    TestBed.configureTestingModule({
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: targetProject },
        { provide: MatDialogRef, useValue: { close } },
        { provide: Studio, useValue: { remove } }
      ]
    })

    const fixture = TestBed.createComponent(DeleteProjectDialog)
    await fixture.whenStable()
    const root: HTMLElement = fixture.nativeElement

    expect(root.textContent).toContain('「削除対象プロジェクト」を削除します')

    const deleteButton = root.querySelector('button.danger') as HTMLButtonElement
    deleteButton.click()

    expect(remove).toHaveBeenCalledWith('p1')
    expect(close).toHaveBeenCalledTimes(1)
  })
})

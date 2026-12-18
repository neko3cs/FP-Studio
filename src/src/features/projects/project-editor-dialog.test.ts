import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ProjectSummary } from '../../domain/fp'
import { Studio } from '../../studio'
import { ProjectEditorDialog } from './project-editor-dialog'

function createStudioStub(): {
  busy: ReturnType<typeof signal<boolean>>
  loading: ReturnType<typeof signal<boolean>>
  create: ReturnType<typeof vi.fn>
  rename: ReturnType<typeof vi.fn>
} {
  return {
    busy: signal(false),
    loading: signal(false),
    create: vi.fn().mockResolvedValue(true),
    rename: vi.fn().mockResolvedValue(true)
  }
}

afterEach(() => {
  TestBed.resetTestingModule()
})

describe('ProjectEditorDialog', () => {
  describe('新規作成モード', () => {
    it('名前と説明を入力して送信すると create を呼んで閉じる', async () => {
      const studio = createStudioStub()
      const close = vi.fn()
      TestBed.configureTestingModule({
        providers: [
          { provide: MAT_DIALOG_DATA, useValue: null },
          { provide: MatDialogRef, useValue: { close } },
          { provide: Studio, useValue: studio }
        ]
      })

      const fixture = TestBed.createComponent(ProjectEditorDialog)
      await fixture.whenStable()
      const root: HTMLElement = fixture.nativeElement

      expect(root.querySelector('h2')?.textContent).toBe('新規プロジェクト')
      const submitButton = root.querySelector(
        '[data-testid="create-project-button"]'
      ) as HTMLButtonElement
      expect(submitButton.disabled).toBe(true)

      const nameInput = root.querySelector('[data-testid="project-name-input"]') as HTMLInputElement
      const descInput = root.querySelector(
        '[data-testid="project-description-input"]'
      ) as HTMLTextAreaElement

      nameInput.value = '新規案件'
      nameInput.dispatchEvent(new Event('input'))
      descInput.value = '案件の説明'
      descInput.dispatchEvent(new Event('input'))
      await fixture.whenStable()

      expect(submitButton.disabled).toBe(false)
      root.querySelector('form')?.dispatchEvent(new Event('submit'))

      expect(studio.create).toHaveBeenCalledWith('新規案件', '案件の説明')
      expect(close).toHaveBeenCalledTimes(1)
    })

    it('名前が空白のみのときは save を呼んでも送信しない', async () => {
      const studio = createStudioStub()
      const close = vi.fn()
      TestBed.configureTestingModule({
        providers: [
          { provide: MAT_DIALOG_DATA, useValue: null },
          { provide: MatDialogRef, useValue: { close } },
          { provide: Studio, useValue: studio }
        ]
      })

      const fixture = TestBed.createComponent(ProjectEditorDialog)
      await fixture.whenStable()

      fixture.componentInstance.form.name.set('   ')
      fixture.componentInstance.save()

      expect(studio.create).not.toHaveBeenCalled()
      expect(close).not.toHaveBeenCalled()
    })
  })

  describe('名前変更モード', () => {
    it('既存プロジェクト名を初期表示し、説明欄を出さずに rename を呼ぶ', async () => {
      const studio = createStudioStub()
      const close = vi.fn()
      const target: ProjectSummary = {
        id: 'p1',
        name: '元の案件名',
        description: '説明',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        productivity: 1.25,
        functionCount: 0,
        totalFunctionPoints: 0,
        estimatedEffortDays: 0
      }

      TestBed.configureTestingModule({
        providers: [
          { provide: MAT_DIALOG_DATA, useValue: target },
          { provide: MatDialogRef, useValue: { close } },
          { provide: Studio, useValue: studio }
        ]
      })

      const fixture = TestBed.createComponent(ProjectEditorDialog)
      await fixture.whenStable()
      const root: HTMLElement = fixture.nativeElement

      expect(root.querySelector('h2')?.textContent).toBe('プロジェクト名を変更')
      expect(root.querySelector('[data-testid="project-description-input"]')).toBeNull()

      const nameInput = root.querySelector('[data-testid="project-name-input"]') as HTMLInputElement
      expect(nameInput.value).toBe('元の案件名')

      nameInput.value = '変更後の案件名'
      nameInput.dispatchEvent(new Event('input'))
      await fixture.whenStable()

      root.querySelector('form')?.dispatchEvent(new Event('submit'))

      expect(studio.rename).toHaveBeenCalledWith('p1', '変更後の案件名')
      expect(close).toHaveBeenCalledTimes(1)
    })
  })
})

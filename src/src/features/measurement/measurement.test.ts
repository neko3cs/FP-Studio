import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_STUDIO_SETTINGS, type ProjectDetail } from '../../domain/fp'
import { ProductivityForm } from '../../productivity-form'
import { Studio } from '../../studio'
import { EntryForm } from './entry-form'
import { Measurement } from './measurement'

const selectedProject: ProjectDetail = {
  id: 'p1',
  name: '販売管理',
  description: '販売管理システム',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  productivity: 1.25,
  functionCount: 1,
  totalFunctionPoints: 4,
  estimatedEffortDays: 5,
  entries: [
    {
      id: 'e1',
      projectId: 'p1',
      name: '受注登録',
      functionType: 'EI',
      det: 5,
      referenceCount: 2,
      difficulty: 'Average',
      functionPoints: 4,
      note: '',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z'
    }
  ]
}

function createStudioStub(selected: ProjectDetail | null): {
  selected: ReturnType<typeof signal<ProjectDetail | null>>
  busy: ReturnType<typeof signal<boolean>>
  rate: ProductivityForm
  entry: EntryForm
  exportExcel: ReturnType<typeof vi.fn>
  saveRate: ReturnType<typeof vi.fn>
  saveEntry: ReturnType<typeof vi.fn>
  deleteEntry: ReturnType<typeof vi.fn>
} {
  return {
    selected: signal(selected),
    busy: signal(false),
    rate: new ProductivityForm(1.25),
    entry: new EntryForm(() => DEFAULT_STUDIO_SETTINGS),
    exportExcel: vi.fn().mockResolvedValue(true),
    saveRate: vi.fn().mockResolvedValue(true),
    saveEntry: vi.fn().mockResolvedValue(true),
    deleteEntry: vi.fn().mockResolvedValue(true)
  }
}

afterEach(() => {
  TestBed.resetTestingModule()
})

describe('Measurement', () => {
  it('選択中のプロジェクトが無いときは空状態を表示する', async () => {
    TestBed.configureTestingModule({
      providers: [{ provide: Studio, useValue: createStudioStub(null) }]
    })

    const fixture = TestBed.createComponent(Measurement)
    await fixture.whenStable()
    const root: HTMLElement = fixture.nativeElement

    expect(root.querySelector('app-empty-project-state')).not.toBeNull()
    expect(root.querySelector('app-project-summary')).toBeNull()
  })

  it('選択中のプロジェクトがあるときは各セクションを表示し、一覧からの編集でフォームを展開する', async () => {
    const studio = createStudioStub(selectedProject)
    TestBed.configureTestingModule({
      providers: [{ provide: Studio, useValue: studio }]
    })

    const fixture = TestBed.createComponent(Measurement)
    fixture.componentInstance.expanded.set(false)
    await fixture.whenStable()
    const root: HTMLElement = fixture.nativeElement

    expect(root.querySelector('app-project-summary')).not.toBeNull()
    expect(root.querySelector('app-project-productivity')).not.toBeNull()
    expect(root.querySelector('app-function-entry-form')).not.toBeNull()
    expect(root.querySelector('app-function-entry-table')).not.toBeNull()

    const editButton = root.querySelector(
      'button[aria-label="受注登録 を編集"]'
    ) as HTMLButtonElement
    editButton.click()
    await fixture.whenStable()

    expect(fixture.componentInstance.expanded()).toBe(true)
    expect(studio.entry.editing()).toBe('e1')
    expect(studio.entry.name()).toBe('受注登録')

    const deleteButton = root.querySelector(
      'button[aria-label="受注登録 を削除"]'
    ) as HTMLButtonElement
    deleteButton.click()
    expect(studio.deleteEntry).toHaveBeenCalledWith('p1', 'e1')
  })
})

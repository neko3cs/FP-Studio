import { computed, signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { MatDialog } from '@angular/material/dialog'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ProjectSummary } from '../../domain/fp'
import { Studio } from '../../studio'
import { DeleteProjectDialog } from './delete-project-dialog'
import { ProjectEditorDialog } from './project-editor-dialog'
import { Projects } from './projects'

const sampleProjects: ProjectSummary[] = [
  {
    id: 'p1',
    name: '案件A',
    description: '',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    productivity: 1.25,
    functionCount: 2,
    totalFunctionPoints: 10,
    estimatedEffortDays: 12.5
  },
  {
    id: 'p2',
    name: '案件B',
    description: '',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    productivity: 1.25,
    functionCount: 0,
    totalFunctionPoints: 0,
    estimatedEffortDays: 0
  }
]

afterEach(() => {
  TestBed.resetTestingModule()
})

describe('Projects', () => {
  it('プロジェクト一覧と選択状態を表示し、選択とダイアログ起動を行う', async () => {
    const selectedId = signal<string | null>('p1')
    const busy = signal(false)
    const loading = signal(false)
    const select = vi.fn().mockResolvedValue(true)
    const duplicate = vi.fn().mockResolvedValue(true)
    const exportExcel = vi.fn().mockResolvedValue(true)
    const open = vi.fn()

    TestBed.configureTestingModule({
      providers: [
        { provide: MatDialog, useValue: { open } },
        {
          provide: Studio,
          useValue: {
            projects: signal(sampleProjects),
            selectedId: computed(() => selectedId()),
            busy,
            loading,
            select,
            duplicate,
            exportExcel
          }
        }
      ]
    })

    const fixture = TestBed.createComponent(Projects)
    await fixture.whenStable()
    const root: HTMLElement = fixture.nativeElement

    const items = root.querySelectorAll('.project')
    expect(items).toHaveLength(2)
    expect(items[0].classList.contains('active')).toBe(true)
    expect(items[1].classList.contains('active')).toBe(false)

    const pickButtons = root.querySelectorAll<HTMLButtonElement>('.pick')
    pickButtons[1].click()
    expect(select).toHaveBeenCalledWith('p2')

    const createButton = root.querySelector(
      '[data-testid="open-create-project-dialog-button"]'
    ) as HTMLButtonElement
    createButton.click()
    expect(open).toHaveBeenCalledWith(ProjectEditorDialog, { data: null, width: '470px' })

    fixture.componentInstance.openEditor(sampleProjects[0])
    expect(open).toHaveBeenCalledWith(ProjectEditorDialog, {
      data: sampleProjects[0],
      width: '470px'
    })

    fixture.componentInstance.openDelete(sampleProjects[0])
    expect(open).toHaveBeenCalledWith(DeleteProjectDialog, {
      data: sampleProjects[0],
      width: '470px'
    })

    busy.set(true)
    await fixture.whenStable()
    expect(createButton.disabled).toBe(true)
    expect(pickButtons[0].disabled).toBe(true)
  })
})

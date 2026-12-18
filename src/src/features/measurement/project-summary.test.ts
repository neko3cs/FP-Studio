import { TestBed } from '@angular/core/testing'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ProjectDetail } from '../../domain/fp'
import { ProjectSummarySection } from './project-summary'

const sampleProject: ProjectDetail = {
  id: 'p1',
  name: '顧客管理システム',
  description: '顧客情報を管理する',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  productivity: 1.25,
  functionCount: 3,
  totalFunctionPoints: 18,
  estimatedEffortDays: 22.5,
  entries: []
}

afterEach(() => {
  TestBed.resetTestingModule()
})

describe('ProjectSummarySection', () => {
  it('プロジェクト名・説明・集計カードを表示する', async () => {
    const fixture = TestBed.createComponent(ProjectSummarySection)
    fixture.componentRef.setInput('project', sampleProject)
    await fixture.whenStable()
    const root: HTMLElement = fixture.nativeElement

    expect(root.querySelector('[data-testid="summary-project-name"]')?.textContent).toBe(
      '顧客管理システム'
    )
    expect(root.querySelector('header p')?.textContent).toBe('顧客情報を管理する')
    expect(root.querySelector('[data-testid="summary-total-ufp"]')?.textContent).toBe('18')
    expect(root.querySelector('[data-testid="summary-estimated-effort"]')?.textContent).toBe(
      '22.5 人日'
    )
    expect(root.querySelector('[data-testid="summary-function-count"]')?.textContent).toBe('3')
  })

  it('説明が空のときは「説明なし」を表示する', async () => {
    const fixture = TestBed.createComponent(ProjectSummarySection)
    fixture.componentRef.setInput('project', { ...sampleProject, description: '' })
    await fixture.whenStable()
    const root: HTMLElement = fixture.nativeElement

    expect(root.querySelector('header p')?.textContent).toBe('説明なし')
  })

  it('Excel エクスポートボタンでイベントを発火し、処理中は無効化する', async () => {
    const fixture = TestBed.createComponent(ProjectSummarySection)
    const onExport = vi.fn()
    fixture.componentRef.setInput('project', sampleProject)
    fixture.componentInstance.exportExcel.subscribe(onExport)
    await fixture.whenStable()

    const button = fixture.nativeElement.querySelector('header button') as HTMLButtonElement
    expect(button.disabled).toBe(false)
    button.click()
    expect(onExport).toHaveBeenCalledTimes(1)

    fixture.componentRef.setInput('busy', true)
    await fixture.whenStable()
    expect(button.disabled).toBe(true)
  })
})

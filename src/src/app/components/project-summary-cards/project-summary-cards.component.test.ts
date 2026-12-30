import { TestBed } from '@angular/core/testing'
import { describe, expect, it } from 'vitest'

import type { ProjectDetail } from '../../../domain/fp'
import { ProjectSummaryCardsComponent } from './project-summary-cards.component'
import { byTestId } from '../test-helpers'

const project: ProjectDetail = {
  id: 'project-1',
  name: '販売管理システム刷新',
  description: '受注から請求までの見積',
  productivity: 1,
  createdAt: '2026-03-13T00:00:00.000Z',
  updatedAt: '2026-03-13T00:00:00.000Z',
  functionCount: 2,
  totalFunctionPoints: 14,
  estimatedEffortDays: 14,
  entries: []
}

async function render(value: ProjectDetail): Promise<HTMLElement> {
  const fixture = TestBed.createComponent(ProjectSummaryCardsComponent)
  const element = fixture.nativeElement as HTMLElement
  document.body.append(element)
  fixture.componentRef.setInput('project', value)
  await fixture.whenStable()
  return element
}

describe('プロジェクト集計サマリー', () => {
  it('プロジェクト名・説明・UFP・概算工数・機能件数を表示する', async () => {
    const element = await render(project)

    expect(byTestId('summary-project-name')?.textContent?.trim()).toBe(project.name)
    expect(element.textContent).toContain(project.description)
    expect(byTestId('summary-total-ufp')?.textContent).toBe('14')
    expect(byTestId('summary-estimated-effort')?.textContent).toBe('14 人日')
    expect(byTestId('summary-function-count')?.textContent).toBe('2')
  })

  it('説明が空のときは「説明なし」を表示する', async () => {
    const element = await render({ ...project, description: '' })

    expect(element.textContent).toContain('説明なし')
  })
})

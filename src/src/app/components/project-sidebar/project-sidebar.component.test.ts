import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { describe, expect, it, vi, type Mock } from 'vitest'

import type { ProjectSummary } from '../../../domain/fp'
import { ProjectForm } from '../../../forms/project-form'
import { ProjectSidebarComponent } from './project-sidebar.component'
import { byTestId } from '../test-helpers'

const project: ProjectSummary = {
  id: 'project-1',
  name: '販売管理システム刷新',
  description: '',
  productivity: 1,
  createdAt: '2026-03-13T00:00:00.000Z',
  updatedAt: '2026-03-13T00:00:00.000Z',
  functionCount: 0,
  totalFunctionPoints: 0,
  estimatedEffortDays: 0
}

async function render(isBusy: boolean): Promise<Mock> {
  const form = TestBed.runInInjectionContext(() => new ProjectForm(signal(isBusy)))
  const fixture = TestBed.createComponent(ProjectSidebarComponent)
  document.body.append(fixture.nativeElement as HTMLElement)
  fixture.componentRef.setInput('projects', [project])
  fixture.componentRef.setInput('selectedProjectId', null)
  fixture.componentRef.setInput('form', form)
  fixture.componentRef.setInput('isBusy', isBusy)
  const select = vi.fn()
  fixture.componentInstance.selectProject.subscribe(select)
  await fixture.whenStable()
  return select
}

function selectButton(): HTMLButtonElement {
  return byTestId('project-card-project-1')!.querySelector('button')!
}

describe('プロジェクト一覧', () => {
  it('プロジェクトを押すと選択を要求する', async () => {
    const select = await render(false)

    selectButton().click()

    expect(select).toHaveBeenCalledExactlyOnceWith('project-1')
  })

  it('処理中はフォーカスを保ったままプロジェクトを選択できない', async () => {
    const select = await render(true)

    selectButton().click()

    expect(selectButton().disabled).toBe(false)
    expect(selectButton().getAttribute('aria-disabled')).toBe('true')
    expect(select).not.toHaveBeenCalled()
  })
})

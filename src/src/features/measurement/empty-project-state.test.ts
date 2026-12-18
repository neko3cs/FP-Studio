import { TestBed } from '@angular/core/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { EmptyProjectState } from './empty-project-state'

afterEach(() => {
  TestBed.resetTestingModule()
})

describe('EmptyProjectState', () => {
  it('初回作成を案内する見出しと説明を表示する', async () => {
    const fixture = TestBed.createComponent(EmptyProjectState)
    await fixture.whenStable()
    const root: HTMLElement = fixture.nativeElement

    expect(root.querySelector('h1')?.textContent).toContain('最初のプロジェクトを作成してください')
    expect(root.querySelector('p')?.textContent).toContain('新規プロジェクト')
  })
})

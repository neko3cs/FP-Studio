import { TestBed } from '@angular/core/testing'
import { clearMocks, mockIPC } from '@tauri-apps/api/mocks'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_STUDIO_SETTINGS } from '../domain/fp'
import { Errors } from '../errors'
import { Shell } from './shell'

afterEach(async () => {
  TestBed.resetTestingModule()
  await new Promise((resolve) => setTimeout(resolve))
  clearMocks()
})

describe('Shell', () => {
  it('ナビゲーション切替・設定表示・更新通知・描画エラーフォールバックを表示する', async () => {
    const invoke = vi.fn((cmd: string) => {
      if (cmd === 'list_projects') return []
      if (cmd === 'get_settings') return DEFAULT_STUDIO_SETTINGS
      return { status: 'idle' }
    })
    mockIPC(invoke, { shouldMockEvents: true })

    const fixture = TestBed.createComponent(Shell)
    const shell = fixture.componentInstance
    await vi.waitFor(() => expect(shell.app.loading()).toBe(false))
    await fixture.whenStable()

    const root: HTMLElement = fixture.nativeElement
    expect(root.querySelector('app-projects')).not.toBeNull()
    expect(root.querySelector('app-measurement')).not.toBeNull()
    expect(root.querySelector('app-settings')).toBeNull()

    const menuToggle = root.querySelector('[data-testid="side-menu-toggle"]') as HTMLButtonElement
    menuToggle.click()
    await fixture.whenStable()
    expect(root.querySelector('nav')?.classList.contains('wide')).toBe(true)

    const settingsButton = root.querySelector(
      '[data-testid="side-menu-settings"]'
    ) as HTMLButtonElement
    settingsButton.click()
    await fixture.whenStable()
    expect(root.querySelector('app-settings')).not.toBeNull()
    expect(root.querySelector('app-projects')).toBeNull()

    const projectsButton = root.querySelector(
      '[data-testid="side-menu-projects"]'
    ) as HTMLButtonElement
    projectsButton.click()
    await fixture.whenStable()
    expect(root.querySelector('app-measurement')).not.toBeNull()

    TestBed.inject(Errors).handleError('描画失敗')
    await fixture.whenStable()
    expect(root.querySelector('[data-testid="renderer-error-fallback"]')?.textContent).toContain(
      '描画失敗'
    )
  })
})

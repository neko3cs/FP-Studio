import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { ɵresolveComponentResources as resolveResources } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { afterEach, beforeAll, it, expect, vi } from 'vitest'
import { clearMocks, mockIPC } from '@tauri-apps/api/mocks'
import { DEFAULT_STUDIO_SETTINGS } from '../domain/fp'
import { Shell } from './shell'
import { Errors } from '../errors'
beforeAll(async () => {
  await resolveResources(async (url) => readFileSync(resolve('src/components', url), 'utf8'))
})
afterEach(async () => {
  TestBed.resetTestingModule()
  await new Promise((resolve) => setTimeout(resolve))
  clearMocks()
})
it('更新状態の操作可否、設定の参照表、画面エラーを表示する', async () => {
  const invoke = vi.fn((cmd: string) => {
    if (cmd === 'list_projects') return []
    if (cmd === 'get_settings') return DEFAULT_STUDIO_SETTINGS
    return { status: 'idle' }
  })
  mockIPC(invoke, { shouldMockEvents: true })
  const fixture = TestBed.createComponent(Shell)
  const shell = fixture.componentInstance
  await vi.waitFor(() => expect(shell.app.loading()).toBe(false))
  const root: HTMLElement = fixture.nativeElement
  shell.settings.set(true)
  await fixture.whenStable()
  expect(root.querySelectorAll('table')).toHaveLength(2)
  expect(root.querySelectorAll('input')).toHaveLength(1)
  expect(root.querySelector('.updates')).toBeNull()
  for (const status of [
    'checking',
    'available',
    'downloading',
    'error',
    'ready',
    'manual'
  ] as const) {
    shell.app.updateState.set({
      status,
      version: '1.0',
      progress: { percent: 50, total: 2, transferred: 1 }
    })
    await fixture.whenStable()
    const [check, action] = root.querySelectorAll<HTMLButtonElement>('.updates button')
    expect(check.disabled).toBe(status !== 'error')
    expect(action.disabled).toBe(!['manual', 'ready'].includes(status))
    expect(action.textContent).toContain(
      status === 'manual' ? 'ダウンロードページ' : 'インストール'
    )
    expect(root.querySelector('mat-progress-bar')).toBeTruthy()
    if (!check.disabled) check.click()
    if (!action.disabled) action.click()
    await fixture.whenStable()
  }
  expect(invoke.mock.calls.map(([cmd]) => cmd)).toEqual(
    expect.arrayContaining(['check_for_updates', 'install_update', 'open_release_page'])
  )
  TestBed.inject(Errors).handleError('描画失敗')
  await fixture.whenStable()
  expect(root.querySelector('[role=alert]')?.textContent).toContain('描画失敗')
})

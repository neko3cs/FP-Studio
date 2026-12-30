import { TestBed } from '@angular/core/testing'
import { clearMocks, mockIPC } from '@tauri-apps/api/mocks'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { DEFAULT_STUDIO_SETTINGS } from '../domain/fp'
import { AppComponent } from './app.component'
import { appConfig } from './app.config'

afterEach(async () => {
  // 購読の解除は IPC モックが残っているうちに行う。
  TestBed.resetTestingModule()
  await new Promise((resolve) => setTimeout(resolve))
  clearMocks()
})

describe('AppComponent', () => {
  it('起動すると保存データを読み込み、起動中の代替表示を取り除く', async () => {
    mockIPC(
      (command) => {
        if (command === 'list_projects') return []
        if (command === 'get_settings') return DEFAULT_STUDIO_SETTINGS
        return { status: 'idle' }
      },
      { shouldMockEvents: true }
    )
    const fallback = document.createElement('div')
    fallback.id = 'startup-fallback'
    document.body.append(fallback)
    TestBed.configureTestingModule({ providers: appConfig.providers })

    const fixture = TestBed.createComponent(AppComponent)
    const element = fixture.nativeElement as HTMLElement

    await vi.waitFor(() =>
      expect(element.textContent).toContain('最初のプロジェクトを作成してください')
    )
    expect(document.getElementById('startup-fallback')).toBeNull()
  })
})

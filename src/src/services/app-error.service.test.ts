import { ErrorHandler } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { clearMocks, mockIPC } from '@tauri-apps/api/mocks'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AppComponent } from '../app/app.component'
import { appConfig } from '../app/app.config'
import { DEFAULT_STUDIO_SETTINGS } from '../domain/fp'
import * as rendererErrorUtils from '../rendererErrorUtils'
import { AppErrorHandler, AppErrorService } from './app-error.service'

function setUp(): AppErrorService {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  TestBed.configureTestingModule({ providers: appConfig.providers })
  return TestBed.inject(AppErrorService)
}

function dispatchRejection(reason: unknown): void {
  const event = new Event('unhandledrejection')
  Object.defineProperty(event, 'reason', { value: reason })
  window.dispatchEvent(event)
}

afterEach(async () => {
  TestBed.resetTestingModule()
  await new Promise((resolve) => setTimeout(resolve))
  clearMocks()
  vi.restoreAllMocks()
})

describe('想定外のエラーの集約', () => {
  it('Angular の ErrorHandler に届いたエラーを保持してコンソールに出力する', () => {
    const errors = setUp()
    const handler = TestBed.inject(ErrorHandler)
    expect(handler).toBeInstanceOf(AppErrorHandler)
    expect(errors.fatalError()).toBeNull()

    handler.handleError(new Error('描画に失敗しました'))

    expect(errors.fatalError()).toStrictEqual(new Error('描画に失敗しました'))
    expect(console.error).toHaveBeenCalledWith('Renderer crashed.', new Error('描画に失敗しました'))
  })

  it('unhandledrejection の理由を保持する', () => {
    const errors = setUp()

    dispatchRejection('非同期エラー')

    expect(errors.fatalError()).toStrictEqual(new Error('非同期エラー'))
  })

  it('window の error イベントのエラーを保持する', () => {
    const errors = setUp()

    window.dispatchEvent(new ErrorEvent('error', { error: new Error('実行時エラー') }))

    expect(errors.fatalError()).toStrictEqual(new Error('実行時エラー'))
  })

  it('エラーを持たない error イベントは無視する', () => {
    const errors = setUp()

    window.dispatchEvent(new ErrorEvent('error', { message: 'ResizeObserver loop' }))

    expect(errors.fatalError()).toBeNull()
  })

  it('破棄した後は window のイベントを受け取らない', () => {
    setUp()
    const remove = vi.spyOn(window, 'removeEventListener')

    TestBed.resetTestingModule()

    expect(remove).toHaveBeenCalledWith('unhandledrejection', expect.any(Function))
    expect(remove).toHaveBeenCalledWith('error', expect.any(Function))
  })
})

describe('復旧画面', () => {
  it('エラー内容を表示し、再読み込みボタンで画面を読み直す', async () => {
    mockIPC(
      (command) => {
        if (command === 'list_projects') return []
        if (command === 'get_settings') return DEFAULT_STUDIO_SETTINGS
        return { status: 'idle' }
      },
      { shouldMockEvents: true }
    )
    const reload = vi.fn()
    vi.spyOn(rendererErrorUtils, 'reloadRenderer').mockImplementation(reload)
    setUp()
    const fixture = TestBed.createComponent(AppComponent)
    const element = fixture.nativeElement as HTMLElement
    await vi.waitFor(() =>
      expect(element.querySelector('[data-testid="fp-studio-app"]')).not.toBeNull()
    )

    dispatchRejection('非同期エラー')
    await fixture.whenStable()

    const fallback = element.querySelector('[data-testid="renderer-error-fallback"]')
    expect(fallback?.textContent).toContain('画面の表示中にエラーが発生しました。')
    expect(fallback?.textContent).toContain('非同期エラー')
    expect(element.querySelector('[data-testid="fp-studio-app"]')).toBeNull()

    fallback?.querySelector('button')?.click()

    expect(reload).toHaveBeenCalledExactlyOnceWith()
  })
})

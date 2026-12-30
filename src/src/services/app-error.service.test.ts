import { ErrorHandler, effect, signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { clearMocks, mockIPC } from '@tauri-apps/api/mocks'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AppComponent } from '../app/app.component'
import { appConfig } from '../app/app.config'
import { DEFAULT_STUDIO_SETTINGS } from '../domain/fp'
import * as rendererErrorUtils from '../rendererErrorUtils'
import { AppErrorHandler, AppErrorService } from './app-error.service'
import { AppStateService } from './app-state.service'

function setUp(): AppErrorService {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  // 描画中の例外をテストへ投げ直さず、実行時と同じく ErrorHandler に渡す。
  TestBed.configureTestingModule({
    providers: appConfig.providers,
    rethrowApplicationErrors: false
  })
  return TestBed.inject(AppErrorService)
}

async function nextTask(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve))
}

function dispatchRejection(reason: unknown): void {
  const event = new Event('unhandledrejection')
  Object.defineProperty(event, 'reason', { value: reason })
  window.dispatchEvent(event)
}

afterEach(async () => {
  TestBed.resetTestingModule()
  await nextTask()
  clearMocks()
  vi.restoreAllMocks()
})

describe('想定外のエラーの集約', () => {
  it('Angular の ErrorHandler に届いたエラーを保持してコンソールに出力する', async () => {
    const errors = setUp()
    const handler = TestBed.inject(ErrorHandler)
    expect(handler).toBeInstanceOf(AppErrorHandler)
    expect(errors.fatalError()).toBeNull()

    handler.handleError(new Error('描画に失敗しました'))
    await nextTask()

    expect(errors.fatalError()).toStrictEqual(new Error('描画に失敗しました'))
    expect(console.error).toHaveBeenCalledWith('Renderer crashed.', new Error('描画に失敗しました'))
  })

  it('unhandledrejection の理由を保持する', async () => {
    const errors = setUp()

    dispatchRejection('非同期エラー')
    await nextTask()

    expect(errors.fatalError()).toStrictEqual(new Error('非同期エラー'))
  })

  it('window の error イベントのエラーを保持する', async () => {
    const errors = setUp()

    window.dispatchEvent(new ErrorEvent('error', { error: new Error('実行時エラー') }))
    await nextTask()

    expect(errors.fatalError()).toStrictEqual(new Error('実行時エラー'))
  })

  it('エラーを持たない error イベントは無視する', async () => {
    const errors = setUp()

    window.dispatchEvent(new ErrorEvent('error', { message: 'ResizeObserver loop' }))
    await nextTask()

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

async function renderApp(settings: unknown = DEFAULT_STUDIO_SETTINGS): Promise<HTMLElement> {
  mockIPC(
    (command) => {
      if (command === 'list_projects') return []
      if (command === 'get_settings') return settings
      return { status: 'idle' }
    },
    { shouldMockEvents: true }
  )
  setUp()
  const element = TestBed.createComponent(AppComponent).nativeElement as HTMLElement
  await vi.waitFor(() =>
    expect(element.querySelector('[data-testid="fp-studio-app"]')).not.toBeNull()
  )
  return element
}

async function waitForFallback(element: HTMLElement): Promise<HTMLElement> {
  return vi.waitFor(() => {
    const fallback = element.querySelector<HTMLElement>('[data-testid="renderer-error-fallback"]')
    expect(fallback).not.toBeNull()
    return fallback!
  })
}

describe('復旧画面', () => {
  it('エラー内容を表示し、再読み込みボタンで画面を読み直す', async () => {
    const reload = vi.fn()
    vi.spyOn(rendererErrorUtils, 'reloadRenderer').mockImplementation(reload)
    const element = await renderApp()

    dispatchRejection('非同期エラー')

    const fallback = await waitForFallback(element)
    expect(fallback.textContent).toContain('画面の表示中にエラーが発生しました。')
    expect(fallback.textContent).toContain('非同期エラー')
    expect(element.querySelector('[data-testid="fp-studio-app"]')).toBeNull()

    fallback.querySelector('button')?.click()

    expect(reload).toHaveBeenCalledExactlyOnceWith()
  })

  // 描画の途中で更新したシグナルは再描画につながらないため、非同期のエラーとは別に確かめる。
  it('テンプレートの描画中に例外が起きても切り替わる', async () => {
    const element = await renderApp({ ...DEFAULT_STUDIO_SETTINGS, weightTable: null })

    TestBed.inject(AppStateService).view.set('settings')

    const fallback = await waitForFallback(element)
    expect(fallback.textContent).toContain('Cannot read properties of null')
  })

  it('effect の中で例外が起きても切り替わる', async () => {
    const element = await renderApp()
    const isBroken = signal(false)
    TestBed.runInInjectionContext(() =>
      effect(() => {
        if (isBroken()) throw new Error('effect の失敗')
      })
    )

    isBroken.set(true)

    const fallback = await waitForFallback(element)
    expect(fallback.textContent).toContain('effect の失敗')
  })
})

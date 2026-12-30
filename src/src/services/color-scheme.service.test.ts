import { TestBed } from '@angular/core/testing'
import { webDarkTheme, webLightTheme } from '@neko3cs/ngx-fluentui-angular/theme'
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest'

import { ColorSchemeService } from './color-scheme.service'

type Listener = (event: { matches: boolean }) => void

interface ColorSchemeStub {
  query: { addEventListener: Mock; removeEventListener: Mock }
  matchMedia: Mock
  change: (matches: boolean) => void
}

function stubColorScheme(isDark: boolean): ColorSchemeStub {
  let listener: Listener | undefined
  const query = {
    matches: isDark,
    addEventListener: vi.fn((_: string, added: Listener) => {
      listener = added
    }),
    removeEventListener: vi.fn()
  }
  const matchMedia = vi.fn(() => query)
  vi.stubGlobal('matchMedia', matchMedia)
  return { query, matchMedia, change: (matches: boolean) => listener?.({ matches }) }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('OS の配色への追従', () => {
  it.each([
    [false, webLightTheme],
    [true, webDarkTheme]
  ])('OS がダーク=%s で起動すると対応するテーマを使う', (isDark, theme) => {
    const { matchMedia } = stubColorScheme(isDark)

    const service = TestBed.inject(ColorSchemeService)

    expect(matchMedia).toHaveBeenCalledWith('(prefers-color-scheme: dark)')
    expect(service.theme()).toBe(theme)
  })

  it('起動後の配色の変更に追従し、破棄すると購読をやめる', () => {
    const { query, change } = stubColorScheme(false)
    const service = TestBed.inject(ColorSchemeService)

    change(true)
    expect(service.theme()).toBe(webDarkTheme)
    change(false)
    expect(service.theme()).toBe(webLightTheme)

    TestBed.resetTestingModule()

    const added = query.addEventListener.mock.calls[0]
    expect(query.removeEventListener).toHaveBeenCalledExactlyOnceWith('change', added?.[1])
  })

  it('matchMedia がない環境ではライトテーマを使う', () => {
    vi.stubGlobal('matchMedia', undefined)

    expect(TestBed.inject(ColorSchemeService).theme()).toBe(webLightTheme)
  })
})

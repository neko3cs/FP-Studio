import '@angular/compiler'

import { getTestBed } from '@angular/core/testing'
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing'
import { afterEach } from 'vitest'

getTestBed().initTestEnvironment(BrowserTestingModule, platformBrowserTesting())

// 各テスト後にコンポーネントを破棄し、testid の重複（DOM 累積）を防ぐ。
afterEach(() => {
  getTestBed().resetTestingModule()
})

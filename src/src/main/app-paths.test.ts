import { existsSync, mkdtempSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'

import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  STUDIO_APP_DIRECTORY_NAME,
  STUDIO_DATABASE_FILE_NAME,
  ensureStudioAppDirectory,
  getDatabaseFilePath,
  getStudioAppDirectory,
  resolveStudioAppDataPath
} from './app-paths'

describe('データ格納先のパス解決', () => {
  describe('GUI と CLI の格納先指定', () => {
    afterEach(() => vi.unstubAllEnvs())

    it.each([undefined, ''])('環境変数が %s のときは既定のパスを返す', (configured) => {
      const defaultPath = join(tmpdir(), 'default-appdata')
      vi.stubEnv('FP_STUDIO_APP_DATA_PATH', configured)

      expect(resolveStudioAppDataPath(defaultPath)).toBe(defaultPath)
    })

    it('環境変数の絶対パスを優先する', () => {
      const configured = join(tmpdir(), 'custom-appdata')
      vi.stubEnv('FP_STUDIO_APP_DATA_PATH', configured)

      expect(resolveStudioAppDataPath(join(tmpdir(), 'default-appdata'))).toBe(configured)
    })

    it('カレントディレクトリに依存する相対パスを拒否する', () => {
      vi.stubEnv('FP_STUDIO_APP_DATA_PATH', join('relative', 'appdata'))

      expect(() => resolveStudioAppDataPath(tmpdir())).toThrow(
        'FP_STUDIO_APP_DATA_PATH は絶対パスで指定してください。'
      )
    })
  })

  describe('アプリ保存先の組み立てと作成', () => {
    it('アプリ保存先のパスを組み立てる', () => {
      expect(getStudioAppDirectory('/tmp/appdata')).toBe(join('/tmp/appdata', 'FP Studio'))
      expect(STUDIO_APP_DIRECTORY_NAME).toBe('FP Studio')
      expect(STUDIO_DATABASE_FILE_NAME).toBe('FP Studio.db')
    })

    it('FP Studio 用の保存先を作成する', () => {
      const appDataPath = mkdtempSync(join(tmpdir(), 'fp-studio-appdata-'))
      const directory = ensureStudioAppDirectory(appDataPath)

      expect(directory).toBe(join(appDataPath, 'FP Studio'))
      expect(existsSync(directory)).toBe(true)
    })

    it('ネストした appDataPath でも再帰的かつ冪等に保存先を作成する', () => {
      const root = mkdtempSync(join(tmpdir(), 'fp-studio-nested-'))
      const appDataPath = join(root, 'nested', 'appdata')

      const first = ensureStudioAppDirectory(appDataPath)
      const second = ensureStudioAppDirectory(appDataPath)

      expect(first).toBe(join(appDataPath, 'FP Studio'))
      expect(second).toBe(first)
      expect(existsSync(first)).toBe(true)
    })
  })

  describe('DB ファイルパスの組み立て', () => {
    it('DB ファイル名に FP Studio.db を使う', () => {
      const appDataPath = mkdtempSync(join(tmpdir(), 'fp-studio-db-'))

      expect(getDatabaseFilePath(appDataPath)).toBe(join(appDataPath, 'FP Studio', 'FP Studio.db'))
    })
  })
})

import { EventEmitter } from 'events'

import type { BrowserWindow } from 'electron'
import { describe, expect, it, vi } from 'vitest'

import { UPDATE_EVENTS } from '@shared/ipc'

vi.mock('electron', () => ({
  BrowserWindow: {
    getAllWindows: vi.fn(() => [])
  },
  shell: {
    openExternal: vi.fn(() => Promise.resolve())
  }
}))

vi.mock('electron-updater', () => ({
  autoUpdater: {
    autoDownload: true,
    on: vi.fn(),
    checkForUpdates: vi.fn(() => Promise.resolve(null)),
    quitAndInstall: vi.fn()
  }
}))

import { UpdateManager } from './update-manager'

class FakeAutoUpdater extends EventEmitter {
  public autoDownload = true
  public checkForUpdates = vi.fn(() => Promise.resolve(null))
  public quitAndInstall = vi.fn()
}

function createFakeWindow(destroyed = false): {
  window: BrowserWindow
  send: ReturnType<typeof vi.fn>
} {
  const send = vi.fn()
  const window = {
    webContents: {
      isDestroyed: () => destroyed,
      send
    }
  } as unknown as BrowserWindow

  return { window, send }
}

describe('UpdateManager', () => {
  describe('macOS（未署名ビルドの手動更新）', () => {
    it('初期化時に autoDownload を無効にする', () => {
      const updater = new FakeAutoUpdater()

      new UpdateManager({
        updater: updater as never,
        platform: 'darwin',
        openExternal: vi.fn(() => Promise.resolve()),
        getAllWindows: () => []
      })

      expect(updater.autoDownload).toBe(false)
    })

    it('新しいバージョンが見つかると自動ダウンロードせず manual 状態になる', () => {
      const updater = new FakeAutoUpdater()
      const { window, send } = createFakeWindow()
      const manager = new UpdateManager({
        updater: updater as never,
        platform: 'darwin',
        openExternal: vi.fn(() => Promise.resolve()),
        getAllWindows: () => [window]
      })

      updater.emit('update-available', {
        version: '0.4.0',
        releaseNotes: '不具合を修正しました。'
      })

      expect(manager.getState()).toEqual({
        status: 'manual',
        version: '0.4.0',
        releaseNotes: '不具合を修正しました。',
        message:
          'バージョン 0.4.0 が利用可能です。macOS 版はリリースページから手動でダウンロードしてください。'
      })
      expect(send).toHaveBeenCalledWith(UPDATE_EVENTS.stateChanged, manager.getState())
    })

    it('openReleasePage で検出済みバージョンの GitHub Releases ページを開く', async () => {
      const updater = new FakeAutoUpdater()
      const openExternal = vi.fn(() => Promise.resolve())
      const manager = new UpdateManager({
        updater: updater as never,
        platform: 'darwin',
        openExternal,
        getAllWindows: () => []
      })

      updater.emit('update-available', { version: '0.4.0' })
      await manager.openReleasePage()

      expect(openExternal).toHaveBeenCalledWith(
        'https://github.com/neko3cs/FP-Studio/releases/tag/release-0.4.0'
      )
    })

    it('バージョン未取得のまま openReleasePage を呼ぶと latest リリースページを開く', async () => {
      const updater = new FakeAutoUpdater()
      const openExternal = vi.fn(() => Promise.resolve())
      const manager = new UpdateManager({
        updater: updater as never,
        platform: 'darwin',
        openExternal,
        getAllWindows: () => []
      })

      await manager.openReleasePage()

      expect(openExternal).toHaveBeenCalledWith(
        'https://github.com/neko3cs/FP-Studio/releases/latest'
      )
    })
  })

  describe('Windows / Linux（自動更新対応 OS）', () => {
    it('初期化時に autoDownload を変更しない', () => {
      const updater = new FakeAutoUpdater()

      new UpdateManager({
        updater: updater as never,
        platform: 'win32',
        openExternal: vi.fn(() => Promise.resolve()),
        getAllWindows: () => []
      })

      expect(updater.autoDownload).toBe(true)
    })

    it('新しいバージョンが見つかると available 状態になりダウンロード完了で ready になる', () => {
      const updater = new FakeAutoUpdater()
      const manager = new UpdateManager({
        updater: updater as never,
        platform: 'win32',
        openExternal: vi.fn(() => Promise.resolve()),
        getAllWindows: () => []
      })

      updater.emit('checking-for-update')
      expect(manager.getState().status).toBe('checking')

      updater.emit('update-available', {
        version: '0.4.0',
        releaseNotes: ['ノート1', { note: 'ノート2' }]
      })
      expect(manager.getState()).toEqual({
        status: 'available',
        version: '0.4.0',
        releaseNotes: 'ノート1\n{"note":"ノート2"}',
        message: 'バージョン 0.4.0 をダウンロードしています…'
      })

      updater.emit('download-progress', { percent: 120, transferred: 100, total: 100 })
      expect(manager.getState()).toEqual({
        status: 'downloading',
        message: '100% ダウンロード完了',
        progress: { percent: 100, transferred: 100, total: 100 }
      })

      updater.emit('update-downloaded', { version: '0.4.0' })
      expect(manager.getState()).toEqual({
        status: 'ready',
        version: '0.4.0',
        releaseNotes: undefined,
        message: 'バージョン 0.4.0 のインストール準備ができました。'
      })

      manager.installUpdate()
      expect(updater.quitAndInstall).toHaveBeenCalledTimes(1)
    })

    it('最新版の場合は idle 状態に戻る', () => {
      const updater = new FakeAutoUpdater()
      const manager = new UpdateManager({
        updater: updater as never,
        platform: 'win32',
        openExternal: vi.fn(() => Promise.resolve()),
        getAllWindows: () => []
      })

      updater.emit('update-not-available')
      expect(manager.getState()).toEqual({
        status: 'idle',
        message: '最新版です。'
      })
    })
  })

  describe('エラーとウィンドウ通知', () => {
    it('ready 以外で installUpdate を呼ぶと error 状態になりインストールしない', () => {
      const updater = new FakeAutoUpdater()
      const manager = new UpdateManager({
        updater: updater as never,
        platform: 'win32',
        openExternal: vi.fn(() => Promise.resolve()),
        getAllWindows: () => []
      })

      manager.installUpdate()

      expect(updater.quitAndInstall).not.toHaveBeenCalled()
      expect(manager.getState()).toEqual({
        status: 'error',
        message: 'アップデートはまだダウンロードされていません。'
      })
    })

    it('checkForUpdates が失敗すると error 状態になる', async () => {
      const updater = new FakeAutoUpdater()
      updater.checkForUpdates.mockRejectedValueOnce(new Error('ネットワークエラー'))
      const manager = new UpdateManager({
        updater: updater as never,
        platform: 'win32',
        openExternal: vi.fn(() => Promise.resolve()),
        getAllWindows: () => []
      })

      await manager.checkForUpdates()

      expect(manager.getState()).toEqual({
        status: 'error',
        message: 'ネットワークエラー'
      })
    })

    it('autoUpdater の error イベントで error 状態になる', () => {
      const updater = new FakeAutoUpdater()
      const manager = new UpdateManager({
        updater: updater as never,
        platform: 'win32',
        openExternal: vi.fn(() => Promise.resolve()),
        getAllWindows: () => []
      })

      updater.emit('error', new Error('検証失敗'))

      expect(manager.getState()).toEqual({
        status: 'error',
        message: '検証失敗'
      })
    })

    it('破棄済みウィンドウには通知を送らない', () => {
      const updater = new FakeAutoUpdater()
      const destroyed = createFakeWindow(true)
      const active = createFakeWindow(false)
      const manager = new UpdateManager({
        updater: updater as never,
        platform: 'win32',
        openExternal: vi.fn(() => Promise.resolve()),
        getAllWindows: () => [destroyed.window, active.window]
      })

      manager.sendStateToWindow(destroyed.window)
      manager.sendStateToWindow(active.window)

      expect(destroyed.send).not.toHaveBeenCalled()
      expect(active.send).toHaveBeenCalledWith(UPDATE_EVENTS.stateChanged, manager.getState())
    })
  })
})

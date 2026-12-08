import { BrowserWindow, shell } from 'electron'
import { autoUpdater } from 'electron-updater'

import { UPDATE_EVENTS, type UpdateState } from '@shared/ipc'

const RELEASES_BASE_URL = 'https://github.com/neko3cs/FP-Studio/releases'
// electron-builder.yml の publish.tagNamePrefix と一致させる
const RELEASE_TAG_PREFIX = 'release-'

const initialState: UpdateState = {
  status: 'idle',
  message: 'アップデートが利用可能かどうか確認できます。'
}

type AutoUpdaterLike = Pick<
  typeof autoUpdater,
  'autoDownload' | 'on' | 'checkForUpdates' | 'quitAndInstall'
>

export interface UpdateManagerDependencies {
  updater?: AutoUpdaterLike
  platform?: NodeJS.Platform
  openExternal?: (url: string) => Promise<void>
  getAllWindows?: () => BrowserWindow[]
}

function normalizeReleaseNotes(releaseNotes: unknown): string | undefined {
  if (typeof releaseNotes === 'string') {
    return releaseNotes
  }

  if (Array.isArray(releaseNotes)) {
    return releaseNotes
      .map((note) => (typeof note === 'string' ? note : JSON.stringify(note)))
      .join('\n')
  }

  return undefined
}

export class UpdateManager {
  private state: UpdateState = initialState
  private readonly updater: AutoUpdaterLike
  private readonly platform: NodeJS.Platform
  private readonly openExternal: (url: string) => Promise<void>
  private readonly getAllWindows: () => BrowserWindow[]

  constructor(deps: UpdateManagerDependencies = {}) {
    this.updater = deps.updater ?? autoUpdater
    this.platform = deps.platform ?? process.platform
    this.openExternal = deps.openExternal ?? ((url) => shell.openExternal(url))
    this.getAllWindows = deps.getAllWindows ?? (() => BrowserWindow.getAllWindows())

    // macOS は未署名ビルドのため Squirrel.Mac による自動更新が署名検証で失敗する（ADR-009）。
    // 更新検知のみ行い、自動ダウンロードは抑止する。
    if (this.isManualUpdatePlatform()) {
      this.updater.autoDownload = false
    }

    this.installAutoUpdaterHandlers()
  }

  private isManualUpdatePlatform(): boolean {
    return this.platform === 'darwin'
  }

  private installAutoUpdaterHandlers(): void {
    this.updater.on('checking-for-update', () => {
      this.setState({
        status: 'checking',
        message: 'アップデートを確認しています…'
      })
    })

    this.updater.on('update-available', (info) => {
      if (this.isManualUpdatePlatform()) {
        this.setState({
          status: 'manual',
          version: info.version,
          releaseNotes: normalizeReleaseNotes(info.releaseNotes),
          message: `バージョン ${info.version} が利用可能です。macOS 版はリリースページから手動でダウンロードしてください。`
        })
        return
      }

      this.setState({
        status: 'available',
        version: info.version,
        releaseNotes: normalizeReleaseNotes(info.releaseNotes),
        message: `バージョン ${info.version} をダウンロードしています…`
      })
    })

    this.updater.on('update-not-available', () => {
      this.setState({
        status: 'idle',
        message: '最新版です。'
      })
    })

    this.updater.on('download-progress', (progress) => {
      const percentValue = Number(progress.percent ?? 0)
      const clampedPercent = Math.min(100, Number(percentValue.toFixed(1)))

      this.setState({
        status: 'downloading',
        message: `${clampedPercent}% ダウンロード完了`,
        progress: {
          percent: clampedPercent,
          transferred: progress.transferred,
          total: progress.total
        }
      })
    })

    this.updater.on('update-downloaded', (info) => {
      this.setState({
        status: 'ready',
        version: info.version,
        releaseNotes: normalizeReleaseNotes(info.releaseNotes),
        message: `バージョン ${info.version} のインストール準備ができました。`
      })
    })

    this.updater.on('error', (error) => {
      this.setState({
        status: 'error',
        message: error?.message ?? 'アップデートの確認に失敗しました。'
      })
    })
  }

  private broadcastState(): void {
    const windows = this.getAllWindows()
    for (const window of windows) {
      if (window.webContents.isDestroyed()) {
        continue
      }
      window.webContents.send(UPDATE_EVENTS.stateChanged, this.state)
    }
  }

  private setState(state: UpdateState): void {
    this.state = state
    this.broadcastState()
  }

  public getState(): UpdateState {
    return this.state
  }

  public async checkForUpdates(): Promise<void> {
    try {
      await this.updater.checkForUpdates()
    } catch (error) {
      this.setState({
        status: 'error',
        message:
          error instanceof Error ? error.message : 'アップデートの確認でエラーが発生しました。'
      })
    }
  }

  public installUpdate(): void {
    if (this.state.status !== 'ready') {
      this.setState({
        status: 'error',
        message: 'アップデートはまだダウンロードされていません。'
      })
      return
    }

    this.updater.quitAndInstall()
  }

  public async openReleasePage(): Promise<void> {
    const url = this.state.version
      ? `${RELEASES_BASE_URL}/tag/${RELEASE_TAG_PREFIX}${encodeURIComponent(this.state.version)}`
      : `${RELEASES_BASE_URL}/latest`

    await this.openExternal(url)
  }

  public sendStateToWindow(window: BrowserWindow): void {
    if (window.webContents.isDestroyed()) {
      return
    }

    window.webContents.send(UPDATE_EVENTS.stateChanged, this.state)
  }
}

export const studioUpdateManager = new UpdateManager()

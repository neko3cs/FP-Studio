import '../../../test/setup'
import { FluentProvider, webLightTheme } from '@fluentui/react-components'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { UpdateState } from '@shared/ipc'

import UpdateStatusCard from './UpdateStatusCard'

function renderCard(
  state: UpdateState,
  handlers: { onCheckForUpdates?: () => void; onInstallUpdate?: () => void } = {}
): void {
  render(
    <FluentProvider theme={webLightTheme}>
      <UpdateStatusCard
        state={state}
        onCheckForUpdates={handlers.onCheckForUpdates ?? (() => undefined)}
        onInstallUpdate={handlers.onInstallUpdate ?? (() => undefined)}
      />
    </FluentProvider>
  )
}

function getButton(name: string): HTMLButtonElement {
  return screen.getByRole('button', { name }) as HTMLButtonElement
}

// specification.md「アップデート状態」の表（通知カードを表示する状態の行）
describe('アップデート通知カード', () => {
  describe('状態ごとのボタン操作可否', () => {
    it.each([
      ['checking', false, false],
      ['available', false, false],
      ['downloading', false, false],
      ['ready', false, true],
      ['error', true, false]
    ] as const)(
      '状態が %s のとき「更新を確認」を押せる=%s、「今すぐインストール」を押せる=%s',
      (status, canCheck, canInstall) => {
        renderCard({ status, message: '状態' })

        expect(getButton('更新を確認').disabled).toBe(!canCheck)
        expect(getButton('今すぐインストール').disabled).toBe(!canInstall)
      }
    )

    it('error のとき「更新を確認」を押すと再確認を要求する', () => {
      const onCheckForUpdates = vi.fn()
      renderCard({ status: 'error', message: '確認に失敗しました。' }, { onCheckForUpdates })

      fireEvent.click(getButton('更新を確認'))

      expect(onCheckForUpdates).toHaveBeenCalledTimes(1)
    })

    it('ready のとき「今すぐインストール」を押すとインストールを要求する', () => {
      const onInstallUpdate = vi.fn()
      renderCard({ status: 'ready', version: '1.2.0', message: '準備完了' }, { onInstallUpdate })

      fireEvent.click(getButton('今すぐインストール'))

      expect(onInstallUpdate).toHaveBeenCalledTimes(1)
    })
  })

  describe('状態ごとの表示内容', () => {
    it('バージョンとリリースノートがあるときは表示する', () => {
      renderCard({
        status: 'available',
        version: '1.2.0',
        message: '新しいバージョンがあります。',
        releaseNotes: '不具合を修正しました。'
      })

      expect(screen.getByText('1.2.0')).toBeTruthy()
      expect(screen.getByText('新しいバージョンがあります。')).toBeTruthy()
      expect(screen.getByText('不具合を修正しました。')).toBeTruthy()
    })

    it('ダウンロード進捗があるときは進捗バーを表示する', () => {
      const { container } = render(
        <FluentProvider theme={webLightTheme}>
          <UpdateStatusCard
            state={{
              status: 'downloading',
              message: 'ダウンロード中',
              progress: { percent: 45, transferred: 450, total: 1000 }
            }}
            onCheckForUpdates={() => undefined}
            onInstallUpdate={() => undefined}
          />
        </FluentProvider>
      )

      const progressBar = container.querySelector(
        '[aria-hidden="true"] > div'
      ) as HTMLElement | null
      expect(progressBar?.style.width).toBe('45%')
    })

    it('メッセージが未指定のときは既定の読み込み文言を表示する', () => {
      renderCard({ status: 'checking' })

      expect(screen.getByText('状態を読み込んでいます…')).toBeTruthy()
    })
  })
})

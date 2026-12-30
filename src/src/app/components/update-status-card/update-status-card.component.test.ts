import { TestBed, type ComponentFixture } from '@angular/core/testing'
import { describe, expect, it, vi } from 'vitest'

import type { UpdateState } from '../../../domain/update'
import { buttonByText } from '../test-helpers'
import { UpdateStatusCardComponent } from './update-status-card.component'

async function render(state: UpdateState): Promise<ComponentFixture<UpdateStatusCardComponent>> {
  const fixture = TestBed.createComponent(UpdateStatusCardComponent)
  fixture.componentRef.setInput('state', state)
  await fixture.whenStable()
  return fixture
}

function text(fixture: ComponentFixture<unknown>): string {
  return (fixture.nativeElement as HTMLElement).textContent ?? ''
}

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
      async (status, canCheck, canInstall) => {
        const fixture = await render({ status, message: '状態' })

        expect(buttonByText(fixture, '更新を確認')?.disabled).toBe(!canCheck)
        expect(buttonByText(fixture, '今すぐインストール')?.disabled).toBe(!canInstall)
      }
    )

    it.each([
      ['error', '更新を確認', 'checkForUpdates'],
      ['ready', '今すぐインストール', 'installUpdate'],
      ['manual', 'ダウンロードページを開く', 'openReleasePage']
    ] as const)('%s のとき「%s」を押すと操作を要求する', async (status, label, output) => {
      const fixture = await render({ status })
      const listener = vi.fn()
      fixture.componentInstance[output].subscribe(listener)

      buttonByText(fixture, label)?.click()

      expect(listener).toHaveBeenCalledTimes(1)
    })

    it('manual のときはインストールの代わりにダウンロードページを案内する', async () => {
      const fixture = await render({ status: 'manual', version: '1.2.0' })

      expect(buttonByText(fixture, '更新を確認')?.disabled).toBe(true)
      expect(buttonByText(fixture, '今すぐインストール')).toBeUndefined()
      expect(buttonByText(fixture, 'ダウンロードページを開く')?.disabled).toBe(false)
    })
  })

  describe('状態ごとの表示内容', () => {
    it('更新先のバージョンと状態を表示し、リリースノート本文は表示しない', async () => {
      const state = {
        status: 'ready' as const,
        version: '1.2.0',
        message: 'バージョン 1.2.0 のインストール準備ができました。',
        releaseNotes: '更新内容の本文'
      }

      const fixture = await render(state)

      expect(text(fixture)).toContain('1.2.0')
      expect(text(fixture)).toContain(state.message)
      expect(text(fixture)).not.toContain(state.releaseNotes)
    })

    it('ダウンロード進捗があるときだけ進捗バーを表示する', async () => {
      const fixture = await render({ status: 'downloading' })
      const element = fixture.nativeElement as HTMLElement
      expect(element.querySelector('[aria-hidden="true"]')).toBeNull()

      fixture.componentRef.setInput('state', {
        status: 'downloading',
        progress: { percent: 45, transferred: 450, total: 1000 }
      })
      await fixture.whenStable()

      expect(element.querySelector<HTMLElement>('[aria-hidden="true"] > div')?.style.width).toBe(
        '45%'
      )
    })

    it('メッセージがないときは読込中の文言を表示し、バージョンは表示しない', async () => {
      const fixture = await render({ status: 'checking' })

      expect(text(fixture)).toContain('状態を読み込んでいます…')
      expect((fixture.nativeElement as HTMLElement).querySelector('fui-badge')).toBeNull()
    })
  })
})

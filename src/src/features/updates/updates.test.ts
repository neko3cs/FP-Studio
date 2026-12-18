import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { UpdateState } from '../../commands/update'
import { Studio } from '../../studio'
import { Updates } from './updates'

afterEach(() => {
  TestBed.resetTestingModule()
})

describe('Updates', () => {
  it('idle 状態ではカードを表示せず、状態に応じたボタンと進捗バーを切り替える', async () => {
    const updateState = signal<UpdateState>({ status: 'idle' })
    const update = vi.fn().mockResolvedValue(undefined)

    TestBed.configureTestingModule({
      providers: [{ provide: Studio, useValue: { updateState, update } }]
    })

    const fixture = TestBed.createComponent(Updates)
    await fixture.whenStable()
    const root: HTMLElement = fixture.nativeElement

    expect(root.querySelector('.updates')).toBeNull()

    for (const status of [
      'checking',
      'available',
      'downloading',
      'error',
      'ready',
      'manual'
    ] as const) {
      updateState.set({
        status,
        version: '1.0.0',
        progress: { percent: 50, total: 2, transferred: 1 }
      })
      await fixture.whenStable()

      const card = root.querySelector('.updates') as HTMLElement
      expect(card.textContent).toContain('1.0.0')
      expect(card.textContent).toContain('状態を読み込んでいます…')
      expect(card.querySelector('mat-progress-bar')).not.toBeNull()

      const [checkButton, actionButton] = card.querySelectorAll<HTMLButtonElement>('button')
      expect(checkButton.disabled).toBe(status !== 'error')
      expect(actionButton.disabled).toBe(!['manual', 'ready'].includes(status))
      expect(actionButton.textContent).toContain(
        status === 'manual' ? 'ダウンロードページを開く' : '今すぐインストール'
      )

      if (!checkButton.disabled) checkButton.click()
      if (!actionButton.disabled) actionButton.click()
    }

    expect(update).toHaveBeenCalledWith('checkForUpdates')
    expect(update).toHaveBeenCalledWith('installUpdate')
    expect(update).toHaveBeenCalledWith('openReleasePage')
  })
})

import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_STUDIO_SETTINGS } from '../../domain/fp'
import { ProductivityForm } from '../../productivity-form'
import { Studio } from '../../studio'
import { Settings } from './settings'

afterEach(() => {
  TestBed.resetTestingModule()
})

describe('Settings', () => {
  it('読み取り専用の難易度ルール表・重み表と、デフォルト生産性入力欄のみを表示する', async () => {
    const busy = signal(false)
    const defaults = new ProductivityForm(1.25)
    const saveDefault = vi.fn().mockResolvedValue(true)

    TestBed.configureTestingModule({
      providers: [
        {
          provide: Studio,
          useValue: {
            settings: signal(DEFAULT_STUDIO_SETTINGS),
            defaults,
            busy,
            saveDefault
          }
        }
      ]
    })

    const fixture = TestBed.createComponent(Settings)
    await fixture.whenStable()
    const root: HTMLElement = fixture.nativeElement

    expect(root.querySelectorAll('table')).toHaveLength(2)
    expect(root.querySelectorAll('input')).toHaveLength(1)

    const input = root.querySelector(
      '[data-testid="default-productivity-input"]'
    ) as HTMLInputElement
    const saveButton = root.querySelector(
      '[data-testid="default-productivity-save-button"]'
    ) as HTMLButtonElement

    expect(saveButton.disabled).toBe(true)

    input.value = '1.50'
    input.dispatchEvent(new Event('input'))
    await fixture.whenStable()

    expect(saveButton.disabled).toBe(false)
    saveButton.click()
    expect(saveDefault).toHaveBeenCalledTimes(1)

    busy.set(true)
    await fixture.whenStable()
    expect(input.disabled).toBe(true)
    expect(saveButton.disabled).toBe(true)
  })
})

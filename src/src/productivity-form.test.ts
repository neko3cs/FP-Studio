import { describe, expect, it } from 'vitest'
import { ProductivityForm } from './productivity-form'

describe('ProductivityForm', () => {
  it('未保存の値を同期時に保持する', () => {
    const f = new ProductivityForm(1)
    expect(f.value()).toBe('1.00')

    f.sync(2)
    expect(f.value()).toBe('2.00')

    for (const v of ['', '0', '-1', 'Infinity', 'xyz', '2.00']) {
      f.value.set(v)
      expect(f.canSubmit()).toBe(false)
    }

    f.value.set('3.5')
    f.sync(4)
    expect(f.value()).toBe('3.5')
    expect(f.canSubmit()).toBe(true)

    f.reset(4)
    expect(f.value()).toBe('4.00')
    expect(f.canSubmit()).toBe(false)
  })
})

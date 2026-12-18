import { describe, expect, it } from 'vitest'
import { DEFAULT_STUDIO_SETTINGS } from '../../domain/fp'
import { EntryForm } from './entry-form'

describe('EntryForm', () => {
  it('有効な入力だけを保存し、設定の重みでプレビューする', () => {
    const f = new EntryForm(() => ({
      ...DEFAULT_STUDIO_SETTINGS,
      weightTable: { ...DEFAULT_STUDIO_SETTINGS.weightTable, EI: { Low: 99, Average: 4, High: 6 } }
    }))

    expect(f.preview()?.functionPoints).toBe(99)
    expect(f.canSubmit()).toBe(false)

    f.name.set('  A ')
    expect(f.canSubmit()).toBe(true)

    for (const det of ['0', '1.2', '-1', 'x']) {
      f.det.set(det)
      expect(f.preview()).toBeNull()
      expect(f.canSubmit()).toBe(false)
    }

    f.det.set('1')
    for (const ref of ['-1', '0.2', 'x']) {
      f.reference.set(ref)
      expect(f.preview()).toBeNull()
    }

    f.reference.set('0')
    expect(f.canSubmit()).toBe(true)

    f.type.set('ILF')
    expect(f.label()).toBe('RET')

    f.edit({ id: 'e', name: '修正', det: 7, referenceCount: 3, functionType: 'EO', note: 'n' })
    expect(f.input('p')).toEqual({
      projectId: 'p',
      name: '修正',
      functionType: 'EO',
      det: 7,
      referenceCount: 3,
      note: 'n'
    })
    expect(f.editing()).toBe('e')

    f.reset()
    expect(f.editing()).toBeNull()
    expect(f.input('p')).toEqual({
      projectId: 'p',
      name: '',
      functionType: 'EI',
      det: 4,
      referenceCount: 1,
      note: ''
    })
    expect(f.label()).toBe('FTR')
  })
})

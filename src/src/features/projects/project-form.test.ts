import { describe, expect, it } from 'vitest'
import { ProjectForm } from './project-form'

describe('ProjectForm', () => {
  it('空白だけの名前を拒否する', () => {
    const f = new ProjectForm()
    f.name.set('  ')
    expect(f.canSubmit()).toBe(false)

    f.name.set('a')
    expect(f.canSubmit()).toBe(true)
  })
})

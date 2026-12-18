import { computed, signal } from '@angular/core'
import {
  analyzeFunctionPoint,
  getReferenceLabel,
  type CreateFunctionEntryInput,
  type FunctionEntry,
  type FunctionType,
  type StudioSettings
} from './domain/fp'

export class ProjectForm {
  readonly name = signal('')
  readonly description = signal('')
  readonly canSubmit = computed(() => this.name().trim().length > 0)
}

export class ProductivityForm {
  private readonly baseline = signal('')
  readonly value = signal('')

  constructor(initial: number) {
    this.reset(initial)
  }

  readonly canSubmit = computed(() => {
    const v = Number(this.value())
    return Number.isFinite(v) && v > 0 && this.value() !== this.baseline()
  })

  reset(value: number): void {
    this.baseline.set(value.toFixed(2))
    this.value.set(this.baseline())
  }

  sync(value: number): void {
    if (this.value() === this.baseline()) this.reset(value)
    else this.baseline.set(value.toFixed(2))
  }
}

export class EntryForm {
  readonly name = signal('')
  readonly type = signal<FunctionType>('EI')
  readonly det = signal('4')
  readonly reference = signal('1')
  readonly note = signal('')
  readonly editing = signal<string | null>(null)
  readonly label = computed(() => getReferenceLabel(this.type()))

  constructor(private readonly settings: () => StudioSettings) {}

  readonly preview = computed(() => {
    const d = Number(this.det())
    const r = Number(this.reference())
    return Number.isInteger(d) && d >= 1 && Number.isInteger(r) && r >= 0
      ? analyzeFunctionPoint(this.type(), d, r, this.settings())
      : null
  })

  readonly canSubmit = computed(() => this.name().trim().length > 0 && this.preview() !== null)

  input(projectId: string): CreateFunctionEntryInput {
    return {
      projectId,
      name: this.name(),
      functionType: this.type(),
      det: Number(this.det()),
      referenceCount: Number(this.reference()),
      note: this.note()
    }
  }

  edit(
    e: Pick<FunctionEntry, 'id' | 'name' | 'functionType' | 'det' | 'referenceCount' | 'note'>
  ): void {
    this.name.set(e.name)
    this.type.set(e.functionType)
    this.det.set(String(e.det))
    this.reference.set(String(e.referenceCount))
    this.note.set(e.note)
    this.editing.set(e.id)
  }

  reset(): void {
    this.name.set('')
    this.type.set('EI')
    this.det.set('4')
    this.reference.set('1')
    this.note.set('')
    this.editing.set(null)
  }
}

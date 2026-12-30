import { computed, signal, type Signal } from '@angular/core'
import { disabled, form } from '@angular/forms/signals'

export interface ProjectValues {
  name: string
  description: string
}

const INITIAL_VALUES: ProjectValues = { name: '', description: '' }

export function isProjectNameSubmittable(name: string): boolean {
  return name.trim().length > 0
}

export class ProjectForm {
  private readonly model = signal(INITIAL_VALUES)

  readonly fields
  readonly values = this.model.asReadonly()
  readonly canSubmit = computed(() => isProjectNameSubmittable(this.model().name))

  constructor(isBusy: Signal<boolean>) {
    this.fields = form(this.model, (path) => {
      disabled(path, { when: () => isBusy() })
    })
  }

  setName(name: string): void {
    this.model.update((values) => ({ ...values, name }))
  }

  reset(): void {
    this.model.set(INITIAL_VALUES)
  }
}

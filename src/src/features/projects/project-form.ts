import { computed, signal } from '@angular/core'

export class ProjectForm {
  readonly name = signal('')
  readonly description = signal('')
  readonly canSubmit = computed(() => this.name().trim().length > 0)
}

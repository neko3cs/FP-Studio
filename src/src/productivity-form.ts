import { computed, signal } from '@angular/core'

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

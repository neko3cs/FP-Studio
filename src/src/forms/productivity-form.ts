import { computed, signal, type Signal } from '@angular/core'
import { disabled, form } from '@angular/forms/signals'

export function formatProductivity(value: number): string {
  return value.toFixed(2)
}

/** 正の数で、保存済みの値から変化しているときだけ保存できる。 */
export function isProductivitySubmittable(input: string, baseline: string): boolean {
  const value = Number(input)
  return Number.isFinite(value) && value > 0 && input !== baseline
}

export class ProductivityForm {
  private readonly model
  private readonly baseline

  readonly fields
  readonly value: Signal<string>
  readonly canSubmit: Signal<boolean>

  constructor(isBusy: Signal<boolean>, initialValue: number) {
    const formatted = formatProductivity(initialValue)
    this.model = signal({ productivity: formatted })
    this.baseline = signal(formatted)
    this.fields = form(this.model, (path) => {
      disabled(path, { when: () => isBusy() })
    })
    this.value = computed(() => this.model().productivity)
    this.canSubmit = computed(() => isProductivitySubmittable(this.value(), this.baseline()))
  }

  reset(value: number): void {
    const formatted = formatProductivity(value)
    this.model.set({ productivity: formatted })
    this.baseline.set(formatted)
  }

  /** 外部で保存値が変わったとき、未編集の入力だけを追従させる。 */
  sync(value: number): void {
    const formatted = formatProductivity(value)
    if (this.value() === this.baseline()) {
      this.model.set({ productivity: formatted })
    }
    this.baseline.set(formatted)
  }
}

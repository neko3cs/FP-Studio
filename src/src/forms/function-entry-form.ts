import { computed, signal, type Signal } from '@angular/core'
import { disabled, form } from '@angular/forms/signals'

import {
  analyzeFunctionPoint,
  getReferenceLabel,
  type AnalyzeFunctionPointOptions,
  type FunctionEntry,
  type FunctionPointAnalysis,
  type FunctionType
} from '../domain/fp'

export interface FunctionEntryValues {
  name: string
  functionType: FunctionType
  det: string
  referenceCount: string
  note: string
}

export const INITIAL_FUNCTION_ENTRY_VALUES: FunctionEntryValues = {
  name: '',
  functionType: 'EI',
  det: '4',
  referenceCount: '1',
  note: ''
}

export function previewFunctionPoint(
  values: FunctionEntryValues,
  rules?: AnalyzeFunctionPointOptions
): FunctionPointAnalysis | null {
  // 空欄は Number() で 0 になるため、数値へ変換する前に除く。
  if ([values.det, values.referenceCount].some((count) => count.trim() === '')) return null

  const det = Number(values.det)
  const referenceCount = Number(values.referenceCount)

  if (!Number.isInteger(det) || det < 1) return null
  if (!Number.isInteger(referenceCount) || referenceCount < 0) return null

  return analyzeFunctionPoint(values.functionType, det, referenceCount, rules)
}

/**
 * rules には設定に保持された難易度ルールと重みを渡す。
 * 保存時と同じ値でプレビューを算出し、入力中に見えた難易度・FP と登録後の値を一致させる。
 */
export class FunctionEntryForm {
  private readonly model = signal(INITIAL_FUNCTION_ENTRY_VALUES)
  private readonly editingId = signal<string | null>(null)

  readonly fields
  readonly values = this.model.asReadonly()
  readonly editingEntryId = this.editingId.asReadonly()
  readonly isEditing = computed(() => this.editingId() !== null)
  readonly referenceLabel = computed(() => getReferenceLabel(this.model().functionType))
  readonly preview: Signal<FunctionPointAnalysis | null>
  readonly canSubmit: Signal<boolean>

  constructor(isBusy: Signal<boolean>, rules: Signal<AnalyzeFunctionPointOptions>) {
    this.fields = form(this.model, (path) => {
      disabled(path, { when: () => isBusy() })
    })
    this.preview = computed(() => previewFunctionPoint(this.model(), rules()))
    this.canSubmit = computed(() => this.model().name.trim().length > 0 && this.preview() !== null)
  }

  startEditing(entry: FunctionEntry): void {
    this.model.set({
      name: entry.name,
      functionType: entry.functionType,
      det: String(entry.det),
      referenceCount: String(entry.referenceCount),
      note: entry.note
    })
    this.editingId.set(entry.id)
  }

  reset(): void {
    this.model.set(INITIAL_FUNCTION_ENTRY_VALUES)
    this.editingId.set(null)
  }
}

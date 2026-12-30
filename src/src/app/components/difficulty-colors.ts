import type { ComplexityLevel } from '../../domain/fp'

export const DIFFICULTY_COLORS = {
  Low: 'success',
  Average: 'warning',
  High: 'danger'
} as const satisfies Record<ComplexityLevel, string>

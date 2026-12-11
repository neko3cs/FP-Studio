import { useState } from 'react'

function formatProductivity(value: number): string {
  return value.toFixed(2)
}

interface UseProjectProductivityFormResult {
  productivity: string
  canSubmit: boolean
  updateValue: (value: string) => void
  reset: (value: number) => void
  sync: (value: number) => void
}

export function useProjectProductivityForm(initialValue: number): UseProjectProductivityFormResult {
  const [{ productivity, baseline }, setForm] = useState(() => {
    const formatted = formatProductivity(initialValue)
    return { productivity: formatted, baseline: formatted }
  })
  const [{ updateValue, reset, sync }] = useState(() => ({
    updateValue: (value: string): void => {
      setForm((current) => ({ ...current, productivity: value }))
    },
    reset: (value: number): void => {
      const formatted = formatProductivity(value)
      setForm({ productivity: formatted, baseline: formatted })
    },
    sync: (value: number): void => {
      const formatted = formatProductivity(value)
      setForm((current) => ({
        productivity: current.productivity === current.baseline ? formatted : current.productivity,
        baseline: formatted
      }))
    }
  }))

  const parsedProductivity = Number(productivity)
  const isValidValue = Number.isFinite(parsedProductivity) && parsedProductivity > 0

  const canSubmit = isValidValue && productivity !== baseline

  return {
    productivity,
    canSubmit,
    updateValue,
    reset,
    sync
  }
}

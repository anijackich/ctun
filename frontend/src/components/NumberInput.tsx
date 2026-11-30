import { useState } from 'react'

interface NumberInputProps {
  value: number
  min: number
  max: number
  onCommit: (value: number) => void
}

export function NumberInput({ value, min, max, onCommit }: NumberInputProps) {
  const [draft, setDraft] = useState(String(value))

  const commit = () => {
    const next = Number(draft)
    if (Number.isInteger(next) && next >= min && next <= max) {
      if (next !== value) onCommit(next)
    } else {
      setDraft(String(value))
    }
  }

  return (
    <input
      type="number"
      className="mono"
      min={min}
      max={max}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  )
}

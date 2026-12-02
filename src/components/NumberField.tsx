import { useId, useState } from 'react'

interface Props {
  label: string
  value: number
  /** Called with the new number when the text is a valid number. */
  onCommit: (n: number) => void
  /** Returns an error message for a number we should not accept, or null. */
  validate?: (n: number) => string | null
  step?: number
  min?: number
  max?: number
}

/**
 * A number input that lets the user type freely (including an empty box
 * while editing). Only valid numbers are sent on; a bad one shows a message.
 */
export function NumberField({ label, value, onCommit, validate, step, min, max }: Props) {
  const id = useId()
  const [text, setText] = useState(String(value))
  const [shown, setShown] = useState(value)
  const [error, setError] = useState<string | null>(null)

  // When the value changes from outside (dragging, clamping), show it.
  if (value !== shown) {
    setShown(value)
    setText(String(value))
    setError(null)
  }

  function handleChange(next: string) {
    setText(next)
    const n = Number(next)
    if (next.trim() === '' || !Number.isFinite(n)) {
      setError('Enter a number')
      return
    }
    const problem = validate?.(n) ?? null
    setError(problem)
    if (!problem) onCommit(n)
  }

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        value={text}
        step={step}
        min={min}
        max={max}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(e) => handleChange(e.target.value)}
        onBlur={() => {
          setText(String(value))
          setError(null)
        }}
      />
      {error && (
        <p id={`${id}-error`} className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

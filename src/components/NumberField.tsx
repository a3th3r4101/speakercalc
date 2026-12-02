import { useId, useState } from 'react'

interface Props {
  label: string
  value: number
  /** Called with the new number once the user presses Enter or leaves the box. */
  onCommit: (n: number) => void
  /** Returns an error message for a number we should not accept, or null. */
  validate?: (n: number) => string | null
  step?: number
  min?: number
  max?: number
}

/**
 * A number input that lets the user type freely. Nothing is applied while
 * typing (so typing "25" never passes through "2"); the number is applied
 * on Enter or when the box loses focus. Escape, or leaving the box with a bad
 * number, puts the old value back.
 */
export function NumberField({ label, value, onCommit, validate, step, min, max }: Props) {
  const id = useId()
  const [text, setText] = useState(String(value))
  const [shown, setShown] = useState(value)

  // When the value changes from outside (dragging, clamping), show it.
  if (value !== shown) {
    setShown(value)
    setText(String(value))
  }

  const n = Number(text)
  const error =
    text.trim() === '' || !Number.isFinite(n) ? 'Enter a number' : (validate?.(n) ?? null)

  function commit() {
    if (error) {
      setText(String(value))
      return
    }
    if (n !== value) onCommit(n)
    // If the parent clamps or ignores the number, show what it really kept.
    setText(String(value))
    setShown(Number.NaN)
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
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit()
          if (e.key === 'Escape') setText(String(value))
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

import { Minus, Plus } from 'lucide-react'

/** The nudge sizes offered, dB. */
const STEPS_DB = [-3, -1, 1, 3] as const

interface Props {
  /** What is being trimmed, for screen readers: a speaker name or "group A". */
  label: string
  onAdjust: (deltaDb: number) => void
}

/** A row of −3, −1, +1, +3 dB buttons. */
export function TrimButtons({ label, onAdjust }: Props) {
  return (
    <div className="trim-buttons" role="group" aria-label={`Nudge the trim of ${label}`}>
      {STEPS_DB.map((step) => (
        <button
          key={step}
          type="button"
          className="button"
          aria-label={`${step > 0 ? 'Raise' : 'Lower'} ${label} by ${Math.abs(step)} dB`}
          onClick={() => onAdjust(step)}
        >
          {step > 0 ? <Plus size={14} aria-hidden="true" /> : <Minus size={14} aria-hidden="true" />}
          {Math.abs(step)}
        </button>
      ))}
    </div>
  )
}

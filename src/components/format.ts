/** Display rounding from CLAUDE.md. Round only for display, never in state. */

export function formatM(n: number): string {
  return `${n.toFixed(2)} m`
}

/** A speaker's name for labels; a blank name shows as "(no name)". */
export function displayName(name: string): string {
  return name.trim() || '(no name)'
}

/** Watts to 0 decimal places. */
export function formatW(n: number): string {
  return `${n.toFixed(0)} W`
}

/** Decibels to 1 decimal place. */
export function formatDb(n: number): string {
  return `${n.toFixed(1)} dB`
}

/** Milliseconds to 1 decimal place. */
export function formatMs(n: number): string {
  return `${n.toFixed(1)} ms`
}

/** A level trim with its sign, to 1 decimal place: "+3.0 dB", "−4.5 dB", "0.0 dB". */
export function formatTrim(n: number): string {
  const sign = n > 0 ? '+' : n < 0 ? '−' : ''
  return `${sign}${Math.abs(n).toFixed(1)} dB`
}

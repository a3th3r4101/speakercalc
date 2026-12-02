/** Display rounding from CLAUDE.md. Round only for display, never in state. */

export function formatM(n: number): string {
  return `${n.toFixed(2)} m`
}

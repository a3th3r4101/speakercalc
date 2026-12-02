/**
 * Test helper: read cases from hand-calculations.json. Only tests import
 * this. Expected values always come from the file, never typed into a test.
 */
import data from './hand-calculations.json'

export type ToleranceUnit = keyof typeof data.tolerance

interface HandCase {
  id: string
  inputs: Record<string, number>
  expected: Record<string, number | null>
}

export function handCase(id: string): HandCase {
  const c = data.cases.find((x) => x.id === id)
  if (!c) throw new Error(`No case "${id}" in hand-calculations.json`)
  return c as unknown as HandCase
}

/** The expected answer. A missing (null) answer throws, so the test fails instead of passing. */
export function expected(id: string, key: string): number {
  const v = handCase(id).expected[key]
  if (v === null || v === undefined) throw new Error(`Case "${id}" has no expected "${key}" yet`)
  return v
}

export function tolerance(unit: ToleranceUnit): number {
  return data.tolerance[unit]
}

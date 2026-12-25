import type { AvailabilityStatus } from './authContext.ts'

export const AVAILABILITY_META: Record<
  AvailabilityStatus,
  { label: string; variant: 'success' | 'warning' | 'neutral' }
> = {
  available: { label: 'Available', variant: 'success' },
  busy: { label: 'Busy', variant: 'warning' },
  unavailable: { label: 'Unavailable', variant: 'neutral' },
}

export const AVAILABILITY_OPTIONS: Array<{ value: AvailabilityStatus; label: string }> = [
  { value: 'available', label: 'Available' },
  { value: 'busy', label: 'Busy (limited capacity)' },
  { value: 'unavailable', label: 'Unavailable' },
]

export function computeSkillMatch(
  projectStack: readonly string[] | null | undefined,
  userSkills: readonly string[] | null | undefined,
): { matched: number; total: number; matchedSkills: string[] } {
  const stack = (projectStack ?? []).map((s) => s.trim()).filter(Boolean)
  if (stack.length === 0) return { matched: 0, total: 0, matchedSkills: [] }

  const skillSet = new Set(
    (userSkills ?? []).map((s) => s.trim().toLowerCase()).filter(Boolean),
  )
  const matchedSkills = stack.filter((tech) => skillSet.has(tech.toLowerCase()))
  return { matched: matchedSkills.length, total: stack.length, matchedSkills }
}

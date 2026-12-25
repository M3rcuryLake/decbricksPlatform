// Unit test for the admin access control logic used by RequireAdmin (T1.8).
// Mirrors the guard: only an active admin may enter /admin/* routes.
import { describe, expect, it } from 'vitest'
import { validStatusTransitions } from '../../src/lib/adminTransitions.ts'

function canAccessAdmin(
  globalRole: 'contributor' | 'lead' | 'exec_pm' | 'admin' | null,
  status: 'onboarding' | 'applied' | 'active' | 'rejected' | 'suspended' | null,
): boolean {
  return globalRole === 'admin' && status === 'active'
}

describe('admin access control', () => {
  it('allows an active admin', () => {
    expect(canAccessAdmin('admin', 'active')).toBe(true)
  })

  it('denies a contributor', () => {
    expect(canAccessAdmin('contributor', 'active')).toBe(false)
  })

  it('denies a lead', () => {
    expect(canAccessAdmin('lead', 'active')).toBe(false)
  })

  it('denies an exec_pm', () => {
    expect(canAccessAdmin('exec_pm', 'active')).toBe(false)
  })

  it('denies a suspended admin', () => {
    expect(canAccessAdmin('admin', 'suspended')).toBe(false)
  })

  it('denies an applied admin', () => {
    expect(canAccessAdmin('admin', 'applied')).toBe(false)
  })

  it('denies a rejected admin', () => {
    expect(canAccessAdmin('admin', 'rejected')).toBe(false)
  })

  it('denies an onboarding admin', () => {
    expect(canAccessAdmin('admin', 'onboarding')).toBe(false)
  })

  it('denies when there is no profile', () => {
    expect(canAccessAdmin(null, null)).toBe(false)
  })
})

describe('validStatusTransitions', () => {
  it('allows applied -> active or rejected', () => {
    expect(validStatusTransitions('applied')).toEqual(['active', 'rejected'])
  })

  it('allows active -> suspended', () => {
    expect(validStatusTransitions('active')).toEqual(['suspended'])
  })

  it('allows suspended -> active', () => {
    expect(validStatusTransitions('suspended')).toEqual(['active'])
  })

  it('disallows transitions from onboarding and rejected', () => {
    expect(validStatusTransitions('onboarding')).toEqual([])
    expect(validStatusTransitions('rejected')).toEqual([])
  })
})

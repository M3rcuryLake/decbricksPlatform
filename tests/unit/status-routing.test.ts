import { describe, expect, it } from 'vitest'
import { canAccessDashboard, destinationForStatus } from '../../src/lib/statusRouting.ts'

describe('destinationForStatus', () => {
  it('sends active, applied, and rejected users into the dashboard', () => {
    expect(destinationForStatus('active')).toBe('/')
    expect(destinationForStatus('applied')).toBe('/')
    expect(destinationForStatus('rejected')).toBe('/')
    expect(canAccessDashboard('active')).toBe(true)
    expect(canAccessDashboard('applied')).toBe(true)
    expect(canAccessDashboard('rejected')).toBe(true)
  })

  it('sends onboarding users to the onboarding form', () => {
    expect(destinationForStatus('onboarding')).toBe('/onboarding')
    expect(canAccessDashboard('onboarding')).toBe(false)
  })

  it('sends suspended users to the status screen', () => {
    expect(destinationForStatus('suspended')).toBe('/status')
    expect(canAccessDashboard('suspended')).toBe(false)
  })
})

import { describe, expect, it } from 'vitest'
import { destinationForStatus } from '../../src/lib/statusRouting.ts'

describe('destinationForStatus', () => {
  it('sends active users into the app', () => {
    expect(destinationForStatus('active')).toBe('/')
  })

  it('sends onboarding users to the onboarding form', () => {
    expect(destinationForStatus('onboarding')).toBe('/onboarding')
  })

  it('sends applied, rejected and suspended users to the status screen', () => {
    expect(destinationForStatus('applied')).toBe('/status')
    expect(destinationForStatus('rejected')).toBe('/status')
    expect(destinationForStatus('suspended')).toBe('/status')
  })
})

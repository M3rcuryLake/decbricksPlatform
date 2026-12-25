import { describe, expect, it } from 'vitest'
import { sanitizeNextPath } from '../../src/lib/safeRedirect.ts'

describe('sanitizeNextPath', () => {
  it('allows single-slash relative paths and query strings', () => {
    expect(sanitizeNextPath('/')).toBe('/')
    expect(sanitizeNextPath('/projects')).toBe('/projects')
    expect(sanitizeNextPath('/u/alice?tab=1')).toBe('/u/alice?tab=1')
    expect(sanitizeNextPath('/projects/123?view=brief#top')).toBe('/projects/123?view=brief#top')
  })

  it('rejects external URLs, protocol-relative paths, backslashes, and schemes', () => {
    expect(sanitizeNextPath('https://evil.com')).toBe('/')
    expect(sanitizeNextPath('http://evil.com/projects')).toBe('/')
    expect(sanitizeNextPath('//evil.com')).toBe('/')
    expect(sanitizeNextPath('//evil.com/projects')).toBe('/')
    expect(sanitizeNextPath('/\\evil.com')).toBe('/')
    expect(sanitizeNextPath('/projects\\evil')).toBe('/')
    expect(sanitizeNextPath('javascript:alert(1)')).toBe('/')
  })

  it('rejects control characters and empty or missing values', () => {
    expect(sanitizeNextPath('/projects\r\nLocation: https://evil.com')).toBe('/')
    expect(sanitizeNextPath('/\t/evil.com')).toBe('/')
    expect(sanitizeNextPath('/projects\u0000')).toBe('/')
    expect(sanitizeNextPath('')).toBe('/')
    expect(sanitizeNextPath(null)).toBe('/')
    expect(sanitizeNextPath(undefined)).toBe('/')
  })

  it('returns the custom fallback when rejected', () => {
    expect(sanitizeNextPath('https://evil.com', '/projects')).toBe('/projects')
    expect(sanitizeNextPath(null, '/onboarding')).toBe('/onboarding')
  })
})

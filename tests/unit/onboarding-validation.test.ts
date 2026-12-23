import { describe, expect, it } from 'vitest'
import { missingOnboardingItems, type OnboardingForm } from '../../src/lib/onboardingValidation.ts'

const COMPLETE: OnboardingForm = {
  full_name: 'Test User',
  handle: 'test_user',
  university: 'Test University',
  course: 'Computer Science',
  year: '2',
  grad_year: '2028',
  bio: 'Hello',
  linkedin_url: 'https://linkedin.com/in/test',
  github_url: 'https://github.com/test',
  achievements: '',
}

const CONSENTS = { terms: true, age: true, confidentiality: true, directory: false }

describe('missingOnboardingItems', () => {
  it('returns nothing when everything required is present', () => {
    expect(
      missingOnboardingItems({ form: COMPLETE, resumeUploaded: true, skillCount: 1, consents: CONSENTS }),
    ).toEqual([])
  })

  it('does not require directory consent', () => {
    const items = missingOnboardingItems({
      form: COMPLETE,
      resumeUploaded: true,
      skillCount: 1,
      consents: { ...CONSENTS, directory: false },
    })
    expect(items).toEqual([])
  })

  it('names every missing item on an empty form', () => {
    const items = missingOnboardingItems({
      form: {
        full_name: '',
        handle: '',
        university: '',
        course: '',
        year: '',
        grad_year: '',
        bio: '',
        linkedin_url: '',
        github_url: '',
        achievements: '',
      },
      resumeUploaded: false,
      skillCount: 0,
      consents: { terms: false, age: false, confidentiality: false, directory: false },
    })

    expect(items).toEqual([
      'Full name',
      'Handle (3-30 lowercase letters, numbers or _)',
      'University',
      'Course',
      'Year',
      'Graduation year',
      'Bio',
      'LinkedIn URL',
      'GitHub URL',
      'Resume (PDF)',
      'At least one skill',
      'Terms and privacy consent',
      '18+ confirmation',
      'Project confidentiality consent',
    ])
  })

  it('rejects a bad handle and non-matching URLs', () => {
    const items = missingOnboardingItems({
      form: { ...COMPLETE, handle: 'Bad Handle', linkedin_url: 'https://example.com/x', github_url: 'not a url' },
      resumeUploaded: true,
      skillCount: 1,
      consents: CONSENTS,
    })
    expect(items).toContain('Handle (3-30 lowercase letters, numbers or _)')
    expect(items).toContain('LinkedIn URL')
    expect(items).toContain('GitHub URL')
  })
})

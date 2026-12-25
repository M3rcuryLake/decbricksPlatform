import { describe, expect, it } from 'vitest'
import {
  hasPdfMagicBytes,
  MAX_RESUME_BYTES,
  missingOnboardingItems,
  validateResumeFile,
  type OnboardingForm,
} from '../../src/lib/onboardingValidation.ts'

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

describe('hasPdfMagicBytes', () => {
  it('accepts bytes starting with %PDF-', () => {
    expect(hasPdfMagicBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]))).toBe(true)
  })

  it('rejects short buffers and non-PDF headers', () => {
    expect(hasPdfMagicBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46]))).toBe(false)
    expect(hasPdfMagicBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d]))).toBe(false)
  })
})

describe('validateResumeFile', () => {
  it('accepts a valid PDF file', async () => {
    const file = new File(['%PDF-1.7\nbody'], 'resume.pdf', { type: 'application/pdf' })
    expect(await validateResumeFile(file)).toBeNull()
  })

  it('rejects an empty file', async () => {
    const file = new File([], 'empty.pdf', { type: 'application/pdf' })
    expect(await validateResumeFile(file)).toBe('Resume file is empty.')
  })

  it('rejects a renamed .txt file claiming application/pdf', async () => {
    const file = new File(['hello plain text'], 'fake.pdf', { type: 'application/pdf' })
    expect(await validateResumeFile(file)).toBe('File does not appear to be a valid PDF.')
  })

  it('rejects a renamed .png file claiming application/pdf', async () => {
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    const file = new File([pngBytes], 'image.pdf', { type: 'application/pdf' })
    expect(await validateResumeFile(file)).toBe('File does not appear to be a valid PDF.')
  })

  it('rejects a non-PDF MIME type', async () => {
    const file = new File(['%PDF-1.7\nbody'], 'resume.txt', { type: 'text/plain' })
    expect(await validateResumeFile(file)).toBe('Resume must be a PDF file.')
  })

  it('rejects a PDF larger than 5 MB', async () => {
    const bytes = new Uint8Array(MAX_RESUME_BYTES + 1)
    bytes.set([0x25, 0x50, 0x44, 0x46, 0x2d], 0)
    const file = new File([bytes], 'large.pdf', { type: 'application/pdf' })
    expect(await validateResumeFile(file)).toBe('Resume must be 5 MB or smaller.')
  })
})

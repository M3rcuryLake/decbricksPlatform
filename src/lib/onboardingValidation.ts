// What must be filled before submit_profile can succeed (T1.7).
// The same limits are enforced in the database.

export type OnboardingForm = {
  full_name: string
  handle: string
  university: string
  course: string
  year: string
  grad_year: string
  bio: string
  linkedin_url: string
  github_url: string
  achievements: string
}

export type ConsentState = {
  terms: boolean
  age: boolean
  confidentiality: boolean
  directory: boolean
}

export const HANDLE_PATTERN = /^[a-z0-9_]{3,30}$/
export const LINKEDIN_PATTERN = /^https:\/\/([A-Za-z0-9-]+\.)*linkedin\.com\//
export const GITHUB_PATTERN = /^https:\/\/([A-Za-z0-9-]+\.)*github\.com\//

export function missingOnboardingItems(input: {
  form: OnboardingForm
  resumeUploaded: boolean
  skillCount: number
  consents: ConsentState
}): string[] {
  const { form, resumeUploaded, skillCount, consents } = input
  const items: string[] = []

  if (!form.full_name.trim()) items.push('Full name')
  if (!HANDLE_PATTERN.test(form.handle)) items.push('Handle (3-30 lowercase letters, numbers or _)')
  if (!form.university.trim()) items.push('University')
  if (!form.course.trim()) items.push('Course')
  if (!form.year) items.push('Year')
  if (!form.grad_year) items.push('Graduation year')
  if (!form.bio.trim()) items.push('Bio')
  if (!LINKEDIN_PATTERN.test(form.linkedin_url)) items.push('LinkedIn URL')
  if (!GITHUB_PATTERN.test(form.github_url)) items.push('GitHub URL')
  if (!resumeUploaded) items.push('Resume (PDF)')
  if (skillCount === 0) items.push('At least one skill')
  if (!consents.terms) items.push('Terms and privacy consent')
  if (!consents.age) items.push('18+ confirmation')
  if (!consents.confidentiality) items.push('Project confidentiality consent')

  return items
}

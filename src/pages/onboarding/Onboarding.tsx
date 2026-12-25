import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput'
import { Divider } from '@astryxdesign/core/Divider'
import { FileInput } from '@astryxdesign/core/FileInput'
import { Grid } from '@astryxdesign/core/Grid'
import { Heading } from '@astryxdesign/core/Heading'
import { Link } from '@astryxdesign/core/Link'
import { Selector } from '@astryxdesign/core/Selector'
import { HStack, Stack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { TextArea } from '@astryxdesign/core/TextArea'
import { TextInput } from '@astryxdesign/core/TextInput'
import { useToast } from '@astryxdesign/core/Toast'
import { Token } from '@astryxdesign/core/Token'
import { BrandMark } from '@/components/ui/BrandMark.tsx'
import { DetailPageSkeleton } from '@/components/ui/Skeletons.tsx'
import { useAuth } from '@/lib/authContext.ts'
import { LEGAL } from '@/lib/legal.ts'
import {
  MAX_RESUME_BYTES,
  missingOnboardingItems,
  validateResumeFile,
  type OnboardingForm,
} from '@/lib/onboardingValidation.ts'
import { destinationForStatus } from '@/lib/statusRouting.ts'
import { supabase } from '@/lib/supabase.ts'

type FormState = OnboardingForm

const EMPTY_FORM: FormState = {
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
}

const YEAR_OPTIONS = [1, 2, 3, 4, 5, 6].map((year) => ({
  value: String(year),
  label: `Year ${year}`,
}))

type Skill = { id: number; name: string }

export default function Onboarding() {
  const { profile, refreshProfile, signOut } = useAuth()
  const navigate = useNavigate()
  const showToast = useToast()
  const userId = profile?.id

  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [skills, setSkills] = useState<Skill[]>([])
  const [mySkillIds, setMySkillIds] = useState<number[]>([])
  const [newSkill, setNewSkill] = useState('')
  const [resumeFile, setResumeFile] = useState<File | null>(null)
  const [resumeUploaded, setResumeUploaded] = useState(false)
  const [resumeUploading, setResumeUploading] = useState(false)
  const [resumeError, setResumeError] = useState<string | null>(null)
  const [consents, setConsents] = useState({
    terms: false,
    age: false,
    confidentiality: false,
    directory: false,
  })
  const [missing, setMissing] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!userId) return

    let cancelled = false
    void (async () => {
      const [profileRes, skillsRes, mineRes, resumeRes] = await Promise.all([
        supabase
          .from('profiles')
          .select(
            'full_name, handle, university, course, year, grad_year, bio, linkedin_url, github_url, achievements, directory_visible',
          )
          .eq('id', userId)
          .single(),
        supabase.from('skills').select('id, name').order('name'),
        supabase.from('profile_skills').select('skill_id').eq('user_id', userId),
        supabase.from('resumes').select('storage_path').eq('user_id', userId).maybeSingle(),
      ])
      if (cancelled) return

      const row = profileRes.data
      if (row) {
        setForm({
          full_name: row.full_name ?? '',
          handle: row.handle ?? '',
          university: row.university ?? '',
          course: row.course ?? '',
          year: row.year ? String(row.year) : '',
          grad_year: row.grad_year ? String(row.grad_year) : '',
          bio: row.bio ?? '',
          linkedin_url: row.linkedin_url ?? '',
          github_url: row.github_url ?? '',
          achievements: row.achievements ?? '',
        })
        setConsents((current) => ({
          ...current,
          directory: Boolean(row.directory_visible),
        }))
      }
      if (skillsRes.data) setSkills(skillsRes.data as Skill[])
      if (mineRes.data) setMySkillIds(mineRes.data.map((mine) => mine.skill_id as number))
      setResumeUploaded(Boolean(resumeRes.data))
      setLoading(false)
    })()

    return () => {
      cancelled = true
    }
  }, [userId])

  if (profile && profile.status !== 'onboarding' && profile.status !== 'rejected') {
    return <Navigate to={destinationForStatus(profile.status)} replace />
  }

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function saveProgress(showMessage = true): Promise<boolean> {
    if (!userId) return false
    setError(null)
    const { error: saveError } = await supabase
      .from('profiles')
      .update({
        full_name: form.full_name.trim() || null,
        handle: form.handle.trim() || null,
        university: form.university.trim() || null,
        course: form.course.trim() || null,
        year: form.year ? Number(form.year) : null,
        grad_year: form.grad_year ? Number(form.grad_year) : null,
        bio: form.bio.trim() || null,
        linkedin_url: form.linkedin_url.trim() || null,
        github_url: form.github_url.trim() || null,
        achievements: form.achievements.trim() || null,
        directory_visible: consents.directory,
      })
      .eq('id', userId)

    if (saveError) {
      setError(saveError.message)
      if (showMessage) {
        showToast({ body: saveError.message, type: 'error', uniqueID: 'onboarding-save' })
      }
      return false
    }
    if (showMessage) {
      showToast({ body: 'Progress saved', uniqueID: 'onboarding-save' })
    }
    return true
  }

  async function toggleSkill(skillId: number) {
    if (!userId) return
    if (mySkillIds.includes(skillId)) {
      const { error: removeError } = await supabase
        .from('profile_skills')
        .delete()
        .eq('user_id', userId)
        .eq('skill_id', skillId)
      if (removeError) {
        setError(removeError.message)
        return
      }
      setMySkillIds((ids) => ids.filter((id) => id !== skillId))
    } else {
      const { error: addError } = await supabase
        .from('profile_skills')
        .insert({ user_id: userId, skill_id: skillId })
      if (addError) {
        setError(addError.message)
        return
      }
      setMySkillIds((ids) => [...ids, skillId])
    }
  }

  async function addNewSkill() {
    const name = newSkill.trim()
    if (!name || !userId) return

    const { data, error: addError } = await supabase.rpc('add_skill', { skill_name: name })
    if (addError) {
      setError(addError.message)
      return
    }

    const skillId = data as number
    setNewSkill('')
    const { data: list } = await supabase.from('skills').select('id, name').order('name')
    if (list) setSkills(list as Skill[])

    if (!mySkillIds.includes(skillId)) {
      const { error: insertError } = await supabase
        .from('profile_skills')
        .insert({ user_id: userId, skill_id: skillId })
      if (!insertError) setMySkillIds((ids) => [...ids, skillId])
    }
  }

  async function onResumeChange(selected: File | File[] | null) {
    const file = Array.isArray(selected) ? selected[0] ?? null : selected
    setResumeFile(file)
    if (!file || !userId) return

    setResumeError(null)
    const validationError = await validateResumeFile(file)
    if (validationError) {
      setResumeError(validationError)
      return
    }

    setResumeUploading(true)
    const path = `${userId}/resume.pdf`
    const upload = await supabase.storage
      .from('resumes')
      .upload(path, file, { contentType: 'application/pdf', upsert: true })
    if (upload.error) {
      setResumeUploading(false)
      setResumeError(upload.error.message)
      return
    }

    const row = await supabase.from('resumes').upsert({ user_id: userId, storage_path: path })
    setResumeUploading(false)
    if (row.error) {
      setResumeError(row.error.message)
      return
    }
    setResumeUploaded(true)
  }

  async function onSubmit(event: FormEvent<HTMLElement>) {
    event.preventDefault()
    if (!userId) return

    setError(null)
    const items = missingOnboardingItems({
      form,
      resumeUploaded,
      skillCount: mySkillIds.length,
      consents,
    })
    setMissing(items)
    if (items.length > 0) return

    setBusy(true)
    try {
      if (!(await saveProgress(false))) return

      const consentRows = [
        { user_id: userId, kind: 'terms_privacy', version: LEGAL.version, granted: consents.terms },
        { user_id: userId, kind: 'age_18', version: LEGAL.version, granted: consents.age },
        {
          user_id: userId,
          kind: 'confidentiality',
          version: LEGAL.version,
          granted: consents.confidentiality,
        },
        { user_id: userId, kind: 'directory', version: LEGAL.version, granted: consents.directory },
      ]
      const { error: consentError } = await supabase.from('consents').insert(consentRows)
      if (consentError) {
        setError(consentError.message)
        return
      }

      const { error: submitError } = await supabase.rpc('submit_profile')
      if (submitError) {
        setError(
          submitError.message.includes('INCOMPLETE')
            ? 'Something required is still missing. Check the fields above.'
            : submitError.message,
        )
        return
      }

      await refreshProfile()
      navigate('/')
    } catch (unexpected) {
      setError(unexpected instanceof Error ? unexpected.message : 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <Stack as="main" minHeight="100dvh" hAlign="center" paddingInline={4} paddingBlock={8}>
        <Stack width="100%" maxWidth={720}>
          <DetailPageSkeleton />
        </Stack>
      </Stack>
    )
  }

  return (
    <Stack as="main" minHeight="100dvh" hAlign="center" paddingInline={4} paddingBlock={8} gap={6}>
      <Stack width="100%" maxWidth={720} gap={5}>
        <HStack hAlign="between" vAlign="center" wrap="wrap" gap={3}>
          <BrandMark />
          <Button type="button" variant="ghost" size="sm" label="Sign out" onClick={() => void signOut()} />
        </HStack>

        <Card padding={6} width="100%">
          <Stack as="form" onSubmit={onSubmit} gap={6}>
            <Stack gap={2}>
              <Heading level={1}>Complete your profile</Heading>
              <Text color="secondary" size="sm">
                An admin reviews your contributor profile before granting access to the platform.
              </Text>
              {profile?.status === 'rejected' && (
                <Banner
                  status="warning"
                  title="Your last submission was not approved"
                  description={
                    profile.status_reason
                      ? `Reviewer note: ${profile.status_reason} — Update the required details below and submit again for review.`
                      : 'Update the required details below and submit again for review.'
                  }
                />
              )}
            </Stack>

            <Grid columns={{ minWidth: 240, max: 2 }} gap={4}>
              <TextInput
                label="Full name"
                value={form.full_name}
                onChange={(value) => setField('full_name', value)}
                isRequired
                width="100%"
              />

              <TextInput
                label="Handle"
                description="3-30 lowercase letters, numbers or underscore. Lives at /u/<handle>."
                value={form.handle}
                onChange={(value) => setField('handle', value)}
                autoCapitalize="none"
                isRequired
                width="100%"
              />

              <TextInput
                label="University"
                value={form.university}
                onChange={(value) => setField('university', value)}
                isRequired
                width="100%"
              />

              <TextInput
                label="Course"
                value={form.course}
                onChange={(value) => setField('course', value)}
                isRequired
                width="100%"
              />

              <Selector
                label="Year"
                placeholder="Select year"
                options={YEAR_OPTIONS}
                value={form.year || undefined}
                onChange={(value) => setField('year', value ?? '')}
                isRequired
                width="100%"
              />

              <TextInput
                label="Graduation year"
                inputMode="numeric"
                placeholder="2027"
                value={form.grad_year}
                onChange={(value) => setField('grad_year', value)}
                isRequired
                width="100%"
              />
            </Grid>

            <Divider />

            <Stack gap={4}>
              <Heading level={2}>About you</Heading>

              <TextArea
                label="Bio"
                description={`${form.bio.length}/500 characters`}
                maxLength={500}
                rows={3}
                value={form.bio}
                onChange={(value) => setField('bio', value)}
                isRequired
                width="100%"
              />

              <TextArea
                label="Achievements"
                isOptional
                maxLength={1000}
                rows={2}
                value={form.achievements}
                onChange={(value) => setField('achievements', value)}
                width="100%"
              />

              <Grid columns={{ minWidth: 240, max: 2 }} gap={4}>
                <TextInput
                  type="url"
                  label="LinkedIn URL"
                  placeholder="https://linkedin.com/in/..."
                  value={form.linkedin_url}
                  onChange={(value) => setField('linkedin_url', value)}
                  isRequired
                  width="100%"
                />

                <TextInput
                  type="url"
                  label="GitHub URL"
                  placeholder="https://github.com/..."
                  value={form.github_url}
                  onChange={(value) => setField('github_url', value)}
                  isRequired
                  width="100%"
                />
              </Grid>
            </Stack>

            <Divider />

            <Stack gap={3}>
              <Heading level={2}>Resume</Heading>
              <FileInput
                label="Resume (PDF)"
                description={
                  resumeUploaded
                    ? 'PDF only, 5 MB max. Currently uploaded.'
                    : 'PDF only, 5 MB max. Not uploaded yet.'
                }
                accept="application/pdf,.pdf"
                maxSize={MAX_RESUME_BYTES}
                value={resumeFile}
                onChange={(files) => void onResumeChange(files)}
                isLoading={resumeUploading}
                isRequired
                width="100%"
                status={
                  resumeError
                    ? { type: 'error', message: resumeError }
                    : resumeUploaded
                      ? { type: 'success', message: 'Resume uploaded.' }
                      : undefined
                }
              />
            </Stack>

            <Divider />

            <Stack gap={3}>
              <Heading level={2}>Skills</Heading>
              <Text color="secondary" size="sm">
                Select at least one skill or add a new one below.
              </Text>
              <HStack wrap="wrap" gap={2}>
                {skills.map((skill) => {
                  const selected = mySkillIds.includes(skill.id)
                  return (
                    <Token
                      key={skill.id}
                      label={skill.name}
                      color={selected ? 'blue' : 'default'}
                      onClick={() => void toggleSkill(skill.id)}
                      onRemove={
                        selected
                          ? (event) => {
                              event.stopPropagation()
                              void toggleSkill(skill.id)
                            }
                          : undefined
                      }
                    />
                  )
                })}
              </HStack>
              <HStack gap={2} vAlign="end">
                <TextInput
                  label="Add a new skill"
                  isLabelHidden
                  placeholder="Add a new skill"
                  value={newSkill}
                  onChange={(value) => setNewSkill(value)}
                  onEnter={() => void addNewSkill()}
                  width="100%"
                />
                <Button
                  type="button"
                  variant="secondary"
                  label="Add"
                  onClick={() => void addNewSkill()}
                />
              </HStack>
            </Stack>

            <Divider />

            <Stack gap={3}>
              <Stack gap={1}>
                <Heading level={2}>Consents</Heading>
                <Text size="sm" color="secondary">
                  Legal text version: {LEGAL.version}
                </Text>
                <HStack gap={4} wrap="wrap">
                  <Link href={LEGAL.termsUrl} isExternalLink size="sm">
                    Terms of Service
                  </Link>
                  <Link href={LEGAL.privacyUrl} isExternalLink size="sm">
                    Privacy Policy
                  </Link>
                  <Link href={LEGAL.confidentialityUrl} isExternalLink size="sm">
                    Confidentiality Terms
                  </Link>
                </HStack>
              </Stack>

              <CheckboxInput
                label="I accept the Terms of Service and Privacy Policy."
                value={consents.terms}
                onChange={(checked) => setConsents((c) => ({ ...c, terms: checked }))}
                isRequired
              />

              <CheckboxInput
                label="I confirm that I am 18 or older."
                value={consents.age}
                onChange={(checked) => setConsents((c) => ({ ...c, age: checked }))}
                isRequired
              />

              <CheckboxInput
                label="I agree to keep client project briefs confidential."
                value={consents.confidentiality}
                onChange={(checked) => setConsents((c) => ({ ...c, confidentiality: checked }))}
                isRequired
              />

              <CheckboxInput
                label="I allow other members to find me in the contributor directory."
                isOptional
                value={consents.directory}
                onChange={(checked) => setConsents((c) => ({ ...c, directory: checked }))}
              />
            </Stack>

            {missing.length > 0 && (
              <Banner
                status="error"
                title="Still missing required items"
                description={missing.join(' · ')}
              />
            )}

            {error && <Banner status="error" title={error} />}

            <HStack gap={3} wrap="wrap" vAlign="center">
              <Button
                type="submit"
                variant="primary"
                label={busy ? 'Submitting…' : 'Submit for approval'}
                isLoading={busy}
              />
              <Button
                type="button"
                variant="secondary"
                label="Save progress"
                isDisabled={busy}
                onClick={() => void saveProgress()}
              />
            </HStack>
          </Stack>
        </Card>
      </Stack>
    </Stack>
  )
}

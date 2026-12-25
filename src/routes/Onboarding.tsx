import { useEffect, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { useAuth } from '../lib/authContext.ts'
import { LEGAL } from '../lib/legal.ts'
import { missingOnboardingItems, type OnboardingForm } from '../lib/onboardingValidation.ts'
import { destinationForStatus } from '../lib/statusRouting.ts'
import { supabase } from '../lib/supabase.ts'

const inputClass =
  'rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--color-primary)]'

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

type Skill = { id: number; name: string }

function LegalLink({ url, children }: { url: string; children: ReactNode }) {
  if (!url) return <span>{children}</span>
  return (
    <a href={url} target="_blank" rel="noreferrer" className="underline">
      {children}
    </a>
  )
}

export default function Onboarding() {
  const { profile, refreshProfile, signOut } = useAuth()
  const navigate = useNavigate()
  const userId = profile?.id

  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [skills, setSkills] = useState<Skill[]>([])
  const [mySkillIds, setMySkillIds] = useState<number[]>([])
  const [newSkill, setNewSkill] = useState('')
  const [resumeUploaded, setResumeUploaded] = useState(false)
  const [resumeError, setResumeError] = useState<string | null>(null)
  const [consents, setConsents] = useState({ terms: false, age: false, confidentiality: false, directory: false })
  const [missing, setMissing] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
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
            'full_name, handle, university, course, year, grad_year, bio, linkedin_url, github_url, achievements',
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
      })
      .eq('id', userId)

    if (saveError) {
      setError(saveError.message)
      return false
    }
    if (showMessage) setSaved('Progress saved.')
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

  async function onResumeChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file || !userId) return

    setResumeError(null)
    if (file.type !== 'application/pdf') {
      setResumeError('Resume must be a PDF.')
      return
    }
    if (file.size > 1.5 * 1024 * 1024) {
      setResumeError('Resume must be 1.5 MB or smaller.')
      return
    }

    const path = `${userId}/resume.pdf`
    const upload = await supabase.storage
      .from('resumes')
      .upload(path, file, { contentType: 'application/pdf', upsert: true })
    if (upload.error) {
      setResumeError(upload.error.message)
      return
    }

    const row = await supabase.from('resumes').upsert({ user_id: userId, storage_path: path })
    if (row.error) {
      setResumeError(row.error.message)
      return
    }
    setResumeUploaded(true)
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!userId) return

    setError(null)
    setSaved(null)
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
        { user_id: userId, kind: 'confidentiality', version: LEGAL.version, granted: consents.confidentiality },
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
      navigate('/status')
    } catch (unexpected) {
      setError(unexpected instanceof Error ? unexpected.message : 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[var(--color-bg)] font-[var(--font-sans)] text-[var(--color-muted)]">
        Loading…
      </main>
    )
  }

  return (
    <main className="flex min-h-dvh justify-center bg-[var(--color-bg)] px-4 py-10 font-[var(--font-sans)] text-[var(--color-text)]">
      <form
        onSubmit={onSubmit}
        className="flex w-full max-w-2xl flex-col gap-6 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6"
      >
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold">Complete your profile</h1>
          <p className="text-sm text-[var(--color-muted)]">
            An admin reviews your profile before you get access to the community.
          </p>
          {profile?.status === 'rejected' && (
            <p className="text-sm text-[var(--color-danger)]">
              Your last submission was not approved. Fix the items and submit again.
            </p>
          )}
        </div>

        <section className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm">
            Full name
            <input
              required
              value={form.full_name}
              onChange={(event) => setField('full_name', event.target.value)}
              className={inputClass}
            />
          </label>

          <label className="flex flex-col gap-1 text-sm">
            Handle
            <input
              required
              pattern="[a-z0-9_]{3,30}"
              title="3-30 lowercase letters, numbers or underscore"
              value={form.handle}
              onChange={(event) => setField('handle', event.target.value)}
              className={inputClass}
            />
            <span className="text-xs text-[var(--color-muted)]">Your profile lives at /u/&lt;handle&gt;.</span>
          </label>

          <label className="flex flex-col gap-1 text-sm">
            University
            <input
              required
              value={form.university}
              onChange={(event) => setField('university', event.target.value)}
              className={inputClass}
            />
          </label>

          <label className="flex flex-col gap-1 text-sm">
            Course
            <input
              required
              value={form.course}
              onChange={(event) => setField('course', event.target.value)}
              className={inputClass}
            />
          </label>

          <label className="flex flex-col gap-1 text-sm">
            Year
            <select
              required
              value={form.year}
              onChange={(event) => setField('year', event.target.value)}
              className={inputClass}
            >
              <option value="">Select year</option>
              {[1, 2, 3, 4, 5, 6].map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-sm">
            Graduation year
            <input
              type="number"
              required
              min={2000}
              max={2040}
              value={form.grad_year}
              onChange={(event) => setField('grad_year', event.target.value)}
              className={inputClass}
            />
          </label>
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="text-base font-semibold">About you</h2>

          <label className="flex flex-col gap-1 text-sm">
            Bio
            <textarea
              required
              maxLength={500}
              rows={3}
              value={form.bio}
              onChange={(event) => setField('bio', event.target.value)}
              className={inputClass}
            />
            <span className="self-end text-xs text-[var(--color-muted)]">{form.bio.length}/500</span>
          </label>

          <label className="flex flex-col gap-1 text-sm">
            Achievements (optional)
            <textarea
              maxLength={1000}
              rows={2}
              value={form.achievements}
              onChange={(event) => setField('achievements', event.target.value)}
              className={inputClass}
            />
          </label>
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm">
            LinkedIn URL
            <input
              type="url"
              required
              placeholder="https://linkedin.com/in/…"
              value={form.linkedin_url}
              onChange={(event) => setField('linkedin_url', event.target.value)}
              className={inputClass}
            />
          </label>

          <label className="flex flex-col gap-1 text-sm">
            GitHub URL
            <input
              type="url"
              required
              placeholder="https://github.com/…"
              value={form.github_url}
              onChange={(event) => setField('github_url', event.target.value)}
              className={inputClass}
            />
          </label>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="text-base font-semibold">Resume</h2>
          <input type="file" accept="application/pdf,.pdf" onChange={(event) => void onResumeChange(event)} />
          <p className="text-xs text-[var(--color-muted)]">
            PDF only, 1.5 MB max. {resumeUploaded ? 'Currently uploaded.' : 'Not uploaded yet.'}
          </p>
          {resumeError && <p className="text-sm text-[var(--color-danger)]">{resumeError}</p>}
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-base font-semibold">Skills</h2>
          <div className="flex flex-wrap gap-2">
            {skills.map((skill) => {
              const selected = mySkillIds.includes(skill.id)
              return (
                <button
                  key={skill.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => void toggleSkill(skill.id)}
                  className={
                    selected
                      ? 'rounded-full border border-[var(--color-primary)] bg-[var(--color-primary)] px-3 py-1 text-xs text-[var(--color-primary-text)]'
                      : 'rounded-full border border-[var(--color-border)] px-3 py-1 text-xs'
                  }
                >
                  {skill.name}
                </button>
              )
            })}
          </div>
          <div className="flex gap-2">
            <input
              value={newSkill}
              onChange={(event) => setNewSkill(event.target.value)}
              placeholder="Add a new skill"
              className={`${inputClass} flex-1`}
            />
            <button
              type="button"
              onClick={() => void addNewSkill()}
              className="rounded-[var(--radius-sm)] border border-[var(--color-border)] px-3 py-2 text-sm"
            >
              Add
            </button>
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-base font-semibold">Consents</h2>
          <p className="text-xs text-[var(--color-muted)]">Legal text version: {LEGAL.version}</p>

          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={consents.terms}
              onChange={(event) => setConsents((c) => ({ ...c, terms: event.target.checked }))}
            />
            <span>
              I accept the <LegalLink url={LEGAL.termsUrl}>Terms of Service</LegalLink> and{' '}
              <LegalLink url={LEGAL.privacyUrl}>Privacy Policy</LegalLink>.
            </span>
          </label>

          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={consents.age}
              onChange={(event) => setConsents((c) => ({ ...c, age: event.target.checked }))}
            />
            <span>I confirm that I am 18 or older.</span>
          </label>

          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={consents.confidentiality}
              onChange={(event) => setConsents((c) => ({ ...c, confidentiality: event.target.checked }))}
            />
            <span>
              I agree to keep client project briefs confidential (
              <LegalLink url={LEGAL.confidentialityUrl}>confidentiality terms</LegalLink>).
            </span>
          </label>

          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={consents.directory}
              onChange={(event) => setConsents((c) => ({ ...c, directory: event.target.checked }))}
            />
            <span>I allow other members to find me in the student directory. (Optional)</span>
          </label>
        </section>

        {missing.length > 0 && (
          <div role="alert" className="rounded-[var(--radius-sm)] border border-[var(--color-danger)] p-3 text-sm">
            <p className="font-medium">Still missing:</p>
            <ul className="list-disc pl-5">
              {missing.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        )}

        {error && (
          <p role="alert" className="text-sm text-[var(--color-danger)]">
            {error}
          </p>
        )}
        {saved && <p className="text-sm text-[var(--color-success)]">{saved}</p>}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={busy}
            className="rounded-[var(--radius-sm)] bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-[var(--color-primary-text)] disabled:opacity-60"
          >
            {busy ? 'Submitting…' : 'Submit for approval'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void saveProgress()}
            className="rounded-[var(--radius-sm)] border border-[var(--color-border)] px-4 py-2 text-sm"
          >
            Save progress
          </button>
          <button type="button" onClick={() => void signOut()} className="text-sm underline">
            Sign out
          </button>
        </div>
      </form>
    </main>
  )
}

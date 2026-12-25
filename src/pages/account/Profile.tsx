import { useEffect, useState, type FormEvent } from 'react'
import { Avatar } from '@astryxdesign/core/Avatar'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput'
import { Divider } from '@astryxdesign/core/Divider'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { FileInput } from '@astryxdesign/core/FileInput'
import { Grid } from '@astryxdesign/core/Grid'
import { Heading } from '@astryxdesign/core/Heading'
import { Link } from '@astryxdesign/core/Link'
import { List, ListItem } from '@astryxdesign/core/List'
import { Section } from '@astryxdesign/core/Section'
import { Selector } from '@astryxdesign/core/Selector'
import { HStack, Stack, VStack } from '@astryxdesign/core/Stack'
import { Switch } from '@astryxdesign/core/Switch'
import { Text } from '@astryxdesign/core/Text'
import { TextArea } from '@astryxdesign/core/TextArea'
import { TextInput } from '@astryxdesign/core/TextInput'
import { Token } from '@astryxdesign/core/Token'
import { useToast } from '@astryxdesign/core/Toast'
import { GitHubIcon, LinkedInIcon } from '@/components/icons/NavIcons.tsx'
import { DetailPageSkeleton } from '@/components/ui/Skeletons.tsx'
import { VerifiedBadge } from '@/components/ui/VerifiedBadge.tsx'
import { useAuth, type AvailabilityStatus, type GlobalRole } from '@/lib/authContext.ts'
import { LEGAL } from '@/lib/legal.ts'
import {
  GITHUB_PATTERN,
  LINKEDIN_PATTERN,
  MAX_RESUME_BYTES,
  validateResumeFile,
} from '@/lib/onboardingValidation.ts'
import { AVAILABILITY_META, AVAILABILITY_OPTIONS } from '@/lib/skillMatch.ts'
import { supabase } from '@/lib/supabase.ts'

type ContributorSummary = {
  completed_projects: number
  active_projects: number
  review_count: number
  avg_rating: number | null
  shipped_projects: Array<{ title: string; slug: string; role: string }>
}

type Skill = { id: number; name: string }

type ReviewRow = {
  id: string
  rating: number | null
  comment: string | null
  created_at: string
}

type HideableField =
  | 'bio'
  | 'university'
  | 'course'
  | 'year'
  | 'grad_year'
  | 'linkedin_url'
  | 'github_url'
  | 'achievements'
  | 'skills'
  | 'availability'
  | 'weekly_hours'

type EditFormState = {
  bio: string
  university: string
  course: string
  year: string
  grad_year: string
  linkedin_url: string
  github_url: string
  achievements: string
  availability: AvailabilityStatus
  weekly_hours: string
}

const ROLE_LABELS: Record<GlobalRole, string> = {
  contributor: 'Contributor',
  lead: 'Lead',
  exec_pm: 'EPM',
  admin: 'Admin',
}

const YEAR_OPTIONS = ['1', '2', '3', '4', '5', '6'].map((y) => ({
  value: y,
  label: `Year ${y}`,
}))

export default function Profile() {
  const { profile, session, refreshProfile } = useAuth()
  const showToast = useToast()
  const userId = profile?.id

  const [isEditing, setIsEditing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const [skills, setSkills] = useState<Skill[]>([])
  const [mySkillIds, setMySkillIds] = useState<number[]>([])
  const [newSkill, setNewSkill] = useState('')
  const [skillBusy, setSkillBusy] = useState(false)

  const [reviews, setReviews] = useState<ReviewRow[]>([])
  const [summary, setSummary] = useState<ContributorSummary | null>(null)

  const [resumeFile, setResumeFile] = useState<File | null>(null)
  const [resumeUploaded, setResumeUploaded] = useState(false)
  const [resumeBusy, setResumeBusy] = useState(false)
  const [resumeError, setResumeError] = useState<string | null>(null)
  const [resumeSuccess, setResumeSuccess] = useState<string | null>(null)

  const [directoryOverride, setDirectoryOverride] = useState<boolean | null>(null)
  const directoryVisible = directoryOverride ?? Boolean(profile?.directory_visible)
  const [directoryBusy, setDirectoryBusy] = useState(false)

  const [hiddenFields, setHiddenFields] = useState<HideableField[]>(
    (profile?.hidden_fields ?? []) as HideableField[],
  )

  const [form, setForm] = useState<EditFormState>({
    bio: profile?.bio ?? '',
    university: profile?.university ?? '',
    course: profile?.course ?? '',
    year: profile?.year ? String(profile.year) : '',
    grad_year: profile?.grad_year ? String(profile.grad_year) : '',
    linkedin_url: profile?.linkedin_url ?? '',
    github_url: profile?.github_url ?? '',
    achievements: profile?.achievements ?? '',
    availability: profile?.availability ?? 'available',
    weekly_hours: profile?.weekly_hours !== null && profile?.weekly_hours !== undefined ? String(profile.weekly_hours) : '',
  })

  function seedFromProfile() {
    if (!profile) return
    setDirectoryOverride(null)
    setHiddenFields((profile.hidden_fields ?? []) as HideableField[])
    setForm({
      bio: profile.bio ?? '',
      university: profile.university ?? '',
      course: profile.course ?? '',
      year: profile.year ? String(profile.year) : '',
      grad_year: profile.grad_year ? String(profile.grad_year) : '',
      linkedin_url: profile.linkedin_url ?? '',
      github_url: profile.github_url ?? '',
      achievements: profile.achievements ?? '',
      availability: profile.availability ?? 'available',
      weekly_hours:
        profile.weekly_hours !== null && profile.weekly_hours !== undefined
          ? String(profile.weekly_hours)
          : '',
    })
  }

  useEffect(() => {
    if (!userId) return

    let cancelled = false
    void (async () => {
      const [skillsRes, mineRes, resumeRes, reviewsRes, summaryRes] = await Promise.all([
        supabase.from('skills').select('id, name').order('name'),
        supabase.from('profile_skills').select('skill_id').eq('user_id', userId),
        supabase.from('resumes').select('storage_path').eq('user_id', userId).maybeSingle(),
        supabase
          .from('reviews')
          .select('id, rating, comment, created_at')
          .eq('reviewee_id', userId)
          .order('created_at', { ascending: false }),
        profile?.handle
          ? supabase.rpc('get_contributor_summary', { p_handle: profile.handle })
          : Promise.resolve({ data: null, error: null }),
      ])
      if (cancelled) return

      if (skillsRes.data) setSkills(skillsRes.data as Skill[])
      if (mineRes.data) setMySkillIds(mineRes.data.map((r) => r.skill_id as number))
      setResumeUploaded(Boolean(resumeRes.data))
      // Gracefully ignore missing reviews table if not migrated yet.
      if (!reviewsRes.error && reviewsRes.data) {
        setReviews(reviewsRes.data as ReviewRow[])
      }
      if (!summaryRes.error && Array.isArray(summaryRes.data) && summaryRes.data[0]) {
        const row = summaryRes.data[0] as ContributorSummary
        setSummary({
          completed_projects: Number(row.completed_projects ?? 0),
          active_projects: Number(row.active_projects ?? 0),
          review_count: Number(row.review_count ?? 0),
          avg_rating: row.avg_rating !== null ? Number(row.avg_rating) : null,
          shipped_projects: Array.isArray(row.shipped_projects) ? row.shipped_projects : [],
        })
      }
    })()

    return () => {
      cancelled = true
    }
  }, [userId, profile?.handle])

  if (!profile) {
    return <DetailPageSkeleton />
  }

  const mySkills = skills.filter((s) => mySkillIds.includes(s.id))
  const availableSkills = skills.filter((s) => !mySkillIds.includes(s.id))

  function setField<K extends keyof EditFormState>(key: K, value: EditFormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  function isFieldHidden(field: HideableField): boolean {
    return hiddenFields.includes(field)
  }

  function toggleHiddenField(field: HideableField, hidden: boolean) {
    setHiddenFields((prev) =>
      hidden ? (prev.includes(field) ? prev : [...prev, field]) : prev.filter((f) => f !== field),
    )
  }

  async function copyShareLink() {
    if (!profile?.handle) return
    const link = `${window.location.origin}/u/${profile.handle}`
    try {
      await navigator.clipboard.writeText(link)
      showToast({ body: 'Profile link copied', uniqueID: 'copy-link' })
    } catch {
      showToast({ body: 'Could not copy profile link', type: 'error', uniqueID: 'copy-link' })
    }
  }

  async function handleDirectoryToggle(nextVal: boolean) {
    if (!userId) return
    setError(null)
    setDirectoryOverride(nextVal)
    setDirectoryBusy(true)
    try {
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ directory_visible: nextVal })
        .eq('id', userId)
      if (updateError) {
        setDirectoryOverride(null)
        showToast({ body: updateError.message, type: 'error', uniqueID: 'dir-toggle' })
        return
      }

      const { error: consentError } = await supabase.from('consents').insert({
        user_id: userId,
        kind: 'directory',
        version: LEGAL.version,
        granted: nextVal,
      })
      if (consentError) {
        setDirectoryOverride(null)
        showToast({ body: consentError.message, type: 'error', uniqueID: 'dir-toggle' })
        return
      }

      await refreshProfile()
      setDirectoryOverride(null)
      showToast({
        body: nextVal ? 'Visible in directory' : 'Hidden from directory',
        uniqueID: 'dir-toggle',
      })
    } finally {
      setDirectoryBusy(false)
    }
  }

  async function addSkillById(skillId: number) {
    if (!userId || mySkillIds.includes(skillId)) return
    setError(null)
    setMySkillIds((prev) => (prev.includes(skillId) ? prev : [...prev, skillId]))
    const { error: insertError } = await supabase
      .from('profile_skills')
      .insert({ user_id: userId, skill_id: skillId })
    if (insertError) {
      setMySkillIds((prev) => prev.filter((id) => id !== skillId))
      showToast({ body: insertError.message, type: 'error', uniqueID: 'skill-err' })
    }
  }

  async function removeSkillById(skillId: number) {
    if (!userId) return
    setError(null)
    setMySkillIds((prev) => prev.filter((id) => id !== skillId))
    const { error: deleteError } = await supabase
      .from('profile_skills')
      .delete()
      .eq('user_id', userId)
      .eq('skill_id', skillId)
    if (deleteError) {
      setMySkillIds((prev) => (prev.includes(skillId) ? prev : [...prev, skillId]))
      showToast({ body: deleteError.message, type: 'error', uniqueID: 'skill-err' })
    }
  }

  async function handleAddNewSkill() {
    const name = newSkill.trim()
    if (!name || !userId) return
    setError(null)
    setSkillBusy(true)
    try {
      const { data, error: rpcError } = await supabase.rpc('add_skill', { skill_name: name })
      if (rpcError) {
        setError(rpcError.message)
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
        if (!insertError) {
          setMySkillIds((prev) => [...prev, skillId])
        }
      }
    } finally {
      setSkillBusy(false)
    }
  }

  async function handleResumeSelect(selected: File | File[] | null) {
    const file = Array.isArray(selected) ? (selected[0] ?? null) : selected
    setResumeFile(file)
    setResumeError(null)
    setResumeSuccess(null)
    if (!file || !userId) return

    const validationError = await validateResumeFile(file)
    if (validationError) {
      setResumeError(validationError)
      return
    }

    setResumeBusy(true)
    try {
      const path = `${userId}/resume.pdf`
      const { error: uploadError } = await supabase.storage
        .from('resumes')
        .upload(path, file, { contentType: 'application/pdf', upsert: true })
      if (uploadError) {
        setResumeError(uploadError.message)
        return
      }

      const { error: rowError } = await supabase
        .from('resumes')
        .upsert({ user_id: userId, storage_path: path })
      if (rowError) {
        setResumeError(rowError.message)
        return
      }

      setResumeUploaded(true)
      setResumeSuccess('Resume updated.')
    } finally {
      setResumeBusy(false)
    }
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!userId) return

    setError(null)

    const linkedin = form.linkedin_url.trim()
    const github = form.github_url.trim()
    if (linkedin && !LINKEDIN_PATTERN.test(linkedin)) {
      setError('LinkedIn URL must start with https://linkedin.com/ or https://www.linkedin.com/.')
      return
    }
    if (github && !GITHUB_PATTERN.test(github)) {
      setError('GitHub URL must start with https://github.com/.')
      return
    }

    const parsedHours =
      form.weekly_hours.trim() === '' ? null : Number.parseInt(form.weekly_hours.trim(), 10)
    if (
      parsedHours !== null &&
      (!Number.isInteger(parsedHours) || parsedHours < 0 || parsedHours > 60)
    ) {
      setError('Weekly hours must be a whole number between 0 and 60.')
      return
    }

    setSaving(true)
    try {
      const { error: updateError } = await supabase
        .from('profiles')
        .update({
          bio: form.bio.trim() || null,
          university: form.university.trim() || null,
          course: form.course.trim() || null,
          year: form.year ? Number(form.year) : null,
          grad_year: form.grad_year ? Number(form.grad_year) : null,
          linkedin_url: linkedin || null,
          github_url: github || null,
          achievements: form.achievements.trim() || null,
          availability: form.availability,
          weekly_hours: parsedHours,
          hidden_fields: hiddenFields,
        })
        .eq('id', userId)

      if (updateError) {
        setError(updateError.message)
        return
      }

      await refreshProfile()
      setIsEditing(false)
      showToast({ body: 'Profile updated', uniqueID: 'profile-save' })
    } finally {
      setSaving(false)
    }
  }

  function handleCancelEdit() {
    seedFromProfile()
    setError(null)
    setIsEditing(false)
  }

  const memberSince = new Date(profile.created_at).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
  })

  return (
    <Section width="100%" variant="transparent" padding={0}>
      <VStack gap={8}>
        <Card padding={6}>
          <HStack gap={4} hAlign="between" vAlign="center" wrap="wrap">
            <HStack gap={4} vAlign="center">
              <Avatar
                src={profile.avatar_url ?? undefined}
                name={profile.full_name ?? profile.handle ?? 'Contributor'}
                size="lg"
              />
              <VStack gap={1}>
                <HStack gap={2} vAlign="center" wrap="wrap">
                  <Heading level={1}>{profile.full_name ?? 'No name'}</Heading>
                  {profile.status === 'active' ? (
                    <VerifiedBadge />
                  ) : (
                    <Badge variant="neutral" label="Pending verification" />
                  )}
                  <Badge variant="info" label={ROLE_LABELS[profile.global_role]} />
                  {profile.availability && (
                    <Badge
                      variant={AVAILABILITY_META[profile.availability].variant}
                      label={
                        profile.weekly_hours !== null && profile.weekly_hours !== undefined
                          ? `${AVAILABILITY_META[profile.availability].label} · ${profile.weekly_hours}h/wk`
                          : AVAILABILITY_META[profile.availability].label
                      }
                    />
                  )}
                </HStack>
                <HStack gap={2} vAlign="center" wrap="wrap">
                  <Text type="code" color="secondary">
                    @{profile.handle ?? 'member'}
                  </Text>
                  <Text type="supporting" color="secondary" hasTabularNumbers>
                    Member since {memberSince}
                  </Text>
                </HStack>
              </VStack>
            </HStack>

            <HStack gap={2} wrap="wrap">
              {!isEditing && (
                <Button
                  label="Edit profile"
                  variant="primary"
                  onClick={() => {
                    seedFromProfile()
                    setError(null)
                    setIsEditing(true)
                  }}
                />
              )}
              {profile.handle && (
                <Button
                  label="Copy profile link"
                  variant="secondary"
                  onClick={() => void copyShareLink()}
                />
              )}
            </HStack>
          </HStack>
        </Card>

        {error && (
          <Banner
            status="error"
            title={error}
            isDismissable
            onDismiss={() => setError(null)}
          />
        )}

        {isEditing ? (
          <form onSubmit={(event) => void handleSave(event)}>
            <VStack gap={6}>
            <Section padding={5}>
              <VStack gap={4}>
                <Heading level={2}>Identity & directory</Heading>
                <TextInput
                  label="Handle"
                  value={profile.handle ?? ''}
                  isReadOnly
                  description="Handle is locked and cannot be changed."
                />
                <Switch
                  label="Show my profile in the contributor directory"
                  description="Toggling this updates your directory consent record."
                  value={directoryVisible}
                  isLoading={directoryBusy}
                  onChange={(nextVal) => void handleDirectoryToggle(nextVal)}
                />
                <Grid columns={{ minWidth: 240, max: 2 }} gap={4}>
                  <VStack gap={2}>
                    <Selector
                      label="Availability"
                      value={form.availability}
                      options={AVAILABILITY_OPTIONS}
                      onChange={(val) => {
                        if (val) setField('availability', val as AvailabilityStatus)
                      }}
                    />
                    <CheckboxInput
                      label="Hide availability from directory"
                      size="sm"
                      value={isFieldHidden('availability')}
                      onChange={(checked) => toggleHiddenField('availability', checked)}
                    />
                  </VStack>
                  <VStack gap={2}>
                    <TextInput
                      label="Weekly capacity (hours)"
                      isOptional
                      inputMode="numeric"
                      placeholder="e.g. 12"
                      description="0 to 60 hours/week."
                      value={form.weekly_hours}
                      onChange={(val) => setField('weekly_hours', val)}
                    />
                    <CheckboxInput
                      label="Hide weekly hours from directory"
                      size="sm"
                      value={isFieldHidden('weekly_hours')}
                      onChange={(checked) => toggleHiddenField('weekly_hours', checked)}
                    />
                  </VStack>
                </Grid>
              </VStack>
            </Section>

            <Section padding={5}>
              <VStack gap={4}>
                <Heading level={2}>About & academics</Heading>

                <VStack gap={2}>
                  <TextArea
                    label="Bio"
                    value={form.bio}
                    maxLength={500}
                    rows={3}
                    onChange={(val) => setField('bio', val)}
                  />
                  <CheckboxInput
                    label="Hide bio from directory"
                    size="sm"
                    value={isFieldHidden('bio')}
                    onChange={(checked) => toggleHiddenField('bio', checked)}
                  />
                </VStack>

                <Grid columns={{ minWidth: 260, max: 2 }} gap={4}>
                  <VStack gap={2}>
                    <TextInput
                      label="University"
                      value={form.university}
                      onChange={(val) => setField('university', val)}
                    />
                    <CheckboxInput
                      label="Hide university from directory"
                      size="sm"
                      value={isFieldHidden('university')}
                      onChange={(checked) => toggleHiddenField('university', checked)}
                    />
                  </VStack>

                  <VStack gap={2}>
                    <TextInput
                      label="Course"
                      value={form.course}
                      onChange={(val) => setField('course', val)}
                    />
                    <CheckboxInput
                      label="Hide course from directory"
                      size="sm"
                      value={isFieldHidden('course')}
                      onChange={(checked) => toggleHiddenField('course', checked)}
                    />
                  </VStack>

                  <VStack gap={2}>
                    <Selector
                      label="Year"
                      value={form.year || undefined}
                      options={YEAR_OPTIONS}
                      placeholder="Select year"
                      onChange={(val) => setField('year', val ?? '')}
                    />
                    <CheckboxInput
                      label="Hide year from directory"
                      size="sm"
                      value={isFieldHidden('year')}
                      onChange={(checked) => toggleHiddenField('year', checked)}
                    />
                  </VStack>

                  <VStack gap={2}>
                    <TextInput
                      label="Graduation year"
                      inputMode="numeric"
                      value={form.grad_year}
                      onChange={(val) => setField('grad_year', val)}
                    />
                    <CheckboxInput
                      label="Hide graduation year from directory"
                      size="sm"
                      value={isFieldHidden('grad_year')}
                      onChange={(checked) => toggleHiddenField('grad_year', checked)}
                    />
                  </VStack>
                </Grid>

                <VStack gap={2}>
                  <TextArea
                    label="Achievements"
                    isOptional
                    value={form.achievements}
                    maxLength={1000}
                    rows={3}
                    onChange={(val) => setField('achievements', val)}
                  />
                  <CheckboxInput
                    label="Hide achievements from directory"
                    size="sm"
                    value={isFieldHidden('achievements')}
                    onChange={(checked) => toggleHiddenField('achievements', checked)}
                  />
                </VStack>
              </VStack>
            </Section>

            <Section padding={5}>
              <VStack gap={4}>
                <Heading level={2}>Links</Heading>
                <Grid columns={{ minWidth: 260, max: 2 }} gap={4}>
                  <VStack gap={2}>
                    <TextInput
                      label="LinkedIn URL"
                      type="url"
                      placeholder="https://linkedin.com/in/…"
                      value={form.linkedin_url}
                      onChange={(val) => setField('linkedin_url', val)}
                    />
                    <CheckboxInput
                      label="Hide LinkedIn from directory"
                      size="sm"
                      value={isFieldHidden('linkedin_url')}
                      onChange={(checked) => toggleHiddenField('linkedin_url', checked)}
                    />
                  </VStack>

                  <VStack gap={2}>
                    <TextInput
                      label="GitHub URL"
                      type="url"
                      placeholder="https://github.com/…"
                      value={form.github_url}
                      onChange={(val) => setField('github_url', val)}
                    />
                    <CheckboxInput
                      label="Hide GitHub from directory"
                      size="sm"
                      value={isFieldHidden('github_url')}
                      onChange={(checked) => toggleHiddenField('github_url', checked)}
                    />
                  </VStack>
                </Grid>
              </VStack>
            </Section>

            <Section padding={5}>
              <VStack gap={4}>
                <Heading level={2}>Skills</Heading>

                <HStack gap={2} wrap="wrap">
                  {mySkills.length > 0 ? (
                    mySkills.map((skill) => (
                      <Token
                        key={skill.id}
                        label={skill.name}
                        color="blue"
                        onRemove={() => void removeSkillById(skill.id)}
                      />
                    ))
                  ) : (
                    <Text color="secondary">No skills selected yet.</Text>
                  )}
                </HStack>

                <HStack gap={2} vAlign="end">
                  <TextInput
                    label="Add a skill"
                    placeholder="e.g. TypeScript, PostgreSQL"
                    value={newSkill}
                    onChange={setNewSkill}
                    onEnter={() => void handleAddNewSkill()}
                  />
                  <Button
                    label="Add skill"
                    variant="secondary"
                    isLoading={skillBusy}
                    onClick={() => void handleAddNewSkill()}
                  />
                </HStack>

                {availableSkills.length > 0 && (
                  <VStack gap={2}>
                    <Text type="supporting" color="secondary">
                      Suggested skills
                    </Text>
                    <HStack gap={2} wrap="wrap">
                      {availableSkills.slice(0, 16).map((skill) => (
                        <Token
                          key={skill.id}
                          label={skill.name}
                          onClick={() => void addSkillById(skill.id)}
                        />
                      ))}
                    </HStack>
                  </VStack>
                )}

                <CheckboxInput
                  label="Hide skills from directory"
                  size="sm"
                  value={isFieldHidden('skills')}
                  onChange={(checked) => toggleHiddenField('skills', checked)}
                />
              </VStack>
            </Section>

            <Section padding={5}>
              <VStack gap={3}>
                <Heading level={2}>Resume</Heading>
                <FileInput
                  label="Replace resume (PDF, max 5 MB)"
                  description={
                    resumeUploaded
                      ? 'A resume is currently on file. Choose a new PDF to replace it.'
                      : 'No resume uploaded yet.'
                  }
                  accept="application/pdf,.pdf"
                  maxSize={MAX_RESUME_BYTES}
                  value={resumeFile}
                  isLoading={resumeBusy}
                  status={
                    resumeError
                      ? { type: 'error', message: resumeError }
                      : resumeSuccess
                        ? { type: 'success', message: resumeSuccess }
                        : undefined
                  }
                  onChange={(files) => void handleResumeSelect(files)}
                />
              </VStack>
            </Section>

            <HStack gap={3}>
              <Button label="Save changes" type="submit" variant="primary" isLoading={saving} />
              <Button
                label="Cancel"
                variant="secondary"
                isDisabled={saving}
                onClick={handleCancelEdit}
              />
            </HStack>
            </VStack>
          </form>
        ) : (
          <Stack className="grid grid-cols-1 lg:grid-cols-[1.6fr_1fr] gap-5 items-start">
            <VStack gap={5}>
              <Card padding={5}>
                <VStack gap={4}>
                  <VStack gap={1.5}>
                    <Heading level={2}>About</Heading>
                    <Text color={profile.bio ? 'primary' : 'secondary'}>
                      {profile.bio ?? 'No bio added yet.'}
                    </Text>
                  </VStack>

                  {profile.achievements && (
                    <>
                      <Divider />
                      <VStack gap={1}>
                        <Text type="label" color="secondary">
                          Achievements
                        </Text>
                        <Text>{profile.achievements}</Text>
                      </VStack>
                    </>
                  )}
                </VStack>
              </Card>

              <Card padding={5}>
                <VStack gap={3}>
                  <Heading level={2}>Skills</Heading>
                  {mySkills.length > 0 ? (
                    <HStack gap={2} wrap="wrap">
                      {mySkills.map((skill) => (
                        <Token key={skill.id} label={skill.name} />
                      ))}
                    </HStack>
                  ) : (
                    <EmptyState
                      isCompact
                      title="No skills added"
                      description="Add your core technologies so project leads can discover you."
                      actions={
                        <Button
                          label="Add skills"
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            seedFromProfile()
                            setError(null)
                            setIsEditing(true)
                          }}
                        />
                      }
                    />
                  )}
                </VStack>
              </Card>

              {summary && (
                <Card padding={5}>
                  <VStack gap={4}>
                    <Heading level={2}>Shipped track record</Heading>
                    <Grid columns={{ minWidth: 120, max: 3 }} gap={3}>
                      <VStack gap={0.5}>
                        <Text type="label" color="secondary">
                          Completed
                        </Text>
                        <Text className="kpi-value">{summary.completed_projects}</Text>
                      </VStack>
                      <VStack gap={0.5}>
                        <Text type="label" color="secondary">
                          Active builds
                        </Text>
                        <Text className="kpi-value">{summary.active_projects}</Text>
                      </VStack>
                      <VStack gap={0.5}>
                        <Text type="label" color="secondary">
                          Avg rating
                        </Text>
                        <Text className="kpi-value">
                          {summary.avg_rating !== null ? `${summary.avg_rating}/5` : '—'}
                        </Text>
                      </VStack>
                    </Grid>
                    {summary.shipped_projects.length > 0 && (
                      <>
                        <Divider />
                        <List hasDividers edge="flush">
                          {summary.shipped_projects.map((proj) => (
                            <ListItem
                              key={proj.slug}
                              label={
                                <Link href={`/projects/${proj.slug}`} weight="semibold" color="primary">
                                  {proj.title}
                                </Link>
                              }
                              endContent={<Badge variant="neutral" label={proj.role} />}
                            />
                          ))}
                        </List>
                      </>
                    )}
                  </VStack>
                </Card>
              )}

              <Card padding={5}>
                <VStack gap={3}>
                  <Heading level={2}>Received reviews</Heading>
                  {reviews.length > 0 ? (
                    <List hasDividers edge="flush">
                      {reviews.map((review) => (
                        <ListItem
                          key={review.id}
                          label={review.rating !== null ? `Rating: ${review.rating}/5` : 'Review'}
                          description={
                            <Text type="supporting" color="secondary">
                              {review.comment ?? 'No comment provided.'}
                            </Text>
                          }
                          endContent={
                            <Text type="supporting" color="secondary" hasTabularNumbers>
                              {new Date(review.created_at).toLocaleDateString()}
                            </Text>
                          }
                        />
                      ))}
                    </List>
                  ) : (
                    <EmptyState
                      isCompact
                      title="No reviews yet"
                      description="Completed project reviews from Leads and EPMs appear here."
                    />
                  )}
                </VStack>
              </Card>
            </VStack>

            <VStack gap={5}>
              <Card padding={5}>
                <VStack gap={3}>
                  <Heading level={2}>Academic</Heading>
                  <VStack gap={2}>
                    <VStack gap={0.5}>
                      <Text type="label" color="secondary">
                        University
                      </Text>
                      <Text color={profile.university ? 'primary' : 'secondary'}>
                        {profile.university ?? '—'}
                      </Text>
                    </VStack>
                    <VStack gap={0.5}>
                      <Text type="label" color="secondary">
                        Course
                      </Text>
                      <Text color={profile.course ? 'primary' : 'secondary'}>
                        {profile.course ?? '—'}
                      </Text>
                    </VStack>
                    <HStack gap={4} wrap="wrap">
                      <VStack gap={0.5}>
                        <Text type="label" color="secondary">
                          Year
                        </Text>
                        <Text color={profile.year ? 'primary' : 'secondary'} hasTabularNumbers>
                          {profile.year ? `Year ${profile.year}` : '—'}
                        </Text>
                      </VStack>
                      <VStack gap={0.5}>
                        <Text type="label" color="secondary">
                          Graduation year
                        </Text>
                        <Text
                          color={profile.grad_year ? 'primary' : 'secondary'}
                          hasTabularNumbers
                        >
                          {profile.grad_year ? String(profile.grad_year) : '—'}
                        </Text>
                      </VStack>
                    </HStack>
                  </VStack>
                </VStack>
              </Card>

              <Card padding={5}>
                <VStack gap={3}>
                  <Heading level={2}>Contact & links</Heading>
                  <VStack gap={2}>
                    <VStack gap={0.5}>
                      <Text type="label" color="secondary">
                        Email
                      </Text>
                      <Text>{session?.user.email ?? 'No email'}</Text>
                    </VStack>
                    <Divider />
                    <HStack gap={4} wrap="wrap">
                      {profile.linkedin_url && (
                        <HStack gap={1.5} vAlign="center">
                          <Text color="secondary">
                            <LinkedInIcon />
                          </Text>
                          <Link href={profile.linkedin_url} isExternalLink>
                            LinkedIn
                          </Link>
                        </HStack>
                      )}
                      {profile.github_url && (
                        <HStack gap={1.5} vAlign="center">
                          <Text color="secondary">
                            <GitHubIcon />
                          </Text>
                          <Link href={profile.github_url} isExternalLink>
                            GitHub
                          </Link>
                        </HStack>
                      )}
                      {!profile.linkedin_url && !profile.github_url && (
                        <Text type="supporting" color="secondary">
                          No links added.
                        </Text>
                      )}
                    </HStack>
                  </VStack>
                </VStack>
              </Card>

              <Card padding={5}>
                <VStack gap={3}>
                  <Heading level={2}>Directory visibility</Heading>
                  <Switch
                    label="Show my profile in the contributor directory"
                    description="Toggling this updates your directory consent record."
                    value={directoryVisible}
                    isLoading={directoryBusy}
                    onChange={(nextVal) => void handleDirectoryToggle(nextVal)}
                  />
                </VStack>
              </Card>
            </VStack>
          </Stack>
        )}
      </VStack>
    </Section>
  )
}

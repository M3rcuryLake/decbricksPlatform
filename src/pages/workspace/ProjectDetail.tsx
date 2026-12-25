import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { Avatar } from '@astryxdesign/core/Avatar'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Divider } from '@astryxdesign/core/Divider'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Grid } from '@astryxdesign/core/Grid'
import { Heading } from '@astryxdesign/core/Heading'
import { Link } from '@astryxdesign/core/Link'
import { List, ListItem } from '@astryxdesign/core/List'
import { Section } from '@astryxdesign/core/Section'
import { Selector } from '@astryxdesign/core/Selector'
import { Skeleton } from '@astryxdesign/core/Skeleton'
import { HStack, Stack, VStack } from '@astryxdesign/core/Stack'
import { Table } from '@astryxdesign/core/Table'
import { Text } from '@astryxdesign/core/Text'
import { TextArea } from '@astryxdesign/core/TextArea'
import { useToast } from '@astryxdesign/core/Toast'
import { Token } from '@astryxdesign/core/Token'
import { ClipboardIcon } from '@/components/icons/EmptyIcons.tsx'
import { DetailPageSkeleton, ListSkeleton, TableSkeleton } from '@/components/ui/Skeletons.tsx'
import { ProjectMilestonesCard } from '@/components/workspace/ProjectMilestonesCard.tsx'
import { useAuth, type AvailabilityStatus } from '@/lib/authContext.ts'
import { AVAILABILITY_META, computeSkillMatch } from '@/lib/skillMatch.ts'
import { supabase } from '@/lib/supabase.ts'

type ProjectStatus = 'draft' | 'open' | 'in_progress' | 'paused' | 'completed'
type ProjectRole = 'lead' | 'exec_pm' | 'member'
type ApplicationStatus = 'pending' | 'accepted' | 'rejected' | 'withdrawn'

type ProjectRow = {
  id: string
  title: string
  slug: string
  status: ProjectStatus
  summary: string
  tech_stack: string[]
  member_slots: number
  created_at: string
  updated_at: string
}

type TeamMemberRow = {
  project_id: string
  user_id: string
  role: ProjectRole
  handle: string | null
  full_name: string | null
  avatar_url: string | null
}

type OwnApplicationRow = {
  id: string
  project_id: string
  user_id: string
  note: string
  status: ApplicationStatus
  created_at: string
  decided_at: string | null
}

type ProjectApplicantRow = {
  application_id: string
  user_id: string
  handle: string | null
  full_name: string | null
  note: string
  status: ApplicationStatus
  created_at: string
  has_resume: boolean
  availability?: AvailabilityStatus | null
  weekly_hours?: number | null
  active_project_count?: number | null
  skills?: string[] | null
}

type SubmittedReviewRow = {
  id: string
  reviewee_id: string
  rating: number
  comment: string | null
  created_at: string
}

const RATING_OPTIONS = ['1', '2', '3', '4', '5'].map((value) => ({
  value,
  label: `${value} / 5`,
}))

const APPLICATION_STATUS_META: Record<
  ApplicationStatus,
  { label: string; variant: 'info' | 'success' | 'error' | 'neutral' }
> = {
  pending: { label: 'Pending', variant: 'info' },
  accepted: { label: 'Accepted', variant: 'success' },
  rejected: { label: 'Rejected', variant: 'error' },
  withdrawn: { label: 'Withdrawn', variant: 'neutral' },
}

function formatDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

const STATUS_META: Record<
  ProjectStatus,
  { label: string; variant: 'neutral' | 'info' | 'success' | 'warning' }
> = {
  draft: { label: 'Draft', variant: 'neutral' },
  open: { label: 'Open', variant: 'success' },
  in_progress: { label: 'In progress', variant: 'info' },
  paused: { label: 'Paused', variant: 'warning' },
  completed: { label: 'Completed', variant: 'neutral' },
}

const ROLE_META: Record<ProjectRole, { label: string; variant: 'info' | 'purple' | 'neutral' }> = {
  lead: { label: 'Lead', variant: 'purple' },
  exec_pm: { label: 'EPM', variant: 'info' },
  member: { label: 'Member', variant: 'neutral' },
}

function NotFoundCard() {
  return (
    <Section maxWidth={640} variant="transparent" padding={0}>
      <Card padding={6}>
        <VStack gap={3}>
          <Heading level={1}>Project not found</Heading>
          <Text color="secondary">
            This project could not be found or is not available to your account.
          </Text>
          <HStack gap={2}>
            <Link href="/projects">Back to projects</Link>
          </HStack>
        </VStack>
      </Card>
    </Section>
  )
}

function RosterMemberRow({ member }: { member: TeamMemberRow }) {
  const roleMeta = ROLE_META[member.role]
  const displayName = member.full_name ?? (member.handle ? `@${member.handle}` : 'Member')

  return (
    <HStack gap={3} vAlign="center" hAlign="between" wrap="wrap">
      <HStack gap={3} vAlign="center">
        <Avatar src={member.avatar_url ?? undefined} name={displayName} size="sm" />
        <VStack gap={0.5}>
          {member.handle ? (
            <Link href={`/u/${member.handle}`} weight="semibold" color="primary">
              {member.full_name ?? `@${member.handle}`}
            </Link>
          ) : (
            <Text weight="semibold">{displayName}</Text>
          )}
          {member.handle && (
            <Text type="code" color="secondary">
              @{member.handle}
            </Text>
          )}
        </VStack>
      </HStack>
      <Badge variant={roleMeta.variant} label={roleMeta.label} />
    </HStack>
  )
}

type DetailState = {
  slug: string | null
  project: ProjectRow | null
  team: TeamMemberRow[]
  error: string | null
}

type BriefState = {
  projectId: string | null
  brief: string | null
  loading: boolean
  error: string | null
}

type OwnApplicationsState = {
  projectId: string | null
  rows: OwnApplicationRow[]
  loading: boolean
  error: string | null
}

type ApplicantsState = {
  projectId: string | null
  rows: ProjectApplicantRow[]
  loading: boolean
  error: string | null
}

type ReviewsState = {
  projectId: string | null
  rows: SubmittedReviewRow[]
  loading: boolean
  error: string | null
}

type FeedbackMessage = {
  status: 'success' | 'error'
  message: string
}

export default function ProjectDetail() {
  const { slug } = useParams<{ slug: string }>()
  const { profile } = useAuth()
  const showToast = useToast()

  const [detail, setDetail] = useState<DetailState>({
    slug: null,
    project: null,
    team: [],
    error: null,
  })

  const [briefState, setBriefState] = useState<BriefState>({
    projectId: null,
    brief: null,
    loading: false,
    error: null,
  })

  const [ownAppsState, setOwnAppsState] = useState<OwnApplicationsState>({
    projectId: null,
    rows: [],
    loading: false,
    error: null,
  })
  const [applyNote, setApplyNote] = useState('')
  const [applyBusy, setApplyBusy] = useState(false)
  const [withdrawBusy, setWithdrawBusy] = useState(false)

  const [applicantsState, setApplicantsState] = useState<ApplicantsState>({
    projectId: null,
    rows: [],
    loading: false,
    error: null,
  })
  const [decidingId, setDecidingId] = useState<string | null>(null)
  const [resumeLoadingId, setResumeLoadingId] = useState<string | null>(null)

  const [reviewsState, setReviewsState] = useState<ReviewsState>({
    projectId: null,
    rows: [],
    loading: false,
    error: null,
  })
  const [revieweeId, setRevieweeId] = useState('')
  const [reviewRating, setReviewRating] = useState('')
  const [reviewComment, setReviewComment] = useState('')
  const [reviewBusy, setReviewBusy] = useState(false)
  const [reviewFeedback, setReviewFeedback] = useState<FeedbackMessage | null>(null)

  useEffect(() => {
    if (!slug) return
    let cancelled = false

    void (async () => {
      const { data: projectData, error: projectError } = await supabase
        .from('projects')
        .select('id, title, slug, status, summary, tech_stack, member_slots, created_at, updated_at')
        .eq('slug', slug)
        .maybeSingle()

      if (cancelled) return

      if (projectError) {
        setDetail({ slug, project: null, team: [], error: projectError.message })
        return
      }

      if (!projectData) {
        setDetail({ slug, project: null, team: [], error: null })
        return
      }

      const project = projectData as ProjectRow
      const { data: teamData, error: teamError } = await supabase.rpc('list_project_team', {
        p_project_ids: [project.id],
      })

      if (cancelled) return

      if (teamError) {
        setDetail({ slug, project, team: [], error: teamError.message })
        return
      }

      setDetail({
        slug,
        project,
        team: (teamData ?? []) as TeamMemberRow[],
        error: null,
      })
    })()

    return () => {
      cancelled = true
    }
  }, [slug])

  const detailReady = Boolean(slug && detail.slug === slug)
  const project = detailReady ? detail.project : null
  const team = detailReady ? detail.team : []
  const isActiveUser = profile?.status === 'active'
  const isAdmin = profile?.global_role === 'admin'
  const myProjectRole = profile?.id
    ? (team.find((member) => member.user_id === profile.id)?.role ?? null)
    : null
  const isTeamMember = myProjectRole !== null
  const canReadBrief = Boolean(project && (isAdmin || isTeamMember))
  const isStaff = Boolean(
    project &&
      isActiveUser &&
      (isAdmin || myProjectRole === 'lead' || myProjectRole === 'exec_pm'),
  )
  const canLoadOwnApplications = Boolean(project && profile?.id && isActiveUser && !isTeamMember)
  const canReviewProject = Boolean(
    project &&
      profile?.id &&
      project.status === 'completed' &&
      (myProjectRole === 'lead' || myProjectRole === 'exec_pm'),
  )

  const refreshTeam = useCallback(async (projectId: string) => {
    const { data: teamData, error: teamError } = await supabase.rpc('list_project_team', {
      p_project_ids: [projectId],
    })
    if (teamError) return
    setDetail((prev) =>
      prev.project?.id === projectId
        ? { ...prev, team: (teamData ?? []) as TeamMemberRow[] }
        : prev,
    )
  }, [])

  const refreshOwnApplications = useCallback(async (projectId: string, userId: string) => {
    const { data, error } = await supabase
      .from('applications')
      .select('id, project_id, user_id, note, status, created_at, decided_at')
      .eq('project_id', projectId)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })

    if (error) {
      setOwnAppsState({ projectId, rows: [], loading: false, error: error.message })
      return
    }

    setOwnAppsState({
      projectId,
      rows: (data ?? []) as OwnApplicationRow[],
      loading: false,
      error: null,
    })
  }, [])

  const refreshApplicants = useCallback(async (projectId: string) => {
    const { data, error } = await supabase.rpc('list_project_applicants', {
      p_project: projectId,
    })

    if (error) {
      setApplicantsState({ projectId, rows: [], loading: false, error: error.message })
      return
    }

    setApplicantsState({
      projectId,
      rows: (data ?? []) as ProjectApplicantRow[],
      loading: false,
      error: null,
    })
  }, [])

  const refreshReviews = useCallback(async (projectId: string, reviewerId: string) => {
    const { data, error } = await supabase
      .from('reviews')
      .select('id, reviewee_id, rating, comment, created_at')
      .eq('project_id', projectId)
      .eq('reviewer_id', reviewerId)
      .order('created_at', { ascending: false })

    if (error) {
      setReviewsState({ projectId, rows: [], loading: false, error: error.message })
      return
    }

    setReviewsState({
      projectId,
      rows: (data ?? []) as SubmittedReviewRow[],
      loading: false,
      error: null,
    })
  }, [])

  useEffect(() => {
    if (!project || !canReadBrief) return
    let cancelled = false

    void (async () => {
      setBriefState({ projectId: project.id, brief: null, loading: true, error: null })
      const { data, error } = await supabase.rpc('get_project_brief', {
        p_project: project.id,
      })

      if (cancelled) return

      if (error) {
        setBriefState({ projectId: project.id, brief: null, loading: false, error: error.message })
        return
      }

      setBriefState({
        projectId: project.id,
        brief: typeof data === 'string' ? data : '',
        loading: false,
        error: null,
      })
    })()

    return () => {
      cancelled = true
    }
  }, [project, canReadBrief])

  useEffect(() => {
    if (!project || !profile?.id || !canLoadOwnApplications) return
    let cancelled = false

    void (async () => {
      setOwnAppsState({ projectId: project.id, rows: [], loading: true, error: null })
      const { data, error } = await supabase
        .from('applications')
        .select('id, project_id, user_id, note, status, created_at, decided_at')
        .eq('project_id', project.id)
        .eq('user_id', profile.id)
        .order('created_at', { ascending: false })

      if (cancelled) return

      if (error) {
        setOwnAppsState({ projectId: project.id, rows: [], loading: false, error: error.message })
        return
      }

      setOwnAppsState({
        projectId: project.id,
        rows: (data ?? []) as OwnApplicationRow[],
        loading: false,
        error: null,
      })
    })()

    return () => {
      cancelled = true
    }
  }, [project, profile?.id, canLoadOwnApplications])

  useEffect(() => {
    if (!project || !isStaff) return
    let cancelled = false

    void (async () => {
      setApplicantsState({ projectId: project.id, rows: [], loading: true, error: null })
      const { data, error } = await supabase.rpc('list_project_applicants', {
        p_project: project.id,
      })

      if (cancelled) return

      if (error) {
        setApplicantsState({
          projectId: project.id,
          rows: [],
          loading: false,
          error: error.message,
        })
        return
      }

      setApplicantsState({
        projectId: project.id,
        rows: (data ?? []) as ProjectApplicantRow[],
        loading: false,
        error: null,
      })
    })()

    return () => {
      cancelled = true
    }
  }, [project, isStaff])

  useEffect(() => {
    if (!project || !profile?.id || !canReviewProject) return
    let cancelled = false

    void (async () => {
      setReviewsState({ projectId: project.id, rows: [], loading: true, error: null })
      const { data, error } = await supabase
        .from('reviews')
        .select('id, reviewee_id, rating, comment, created_at')
        .eq('project_id', project.id)
        .eq('reviewer_id', profile.id)
        .order('created_at', { ascending: false })

      if (cancelled) return

      if (error) {
        setReviewsState({
          projectId: project.id,
          rows: [],
          loading: false,
          error: error.message,
        })
        return
      }

      setReviewsState({
        projectId: project.id,
        rows: (data ?? []) as SubmittedReviewRow[],
        loading: false,
        error: null,
      })
    })()

    return () => {
      cancelled = true
    }
  }, [project, profile?.id, canReviewProject])

  async function handleApply() {
    if (!project || !profile?.id || applyBusy) return
    const trimmedNote = applyNote.trim()
    const prevOwnApps = ownAppsState
    const prevNote = applyNote
    const optimisticRow: OwnApplicationRow = {
      id: `optimistic-${Date.now()}`,
      project_id: project.id,
      user_id: profile.id,
      note: trimmedNote,
      status: 'pending',
      created_at: new Date().toISOString(),
      decided_at: null,
    }

    setApplyBusy(true)
    setApplyNote('')
    setOwnAppsState({
      projectId: project.id,
      rows: [optimisticRow, ...prevOwnApps.rows],
      loading: false,
      error: null,
    })

    try {
      const { error } = await supabase.from('applications').insert({
        project_id: project.id,
        user_id: profile.id,
        note: trimmedNote,
      })

      if (error) {
        setOwnAppsState(prevOwnApps)
        setApplyNote(prevNote)
        showToast({ body: error.message, type: 'error', uniqueID: 'apply-project' })
        return
      }

      showToast({ body: 'Application submitted', uniqueID: 'apply-project' })
      await refreshOwnApplications(project.id, profile.id)
      if (isStaff) {
        await refreshApplicants(project.id)
      }
    } finally {
      setApplyBusy(false)
    }
  }

  async function handleWithdraw(applicationId: string) {
    if (!project || !profile?.id || withdrawBusy || applicationId.startsWith('optimistic-')) return
    const prevOwnApps = ownAppsState
    setWithdrawBusy(true)
    setOwnAppsState((prev) => ({
      ...prev,
      rows: prev.rows.map((row) =>
        row.id === applicationId ? { ...row, status: 'withdrawn' } : row,
      ),
    }))

    try {
      const { error } = await supabase
        .from('applications')
        .update({ status: 'withdrawn' })
        .eq('id', applicationId)

      if (error) {
        setOwnAppsState(prevOwnApps)
        showToast({ body: error.message, type: 'error', uniqueID: 'withdraw-app' })
        return
      }

      showToast({ body: 'Application withdrawn', uniqueID: 'withdraw-app' })
      await refreshOwnApplications(project.id, profile.id)
      if (isStaff) {
        await refreshApplicants(project.id)
      }
    } finally {
      setWithdrawBusy(false)
    }
  }

  async function handleViewResume(ownerId: string) {
    if (resumeLoadingId !== null) return
    setResumeLoadingId(ownerId)
    try {
      const { data, error } = await supabase.functions.invoke<{ url?: string }>(
        'sign-resume-url',
        { body: { owner_id: ownerId } },
      )
      if (error || !data?.url) {
        showToast({ body: 'Could not open applicant resume.', type: 'error', uniqueID: 'resume-err' })
        return
      }
      window.open(data.url, '_blank', 'noopener,noreferrer')
    } catch {
      showToast({ body: 'Could not open applicant resume.', type: 'error', uniqueID: 'resume-err' })
    } finally {
      setResumeLoadingId(null)
    }
  }

  async function handleDecide(row: ProjectApplicantRow, accept: boolean) {
    if (!project || decidingId !== null) return
    const prevApplicants = applicantsState
    const prevTeam = detail.team
    const nextStatus: ApplicationStatus = accept ? 'accepted' : 'rejected'

    setDecidingId(row.application_id)
    setApplicantsState((prev) => ({
      ...prev,
      rows: prev.rows.map((item) =>
        item.application_id === row.application_id ? { ...item, status: nextStatus } : item,
      ),
    }))
    if (accept) {
      setDetail((prev) => {
        if (prev.project?.id !== project.id) return prev
        if (prev.team.some((member) => member.user_id === row.user_id)) return prev
        return {
          ...prev,
          team: [
            ...prev.team,
            {
              project_id: project.id,
              user_id: row.user_id,
              role: 'member',
              handle: row.handle,
              full_name: row.full_name,
              avatar_url: null,
            },
          ],
        }
      })
    }

    try {
      const { data, error } = await supabase.rpc('decide_application', {
        p_application: row.application_id,
        p_accept: accept,
      })

      if (error) {
        setApplicantsState(prevApplicants)
        setDetail((prev) => (prev.project?.id === project.id ? { ...prev, team: prevTeam } : prev))
        const message = error.message.includes('project_full')
          ? 'All member slots for this project are already filled.'
          : error.message
        showToast({ body: message, type: 'error', uniqueID: 'decide-app' })
        return
      }

      showToast({
        body: accept ? 'Applicant accepted' : 'Applicant rejected',
        uniqueID: 'decide-app',
      })

      const notificationId =
        typeof data === 'string'
          ? data
          : data &&
              typeof data === 'object' &&
              'notification_id' in data &&
              typeof (data as { notification_id?: unknown }).notification_id === 'string'
            ? (data as { notification_id: string }).notification_id
            : null

      if (notificationId) {
        try {
          await supabase.functions.invoke('send-email', {
            body: { notification_id: notificationId },
          })
        } catch {
          // Best-effort email notification; decision already committed.
        }
      }

      await Promise.all([refreshTeam(project.id), refreshApplicants(project.id)])
    } finally {
      setDecidingId(null)
    }
  }

  async function handleSubmitReview() {
    if (!project || !profile?.id || reviewBusy) return
    const parsedRating = Number(reviewRating)
    if (!revieweeId) {
      setReviewFeedback({ status: 'error', message: 'Select a team member to review.' })
      return
    }
    if (!Number.isInteger(parsedRating) || parsedRating < 1 || parsedRating > 5) {
      setReviewFeedback({ status: 'error', message: 'Select a rating from 1 to 5.' })
      return
    }

    setReviewBusy(true)
    setReviewFeedback(null)
    try {
      const { error } = await supabase.from('reviews').insert({
        project_id: project.id,
        reviewer_id: profile.id,
        reviewee_id: revieweeId,
        rating: parsedRating,
        comment: reviewComment.trim(),
      })

      if (error) {
        setReviewFeedback({ status: 'error', message: error.message })
        return
      }

      setRevieweeId('')
      setReviewRating('')
      setReviewComment('')
      setReviewFeedback({ status: 'success', message: 'Review submitted.' })
      await refreshReviews(project.id, profile.id)
    } finally {
      setReviewBusy(false)
    }
  }

  if (!slug) {
    return <NotFoundCard />
  }

  if (!detailReady) {
    return <DetailPageSkeleton />
  }

  if (detail.error) {
    return (
      <Section width="100%" variant="transparent" padding={0}>
        <VStack gap={4}>
          <Banner status="error" title="Could not load project" description={detail.error} />
          <Link href="/projects">Back to projects</Link>
        </VStack>
      </Section>
    )
  }

  if (!project) {
    return <NotFoundCard />
  }

  const statusMeta = STATUS_META[project.status]
  const leads = team.filter((m) => m.role === 'lead')
  const epms = team.filter((m) => m.role === 'exec_pm')
  const members = team.filter((m) => m.role === 'member')
  const openSlots = Math.max(0, project.member_slots - members.length)
  const techStack = project.tech_stack ?? []
  const briefLoaded = briefState.projectId === project.id && !briefState.loading
  const ownAppsLoaded = ownAppsState.projectId === project.id && !ownAppsState.loading
  const latestApplication = ownAppsLoaded ? (ownAppsState.rows[0] ?? null) : null
  const hasLiveApplication =
    ownAppsLoaded &&
    ownAppsState.rows.some((app) => app.status === 'pending' || app.status === 'accepted')
  const showApplyCard =
    canLoadOwnApplications &&
    project.status === 'open' &&
    openSlots > 0 &&
    ownAppsLoaded &&
    !hasLiveApplication
  const showPendingCard = canLoadOwnApplications && latestApplication?.status === 'pending'
  const applicantsLoaded = applicantsState.projectId === project.id && !applicantsState.loading
  const reviewsLoaded = reviewsState.projectId === project.id && !reviewsState.loading
  const reviewedIds = new Set(reviewsState.rows.map((review) => review.reviewee_id))
  const reviewableMembers = profile?.id
    ? team.filter((member) => member.user_id !== profile.id && !reviewedIds.has(member.user_id))
    : []
  const revieweeOptions = reviewableMembers.map((member) => ({
    value: member.user_id,
    label: member.full_name
      ? member.handle
        ? `${member.full_name} (@${member.handle})`
        : member.full_name
      : member.handle
        ? `@${member.handle}`
        : 'Member',
  }))
  const teamByUserId = new Map(team.map((member) => [member.user_id, member]))

  const applicantColumns = [
    {
      key: 'applicant',
      header: 'Applicant',
      renderCell: (row: ProjectApplicantRow) => {
        const displayName = row.full_name ?? (row.handle ? `@${row.handle}` : 'Applicant')
        const availMeta = row.availability ? AVAILABILITY_META[row.availability] : null
        const match = computeSkillMatch(project.tech_stack, row.skills)
        return (
          <VStack gap={1}>
            <HStack gap={1.5} vAlign="center" wrap="wrap">
              {row.handle ? (
                <Link href={`/u/${row.handle}`} weight="semibold" color="primary">
                  {row.full_name ?? `@${row.handle}`}
                </Link>
              ) : (
                <Text weight="semibold">{displayName}</Text>
              )}
              {availMeta && <Badge variant={availMeta.variant} label={availMeta.label} />}
            </HStack>
            <HStack gap={2} vAlign="center" wrap="wrap">
              {row.handle && (
                <Text type="code" color="secondary">
                  @{row.handle}
                </Text>
              )}
              {row.weekly_hours !== null && row.weekly_hours !== undefined && (
                <Text type="supporting" color="secondary" hasTabularNumbers>
                  {row.weekly_hours}h/wk
                </Text>
              )}
              <Text type="supporting" color="secondary" hasTabularNumbers>
                {Number(row.active_project_count ?? 0)} active
              </Text>
              {match.total > 0 && (
                <Text type="code" color="secondary" hasTabularNumbers>
                  {match.matched}/{match.total} stack
                </Text>
              )}
            </HStack>
          </VStack>
        )
      },
    },
    {
      key: 'note',
      header: 'Note',
      renderCell: (row: ProjectApplicantRow) => (
        <Text color={row.note ? 'primary' : 'secondary'}>{row.note || '—'}</Text>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      renderCell: (row: ProjectApplicantRow) => {
        const meta = APPLICATION_STATUS_META[row.status]
        return <Badge variant={meta.variant} label={meta.label} />
      },
    },
    {
      key: 'created_at',
      header: 'Submitted',
      renderCell: (row: ProjectApplicantRow) => (
        <Text type="code" color="secondary" hasTabularNumbers>
          {formatDate(row.created_at)}
        </Text>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'end' as const,
      renderCell: (row: ProjectApplicantRow) => (
        <HStack gap={2} hAlign="end" wrap="wrap">
          {row.has_resume && (
            <Button
              label="View resume"
              size="sm"
              variant="ghost"
              isLoading={resumeLoadingId === row.user_id}
              isDisabled={resumeLoadingId !== null && resumeLoadingId !== row.user_id}
              onClick={() => void handleViewResume(row.user_id)}
            />
          )}
          {row.status === 'pending' && (
            <>
              <Button
                label="Accept"
                size="sm"
                variant="primary"
                isLoading={decidingId === row.application_id}
                isDisabled={decidingId !== null}
                onClick={() => void handleDecide(row, true)}
              />
              <Button
                label="Reject"
                size="sm"
                variant="destructive"
                isLoading={decidingId === row.application_id}
                isDisabled={decidingId !== null}
                onClick={() => void handleDecide(row, false)}
              />
            </>
          )}
        </HStack>
      ),
    },
  ]

  return (
    <Section width="100%" variant="transparent" padding={0}>
      <VStack gap={8}>
        <Link href="/projects" type="supporting">
          Back to projects
        </Link>

        <VStack gap={2}>
          <HStack gap={3} vAlign="center" wrap="wrap">
            <Heading level={1}>{project.title}</Heading>
            <Badge variant={statusMeta.variant} label={statusMeta.label} />
          </HStack>
          <HStack gap={3} vAlign="center" wrap="wrap">
            <Text type="code" color="secondary">
              {project.slug}
            </Text>
            <Text type="code" color="primary" hasTabularNumbers>
              {openSlots} / {project.member_slots} slots open
            </Text>
          </HStack>
        </VStack>

        <Section padding={5}>
          <VStack gap={4}>
            <VStack gap={1}>
              <Heading level={2}>Summary</Heading>
              <Text color={project.summary ? 'primary' : 'secondary'}>
                {project.summary || 'No public summary provided yet.'}
              </Text>
            </VStack>

            {techStack.length > 0 && (
              <>
                <Divider />
                <VStack gap={2}>
                  <Text type="label" color="secondary">
                    Tech stack
                  </Text>
                  <HStack gap={2} wrap="wrap">
                    {techStack.map((tech) => (
                      <Token key={tech} label={tech} />
                    ))}
                  </HStack>
                </VStack>
              </>
            )}
          </VStack>
        </Section>

        <Section padding={5}>
          <VStack gap={4}>
            <Heading level={2}>Project team</Heading>

            <VStack gap={3}>
              <VStack gap={2}>
                <Text type="label" color="secondary">
                  Lead
                </Text>
                {leads.length > 0 ? (
                  leads.map((m) => <RosterMemberRow key={m.user_id} member={m} />)
                ) : (
                  <Text type="supporting" color="disabled">
                    No Lead assigned
                  </Text>
                )}
              </VStack>

              <Divider />

              <VStack gap={2}>
                <Text type="label" color="secondary">
                  Executive PM
                </Text>
                {epms.length > 0 ? (
                  epms.map((m) => <RosterMemberRow key={m.user_id} member={m} />)
                ) : (
                  <Text type="supporting" color="disabled">
                    No EPM assigned
                  </Text>
                )}
              </VStack>

              <Divider />

              <VStack gap={2}>
                <Text type="label" color="secondary">
                  Members ({members.length} / {project.member_slots})
                </Text>
                {members.length > 0 ? (
                  <VStack gap={3}>
                    {members.map((m) => (
                      <RosterMemberRow key={m.user_id} member={m} />
                    ))}
                  </VStack>
                ) : (
                  <Text type="supporting" color="disabled">
                    No members allocated yet
                  </Text>
                )}
              </VStack>
            </VStack>
          </VStack>
        </Section>

        {!isActiveUser && !isTeamMember && project.status === 'open' && (
          <Banner
            status="info"
            title="Verification required to apply"
            description="You can browse open projects now. Once an admin verifies your profile, you will receive a Verified badge and can submit project applications."
          />
        )}

        {canLoadOwnApplications && ownAppsState.error && (
          <Banner
            status="error"
            title="Could not load your application status"
            description={ownAppsState.error}
          />
        )}

        {showPendingCard && latestApplication && (
          <Card padding={5}>
            <VStack gap={3}>
              <HStack gap={3} hAlign="between" vAlign="center" wrap="wrap">
                <Heading level={2}>Your application</Heading>
                <Badge variant="info" label="Application pending" />
              </HStack>
              <Text type="supporting" color="secondary" hasTabularNumbers>
                Submitted {formatDate(latestApplication.created_at)}
              </Text>
              {latestApplication.note && (
                <Text color="primary">{latestApplication.note}</Text>
              )}
              <HStack gap={2}>
                <Button
                  label="Withdraw application"
                  variant="secondary"
                  isLoading={withdrawBusy}
                  isDisabled={applyBusy || latestApplication.id.startsWith('optimistic-')}
                  onClick={() => void handleWithdraw(latestApplication.id)}
                />
              </HStack>
            </VStack>
          </Card>
        )}

        {showApplyCard && (
          <Card padding={5}>
            <VStack gap={4}>
              <VStack gap={1}>
                <Heading level={2}>Apply to project</Heading>
                <Text color="secondary">
                  Submit an application for review by the project Lead or EPM.
                </Text>
              </VStack>
              <TextArea
                label="Application note"
                isOptional
                description="Up to 1,000 characters."
                placeholder="Share relevant experience or why you want to join this project."
                value={applyNote}
                onChange={(value) => setApplyNote(value)}
                rows={3}
                maxLength={1000}
                htmlMaxLength={1000}
                width="100%"
                isDisabled={applyBusy}
              />
              <HStack gap={2}>
                <Button
                  label="Apply to project"
                  variant="primary"
                  isLoading={applyBusy}
                  onClick={() => void handleApply()}
                />
              </HStack>
            </VStack>
          </Card>
        )}

        {isStaff && (
          <Card padding={5}>
            <VStack gap={4}>
              <Heading level={2}>Applicants</Heading>
              {applicantsState.error ? (
                <Banner
                  status="error"
                  title="Could not load applicants"
                  description={applicantsState.error}
                />
              ) : !applicantsLoaded ? (
                <TableSkeleton rows={3} />
              ) : (
                <>
                  <Stack className="hidden md:flex" width="100%">
                    <Table
                      data={applicantsState.rows}
                      columns={applicantColumns}
                      idKey="application_id"
                      hasHover
                      emptyState={
                        <EmptyState
                          icon={<ClipboardIcon />}
                          title="No applications yet"
                          description="Applications submitted to this project will appear here."
                          isCompact
                        />
                      }
                    />
                  </Stack>

                  <Stack className="flex md:hidden" width="100%">
                    {applicantsState.rows.length === 0 ? (
                      <EmptyState
                        icon={<ClipboardIcon />}
                        title="No applications yet"
                        description="Applications submitted to this project will appear here."
                        isCompact
                      />
                    ) : (
                      <List hasDividers edge="flush">
                        {applicantsState.rows.map((row) => {
                          const displayName =
                            row.full_name ?? (row.handle ? `@${row.handle}` : 'Applicant')
                          const meta = APPLICATION_STATUS_META[row.status]
                          return (
                            <ListItem
                              key={row.application_id}
                              align="start"
                              label={
                                row.handle ? (
                                  <Link href={`/u/${row.handle}`} weight="semibold" color="primary">
                                    {row.full_name ?? `@${row.handle}`}
                                  </Link>
                                ) : (
                                  <Text weight="semibold">{displayName}</Text>
                                )
                              }
                              endContent={<Badge variant={meta.variant} label={meta.label} />}
                              description={
                                <VStack gap={2}>
                                  <HStack gap={2} wrap="wrap" vAlign="center">
                                    {row.handle && (
                                      <Text type="code" color="secondary">
                                        @{row.handle}
                                      </Text>
                                    )}
                                    <Text type="code" color="secondary" hasTabularNumbers>
                                      {formatDate(row.created_at)}
                                    </Text>
                                  </HStack>
                                  {row.note && <Text color="primary">{row.note}</Text>}
                                  {(row.has_resume || row.status === 'pending') && (
                                    <HStack gap={2} wrap="wrap">
                                      {row.has_resume && (
                                        <Button
                                          label="View resume"
                                          size="sm"
                                          variant="ghost"
                                          isLoading={resumeLoadingId === row.user_id}
                                          isDisabled={
                                            resumeLoadingId !== null &&
                                            resumeLoadingId !== row.user_id
                                          }
                                          onClick={() => void handleViewResume(row.user_id)}
                                        />
                                      )}
                                      {row.status === 'pending' && (
                                        <>
                                          <Button
                                            label="Accept"
                                            size="sm"
                                            variant="primary"
                                            isLoading={decidingId === row.application_id}
                                            isDisabled={decidingId !== null}
                                            onClick={() => void handleDecide(row, true)}
                                          />
                                          <Button
                                            label="Reject"
                                            size="sm"
                                            variant="destructive"
                                            isLoading={decidingId === row.application_id}
                                            isDisabled={decidingId !== null}
                                            onClick={() => void handleDecide(row, false)}
                                          />
                                        </>
                                      )}
                                    </HStack>
                                  )}
                                </VStack>
                              }
                            />
                          )
                        })}
                      </List>
                    )}
                  </Stack>
                </>
              )}
            </VStack>
          </Card>
        )}

        {canReviewProject && (
          <Card padding={5}>
            <VStack gap={4}>
              <VStack gap={1}>
                <Heading level={2}>Project Reviews</Heading>
                <Text color="secondary">
                  Review team members who collaborated on this completed project.
                </Text>
              </VStack>

              {reviewFeedback && (
                <Banner
                  status={reviewFeedback.status}
                  title={reviewFeedback.message}
                  isDismissable
                  onDismiss={() => setReviewFeedback(null)}
                />
              )}

              {reviewsState.error ? (
                <Banner
                  status="error"
                  title="Could not load your submitted reviews"
                  description={reviewsState.error}
                />
              ) : !reviewsLoaded ? (
                <ListSkeleton rows={2} />
              ) : (
                <>
                  {revieweeOptions.length > 0 ? (
                    <VStack gap={4}>
                      <Grid columns={{ minWidth: 220, max: 2 }} gap={4}>
                        <Selector
                          label="Team member"
                          placeholder="Select a team member"
                          options={revieweeOptions}
                          value={revieweeId || undefined}
                          onChange={(val) => setRevieweeId(val ?? '')}
                          isDisabled={reviewBusy}
                          isRequired
                        />
                        <Selector
                          label="Rating"
                          placeholder="Select a rating"
                          options={RATING_OPTIONS}
                          value={reviewRating || undefined}
                          onChange={(val) => setReviewRating(val ?? '')}
                          isDisabled={reviewBusy}
                          isRequired
                        />
                      </Grid>

                      <TextArea
                        label="Comment"
                        isOptional
                        description="Up to 1,000 characters."
                        placeholder="Share constructive feedback on this contributor's work."
                        value={reviewComment}
                        onChange={(value) => setReviewComment(value)}
                        rows={3}
                        maxLength={1000}
                        htmlMaxLength={1000}
                        width="100%"
                        isDisabled={reviewBusy}
                      />

                      <HStack gap={2}>
                        <Button
                          label="Submit review"
                          variant="primary"
                          isLoading={reviewBusy}
                          isDisabled={!revieweeId || !reviewRating}
                          onClick={() => void handleSubmitReview()}
                        />
                      </HStack>
                    </VStack>
                  ) : (
                    <Text type="supporting" color="secondary">
                      You have reviewed all other members on this project.
                    </Text>
                  )}

                  <Divider />

                  <VStack gap={2}>
                    <Text type="label" color="secondary">
                      Submitted reviews
                    </Text>
                    {reviewsState.rows.length > 0 ? (
                      <List hasDividers edge="flush">
                        {reviewsState.rows.map((review) => {
                          const reviewee = teamByUserId.get(review.reviewee_id)
                          const revieweeLabel = reviewee?.full_name
                            ? reviewee.handle
                              ? `${reviewee.full_name} (@${reviewee.handle})`
                              : reviewee.full_name
                            : reviewee?.handle
                              ? `@${reviewee.handle}`
                              : 'Team member'
                          return (
                            <ListItem
                              key={review.id}
                              label={revieweeLabel}
                              description={
                                <Text type="supporting" color="secondary">
                                  {review.comment || 'No comment provided.'}
                                </Text>
                              }
                              endContent={
                                <HStack gap={2} vAlign="center">
                                  <Badge variant="info" label={`${review.rating}/5`} />
                                  <Text type="code" color="secondary" hasTabularNumbers>
                                    {formatDate(review.created_at)}
                                  </Text>
                                </HStack>
                              }
                            />
                          )
                        })}
                      </List>
                    ) : (
                      <Text color="secondary">No reviews submitted yet.</Text>
                    )}
                  </VStack>
                </>
              )}
            </VStack>
          </Card>
        )}

        {canReadBrief && profile?.id && (
          <ProjectMilestonesCard
            projectId={project.id}
            currentUserId={profile.id}
            isManager={isStaff}
            team={team}
          />
        )}

        {canReadBrief ? (
          <Card padding={5}>
            <VStack gap={3}>
              <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
                <Heading level={2}>Confidential Project Brief</Heading>
                <Badge variant="warning" label="Confidential · Audited" />
              </HStack>
              <Text type="supporting" color="secondary">
                Access to this confidential brief is restricted to assigned project members and
                administrators, and every read is recorded in the audit log.
              </Text>
              <Divider />
              {!briefLoaded ? (
                <VStack gap={2}>
                  <Skeleton width="100%" height={16} radius={1} index={0} />
                  <Skeleton width="92%" height={16} radius={1} index={1} />
                  <Skeleton width="68%" height={16} radius={1} index={2} />
                </VStack>
              ) : briefState.error ? (
                <Banner
                  status="error"
                  title="Could not load confidential brief"
                  description={briefState.error}
                />
              ) : briefState.brief ? (
                <Text as="p" className="whitespace-pre-wrap">
                  {briefState.brief}
                </Text>
              ) : (
                <Text color="secondary">No confidential brief has been written yet.</Text>
              )}
            </VStack>
          </Card>
        ) : (
          <Card variant="muted" padding={5}>
            <VStack gap={1}>
              <Heading level={2}>Confidential Project Brief</Heading>
              <Text color="secondary">
                Confidential brief is available to assigned project members only.
              </Text>
            </VStack>
          </Card>
        )}
      </VStack>
    </Section>
  )
}

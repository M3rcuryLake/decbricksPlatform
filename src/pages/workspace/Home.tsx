import { useEffect, useState } from 'react'
import { useAuth } from '@/lib/authContext.ts'
import { supabase } from '@/lib/supabase.ts'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Grid } from '@astryxdesign/core/Grid'
import { Heading } from '@astryxdesign/core/Heading'
import { HStack } from '@astryxdesign/core/HStack'
import { Link } from '@astryxdesign/core/Link'
import { Stack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { VStack } from '@astryxdesign/core/VStack'

const ROLE_LABELS: Record<string, string> = {
  contributor: 'Contributor',
  lead: 'Project Lead',
  exec_pm: 'Exec PM',
  admin: 'Admin',
}

type ProjectRow = {
  id: string
  title: string
  slug: string
  summary: string | null
  tech_stack: string[]
  member_slots: number
  status: string
  created_at: string
  university: string | null
  bio: string | null
}

export default function Home() {
  const { profile } = useAuth()
  const [projects, setProjects] = useState<ProjectRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const userId = profile?.id
  const roleLabel = profile ? ROLE_LABELS[profile.global_role] : 'Student'
  const isVerified = profile?.status === 'active'

  useEffect(() => {
    if (!userId) return
    let cancelled = false

    void (async () => {
      setLoading(true)
      setError(null)

      try {
        const [projectsRes, membersRes] = await Promise.all([
          supabase
            .from('projects')
            .select(
              'id, title, slug, summary, tech_stack, member_slots, status, created_at, university, bio'
            )
            .eq('status', 'open')
            .order('created_at', { ascending: false })
            .limit(20),
          supabase.from('project_members').select('project_id, user_id'),
        ])

        if (cancelled) return

        if (projectsRes.error) throw projectsRes.error
        if (membersRes.error) throw membersRes.error

        const memberCounts = new Map<string, number>()
        ;(membersRes.data ?? []).forEach((m) => {
          memberCounts.set(m.project_id, (memberCounts.get(m.project_id) ?? 0) + 1)
        })

        setProjects(
          (projectsRes.data ?? []).map((p) => ({
            id: p.id,
            title: p.title,
            slug: p.slug,
            summary: p.summary,
            tech_stack: p.tech_stack || [],
            member_slots: p.member_slots,
            status: p.status,
            created_at: p.created_at,
            university: p.university,
            bio: p.bio,
          }))
        )
      } catch (err: any) {
        setError(err.message || 'Failed to load projects')
      } finally {
        setLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [userId])

  if (loading || !profile) {
    return (
      <Stack width="100%" className="h-full bg-[#1a1a1d] flex flex-col items-center justify-center py-20">
        <Text color="secondary">Loading workspace...</Text>
      </Stack>
    )
  }

  return (
    <Stack width="100%" className="h-full bg-[#1a1a1d] flex flex-col overflow-hidden">
      <Stack width="100%" className="px-6 py-8 md:px-10 md:py-12 overflow-y-auto">
        <HStack gap={4} hAlign="between" vAlign="end" wrap="wrap">
          <VStack gap={2}>
            <Heading level={1}>
              {profile?.full_name
                ? `Welcome back, ${profile.full_name}`
                : 'Decbricks Student Platform'}
            </Heading>
            {isVerified ? (
              <Badge variant="success" label="Verified" />
            ) : (
              <Badge variant="neutral" label="Pending verification" />
            )}
            <Badge variant="info" label={roleLabel} />
          </VStack>
          <Text color="secondary">
            Signed in as <Text type="code" color="primary">@{profile?.handle ?? 'member'}</Text>
          </Text>
          <Button label="Browse Projects" variant="primary" href="/projects" />
        </HStack>

        {profile.status === 'applied' && (
          <Banner
            status="info"
            title="Profile pending verification"
          >
            Your profile was submitted. An admin will review it and you will get an email when it is decided.
          </Banner>
        )}

        {profile.status === 'rejected' && (
          <VStack gap={2}>
            <Banner
              status="warning"
              title="Verification needs an update"
            >
              {profile.status_reason ? (
                <Text color="secondary">
                  Reviewer note: {profile.status_reason} — Update your onboarding details and resubmit to unlock project applications.
                </Text>
              ) : (
                <Text color="secondary">
                  Your previous submission was not approved yet. Update your onboarding details and resubmit to unlock project applications.
                </Text>
              )}
            </Banner>
            <Button label="Edit my profile" variant="secondary" href="/onboarding" />
          </VStack>
        )}

        {error && (
          <Banner status="error" title="Some workspace metrics could not load">
            {error}
          </Banner>
        )}

        <Grid columns={{ minWidth: 260, max: 4 }} gap={4}>
          {projects.map((project) => (
            <Card key={project.id} padding={6} className="rounded-lg border border-[#e5e5e5] bg-[#ffffff]">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-8 h-8 rounded-full bg-[#5865F2] flex items-center justify-center text-white font-bold text-xs">
                  {project.title.charAt(0).toUpperCase()}
                </div>
                <VStack gap={0} className="flex-1 min-w-0">
                  <Link
                    href={`/projects/${project.slug}`}
                    className="text-sm font-semibold text-[#171717]"
                  >
                    {project.title}
                  </Link>
                  <p className="text-sm text-[#737373]">
                    {project.university ?? 'No university'}
                  </p>
                </VStack>
              </div>
              <p className="text-sm text-[#737373]">{project.summary ?? ''}</p>
              <HStack gap={1.5} wrap="wrap">
                {project.tech_stack.slice(0, 5).map((skill) => (
                  <Badge key={skill} variant="neutral" label={skill} />
                ))}
              </HStack>
            </Card>
          ))}
        </Grid>
      </Stack>
    </Stack>
  )
}
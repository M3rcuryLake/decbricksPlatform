import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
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
import { Section } from '@astryxdesign/core/Section'
import { Selector } from '@astryxdesign/core/Selector'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { Token } from '@astryxdesign/core/Token'
import { UsersIcon } from '@/components/icons/EmptyIcons.tsx'
import { CardGridSkeleton } from '@/components/ui/Skeletons.tsx'
import { VerifiedBadge } from '@/components/ui/VerifiedBadge.tsx'
import { useAuth, type AvailabilityStatus, type GlobalRole } from '@/lib/authContext.ts'
import { AVAILABILITY_META } from '@/lib/skillMatch.ts'
import { supabase } from '@/lib/supabase.ts'

type SkillOption = {
  id: number
  name: string
}

type DirectoryRow = {
  id: string
  handle: string
  full_name: string | null
  avatar_url: string | null
  global_role: GlobalRole
  bio: string | null
  university: string | null
  course: string | null
  year: number | null
  grad_year: number | null
  linkedin_url: string | null
  github_url: string | null
  github_verified: boolean
  achievements: string | null
  skills: string[] | null
  availability: AvailabilityStatus | null
  weekly_hours: number | null
  created_at: string
  total_count: number
}

const PAGE_SIZE = 24
const INITIAL_SKILL_CHIPS = 8

const ROLE_LABELS: Record<GlobalRole, string> = {
  contributor: 'Contributor',
  lead: 'Lead',
  exec_pm: 'EPM',
  admin: 'Admin',
}

const YEAR_OPTIONS = [
  { value: 'all', label: 'All years' },
  { value: '1', label: 'Year 1' },
  { value: '2', label: 'Year 2' },
  { value: '3', label: 'Year 3' },
  { value: '4', label: 'Year 4' },
  { value: '5', label: 'Year 5' },
  { value: '6', label: 'Year 6' },
]

const AVAILABILITY_FILTER_OPTIONS = [
  { value: 'all', label: 'Any availability' },
  { value: 'available', label: 'Available' },
  { value: 'busy', label: 'Busy' },
  { value: 'unavailable', label: 'Unavailable' },
]

function parseAvailabilityParam(raw: string | null): AvailabilityStatus | null {
  return raw === 'available' || raw === 'busy' || raw === 'unavailable' ? raw : null
}

function parseSkillsParam(raw: string | null): string[] {
  if (!raw) return []
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

function parseYearParam(raw: string | null): number | null {
  if (!raw) return null
  const num = Number(raw)
  return Number.isInteger(num) && num >= 1 && num <= 6 ? num : null
}

function parsePageParam(raw: string | null): number {
  if (!raw) return 1
  const num = Number(raw)
  return Number.isInteger(num) && num >= 1 ? num : 1
}

export default function Contributors() {
  const { profile } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()

  const q = searchParams.get('q') ?? ''
  const university = searchParams.get('university') ?? ''
  const yearParam = searchParams.get('year') ?? ''
  const availabilityParam = searchParams.get('availability') ?? ''
  const skillsParam = searchParams.get('skills') ?? ''
  const page = parsePageParam(searchParams.get('page'))

  const selectedSkills = parseSkillsParam(skillsParam)
  const parsedYear = parseYearParam(yearParam)
  const parsedAvailability = parseAvailabilityParam(availabilityParam)

  const [availableSkills, setAvailableSkills] = useState<SkillOption[]>([])
  const [showAllSkills, setShowAllSkills] = useState(false)
  const [rows, setRows] = useState<DirectoryRow[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void supabase
      .from('skills')
      .select('id, name')
      .order('name')
      .then(({ data }) => {
        if (!cancelled && data) {
          setAvailableSkills(data as SkillOption[])
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    const timer = setTimeout(() => {
      void (async () => {
        setLoading(true)
        setError(null)
        const trimmedQ = q.trim()
        const trimmedUni = university.trim()
        const skillsList = parseSkillsParam(skillsParam)
        const offset = (page - 1) * PAGE_SIZE

        const { data, error: rpcError } = await supabase.rpc('search_directory', {
          p_q: trimmedQ || null,
          p_skills: skillsList.length > 0 ? skillsList : null,
          p_university: trimmedUni || null,
          p_year: parsedYear,
          p_availability: parsedAvailability,
          p_limit: PAGE_SIZE,
          p_offset: offset,
        })

        if (cancelled) return
        if (rpcError) {
          setError(rpcError.message)
          setRows([])
          setTotalCount(0)
          setLoading(false)
          return
        }

        const list = (data ?? []) as DirectoryRow[]
        setRows(list)
        setTotalCount(list.length > 0 ? Number(list[0].total_count ?? list.length) : 0)
        setLoading(false)
      })()
    }, 150)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [q, university, skillsParam, parsedYear, parsedAvailability, page])

  function updateParams(mutator: (next: URLSearchParams) => void, resetPage = true) {
    const next = new URLSearchParams(searchParams)
    mutator(next)
    if (resetPage) {
      next.delete('page')
    }
    setSearchParams(next, { replace: true })
  }

  function handleQueryChange(val: string) {
    updateParams((next) => {
      if (val) next.set('q', val)
      else next.delete('q')
    })
  }

  function handleUniversityChange(val: string) {
    updateParams((next) => {
      if (val) next.set('university', val)
      else next.delete('university')
    })
  }

  function handleYearChange(val: string | null) {
    updateParams((next) => {
      if (!val || val === 'all') next.delete('year')
      else next.set('year', val)
    })
  }

  function handleAvailabilityChange(val: string | null) {
    updateParams((next) => {
      if (!val || val === 'all') next.delete('availability')
      else next.set('availability', val)
    })
  }

  function toggleSkill(skillName: string) {
    updateParams((next) => {
      const current = parseSkillsParam(next.get('skills'))
      const exists = current.includes(skillName)
      const updated = exists ? current.filter((s) => s !== skillName) : [...current, skillName]
      if (updated.length > 0) next.set('skills', updated.join(','))
      else next.delete('skills')
    })
  }

  function clearFilters() {
    setSearchParams(new URLSearchParams(), { replace: true })
  }

  function goToPage(targetPage: number) {
    updateParams((next) => {
      if (targetPage <= 1) next.delete('page')
      else next.set('page', String(targetPage))
    }, false)
  }

  const hasActiveFilters =
    q.trim().length > 0 ||
    university.trim().length > 0 ||
    parsedYear !== null ||
    parsedAvailability !== null ||
    selectedSkills.length > 0

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))
  const rangeStart = totalCount === 0 ? 0 : (page - 1) * PAGE_SIZE + 1
  const rangeEnd = Math.min(page * PAGE_SIZE, totalCount)

  const visibleSkillOptions = showAllSkills
    ? availableSkills
    : availableSkills.slice(0, INITIAL_SKILL_CHIPS)
  const extraSelectedSkills = selectedSkills.filter(
    (name) => !visibleSkillOptions.some((s) => s.name === name),
  )

  return (
    <Section width="100%" variant="transparent" padding={0}>
      <VStack gap={8}>
        <HStack gap={4} hAlign="between" vAlign="end" wrap="wrap">
          <VStack gap={1}>
            <Heading level={1}>Contributors</Heading>
            <Text color="secondary">
              Browse active Decbricks contributors who opted in to the directory.
            </Text>
          </VStack>
          <Button
            label="Clear filters"
            variant="secondary"
            size="sm"
            isDisabled={!hasActiveFilters}
            onClick={clearFilters}
          />
        </HStack>

        {profile && profile.status !== 'active' && (
          <Banner
            status="info"
            title="Verification required for the contributor directory"
            description="Once an admin verifies your profile, you will get a Verified badge and full access to the contributor directory."
          />
        )}

        <Card padding={4}>
          <VStack gap={4}>
            <Grid columns={{ minWidth: 200, max: 4 }} gap={4}>
              <TextInput
                label="Search"
                type="search"
                placeholder="Name, handle, or skill"
                value={q}
                hasClear
                onChange={handleQueryChange}
              />
              <TextInput
                label="University"
                placeholder="Filter by university"
                value={university}
                hasClear
                onChange={handleUniversityChange}
              />
              <Selector
                label="Year"
                value={parsedYear ? String(parsedYear) : 'all'}
                options={YEAR_OPTIONS}
                onChange={handleYearChange}
              />
              <Selector
                label="Availability"
                value={parsedAvailability ?? 'all'}
                options={AVAILABILITY_FILTER_OPTIONS}
                onChange={handleAvailabilityChange}
              />
            </Grid>

            {(availableSkills.length > 0 || selectedSkills.length > 0) && (
              <VStack gap={2}>
                <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
                  <Text type="label" color="secondary">
                    Skills
                  </Text>
                  {availableSkills.length > INITIAL_SKILL_CHIPS && (
                    <Button
                      label={showAllSkills ? 'Show fewer' : `All skills (${availableSkills.length})`}
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowAllSkills((prev) => !prev)}
                    />
                  )}
                </HStack>
                <HStack gap={1.5} wrap="wrap">
                  {extraSelectedSkills.map((name) => (
                    <Token
                      key={`selected-${name}`}
                      label={name}
                      size="sm"
                      color="blue"
                      onRemove={() => toggleSkill(name)}
                    />
                  ))}
                  {visibleSkillOptions.map((skill) => {
                    const isSelected = selectedSkills.includes(skill.name)
                    return isSelected ? (
                      <Token
                        key={skill.id}
                        label={skill.name}
                        size="sm"
                        color="blue"
                        onRemove={() => toggleSkill(skill.name)}
                      />
                    ) : (
                      <Token
                        key={skill.id}
                        label={skill.name}
                        size="sm"
                        onClick={() => toggleSkill(skill.name)}
                      />
                    )
                  })}
                </HStack>
              </VStack>
            )}
          </VStack>
        </Card>

        {error && (
          <Banner
            status="error"
            title="Could not load contributors"
            description={error}
          />
        )}

        {loading ? (
          <CardGridSkeleton count={6} />
        ) : !error && rows.length === 0 ? (
          <EmptyState
            icon={<UsersIcon />}
            title="No contributors found"
            description={
              hasActiveFilters
                ? 'No listed contributors match your current filters.'
                : 'No contributors are currently listed in the directory.'
            }
            actions={
              hasActiveFilters ? (
                <Button label="Clear filters" variant="secondary" onClick={clearFilters} />
              ) : (
                <Button label="Go to dashboard" variant="secondary" href="/" />
              )
            }
          />
        ) : !error ? (
          <VStack gap={5}>
            <Grid columns={{ minWidth: 280, max: 3 }} gap={4}>
              {rows.map((row) => {
                const academicLine = [
                  row.university,
                  row.course,
                  row.year ? `Year ${row.year}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')
                const visibleSkills = row.skills ?? []

                return (
                  <Card key={row.id} padding={5} className="card-interactive">
                    <VStack gap={3} height="fill" vAlign="between">
                      <VStack gap={3}>
                        <HStack gap={3} vAlign="center">
                          <Avatar
                            src={row.avatar_url ?? undefined}
                            name={row.full_name ?? row.handle}
                            size="md"
                          />
                          <VStack gap={0.5}>
                            <HStack gap={1.5} vAlign="center" wrap="wrap">
                              <Link
                                href={`/u/${row.handle}`}
                                weight="semibold"
                                color="primary"
                              >
                                {row.full_name ?? row.handle}
                              </Link>
                              <VerifiedBadge />
                              <Badge variant="info" label={ROLE_LABELS[row.global_role]} />
                              {row.availability && (
                                <Badge
                                  variant={AVAILABILITY_META[row.availability].variant}
                                  label={
                                    row.weekly_hours !== null && row.weekly_hours !== undefined
                                      ? `${AVAILABILITY_META[row.availability].label} · ${row.weekly_hours}h/wk`
                                      : AVAILABILITY_META[row.availability].label
                                  }
                                />
                              )}
                            </HStack>
                            <Text type="code" color="secondary">
                              @{row.handle}
                            </Text>
                          </VStack>
                        </HStack>

                        {academicLine && (
                          <Text type="supporting" color="secondary" maxLines={1}>
                            {academicLine}
                          </Text>
                        )}

                        {row.bio && (
                          <Text color="secondary" maxLines={2}>
                            {row.bio}
                          </Text>
                        )}

                        {visibleSkills.length > 0 && (
                          <HStack gap={1.5} vAlign="center" wrap="wrap">
                            {visibleSkills.slice(0, 4).map((skill) => (
                              <Token key={skill} label={skill} size="sm" />
                            ))}
                            {visibleSkills.length > 4 && (
                              <Badge variant="neutral" label={`+${visibleSkills.length - 4}`} />
                            )}
                          </HStack>
                        )}
                      </VStack>

                      <VStack gap={2}>
                        <Divider />
                        <Link href={`/u/${row.handle}`} type="supporting">
                          View profile →
                        </Link>
                      </VStack>
                    </VStack>
                  </Card>
                )
              })}
            </Grid>

            <Divider />

            <HStack gap={4} hAlign="between" vAlign="center" wrap="wrap">
              <Text type="supporting" color="secondary" hasTabularNumbers>
                Showing {rangeStart}–{rangeEnd} of {totalCount} · Page {page} of {totalPages}
              </Text>
              <HStack gap={2} vAlign="center">
                <Button
                  label="Previous"
                  variant="secondary"
                  size="sm"
                  isDisabled={page <= 1 || loading}
                  onClick={() => goToPage(page - 1)}
                />
                <Button
                  label="Next"
                  variant="secondary"
                  size="sm"
                  isDisabled={page >= totalPages || loading}
                  onClick={() => goToPage(page + 1)}
                />
              </HStack>
            </HStack>
          </VStack>
        ) : null}
      </VStack>
    </Section>
  )
}

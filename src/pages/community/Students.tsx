import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase.ts'
import { Avatar } from '@astryxdesign/core/Avatar'
import { Badge } from '@astryxdesign/core/Badge'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Grid } from '@astryxdesign/core/Grid'
import { Heading } from '@astryxdesign/core/Heading'
import { HStack } from '@astryxdesign/core/HStack'
import { Stack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { VStack } from '@astryxdesign/core/VStack'

type Student = {
  id: string
  handle: string
  full_name: string | null
  avatar_url: string | null
  global_role: string
  bio: string | null
  university: string | null
  course: string | null
  year: number | null
  grad_year: number | null
  linkedin_url: string | null
  github_url: string | null
  skills: string[]
  created_at: string
}

export default function Students() {
  const [students, setStudents] = useState<Student[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [skillFilter, setSkillFilter] = useState('')
  const [allSkills, setAllSkills] = useState<string[]>([])

  useEffect(() => {
    fetchStudents()
  }, [])

  useEffect(() => {
    fetchSkills()
  }, [])

  async function fetchStudents() {
    setLoading(true)
    setError(null)
    try {
      const { data, error } = await supabase.rpc('search_directory', {
        q: searchQuery || null,
        skill_ids: skillFilter ? [skillFilter] : null,
        lim: 50,
        off: 0,
      })

      if (error) throw error
      setStudents(data || [])
    } catch (err: any) {
      setError(err.message || 'Failed to load students')
    } finally {
      setLoading(false)
    }
  }

  async function fetchSkills() {
    const { data, error } = await supabase.from('skills').select('name').order('name')

    if (error) {
      setError(error.message)
      return
    }
    setAllSkills((data ?? []).map((s) => s.name))
  }

  return (
    <Stack className="flex-1 overflow-y-auto bg-[#fafafa] p-6" style={{ minHeight: '100vh' }}>
      <VStack gap={6} className="max-w-7xl mx-auto w-full px-4">
        {/* Header */}
        <VStack gap={4} className="mb-6">
          <HStack gap={4} hAlign="between" vAlign="center" wrap="wrap">
            <VStack gap={2}>
              <Heading level={1}>Student Directory</Heading>
              <Text color="secondary">
                Connect with Decbricks students across universities and skills
              </Text>
            </VStack>
            <HStack gap={2}>
              <Button label="Reset" variant="primary" onClick={() => setSearchQuery('')} />
            </HStack>
          </HStack>

          <VStack gap={2}>
            <HStack gap={2}>
              <TextInput
                label="Search"
                value={searchQuery}
                onChange={(val) => setSearchQuery(val)}
              />
              <Button
                label="Clear"
                variant="secondary"
                size="sm"
                isDisabled={!searchQuery}
                onClick={() => setSearchQuery('')}
              />
            </HStack>
          </VStack>

          <HStack gap={2}>
            <Text type="label" color="secondary">
              Filter by skill:
            </Text>
            {allSkills.map((skill) => (
              <Button
                key={skill}
                label={skill}
                variant={skillFilter === skill ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setSkillFilter(skill)}
              />
            ))}
            <button
              type="button"
              className="text-xs text-[#737373] underline"
              onClick={() => setSkillFilter('')}
            >
              Clear
            </button>
          </HStack>
        </VStack>
      </VStack>

      {error && (
        <div className="rounded-md border border-[#dc2626] bg-[#fef2f2] p-4 text-sm text-[#dc2626]">
          {error}
        </div>
      )}

      {loading ? (
        <Stack className="justify-center py-20">
          <Text color="secondary">Loading students...</Text>
        </Stack>
      ) : (
        <VStack gap={4}>
          <Text type="label" color="secondary">
            {students.length} member{students.length === 1 ? '' : 's'} found
          </Text>
          <Grid columns={{ minWidth: 200, max: 5 }} gap={4}>
            {students.map((student) => (
              <Card
                key={student.id}
                padding={4}
                className="group hover:bg-[#f3f4f6] cursor-pointer"
              >
                <div className="flex flex-col items-center gap-3">
                  {student.avatar_url ? (
                    <Avatar
                      src={student.avatar_url}
                      name={student.full_name ?? student.handle}
                      size="sm"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-[#e5e5e5] flex items-center justify-center text-sm font-medium text-[#737373]">
                      {student.handle?.charAt(0).toUpperCase() || '?'}
                    </div>
                  )}
                  <h2 className="text-lg font-semibold text-[#171717]">
                    {student.full_name || student.handle}
                  </h2>
                  <p className="text-xs text-[#737373]">
                    {student.university || 'University not specified'}
                  </p>
                  <p className="text-xs text-[#171717]">@{student.handle}</p>
                  <div className="flex flex-wrap gap-1 mt-2">
                    {student.skills.slice(0, 5).map((skill) => (
                      <Badge key={skill} variant="neutral" label={skill} />
                    ))}
                  </div>
                </div>
              </Card>
            ))}
          </Grid>
        </VStack>
      )}
    </Stack>
  )
}
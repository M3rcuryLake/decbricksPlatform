// RLS tests for T1.5: skills, profile_skills, resumes (table + storage) and add_skill.
import { beforeAll, describe, expect, it } from 'vitest'
import { createPersonas, type Personas } from './setup.ts'

let p: Personas

beforeAll(async () => {
  p = await createPersonas()
}, 120_000)

const resumePath = (userId: string) => `${userId}/resume.pdf`

// A tiny valid-looking PDF, optionally padded to exceed the size limit.
function pdf(padding = 0): Blob {
  return new Blob(['%PDF-1.4\n', new Uint8Array(padding)], { type: 'application/pdf' })
}

async function firstSkillId(): Promise<number> {
  const { data, error } = await p.clients.active.from('skills').select('id').limit(1).single()
  if (error) throw error
  return data.id as number
}

describe('skills', () => {
  it('lets a signed-in member list skills', async () => {
    const { data, error } = await p.clients.active.from('skills').select('id, name').limit(5)

    expect(error).toBeNull()
    expect(data?.length).toBeGreaterThan(0)
  })

  it('gives anon nothing', async () => {
    const { error } = await p.anon.from('skills').select('id')
    expect(error).not.toBeNull()
  })

  it('does not let members write skills directly', async () => {
    const { error } = await p.clients.active.from('skills').insert({ name: 'Direct Write' })
    expect(error).not.toBeNull()
  })
})

describe('add_skill', () => {
  it('creates a skill and returns the same id for the same name', async () => {
    const first = await p.clients.active.rpc('add_skill', { skill_name: '  RLS Test Skill  ' })
    expect(first.error).toBeNull()
    expect(first.data).toBeTypeOf('number')

    const second = await p.clients.member.rpc('add_skill', { skill_name: 'rls test skill' })
    expect(second.error).toBeNull()
    expect(second.data).toBe(first.data)
  })

  it('refuses applied and suspended users', async () => {
    for (const persona of ['applied', 'suspended'] as const) {
      const { error } = await p.clients[persona].rpc('add_skill', { skill_name: 'Nope Skill' })
      expect(error).not.toBeNull()
    }
  })
})

describe('profile_skills', () => {
  it('lets a user add and remove their own skills', async () => {
    const skillId = await firstSkillId()

    const insert = await p.clients.onboarding
      .from('profile_skills')
      .insert({ user_id: p.ids.onboarding, skill_id: skillId })
    expect(insert.error).toBeNull()

    const read = await p.clients.onboarding
      .from('profile_skills')
      .select('skill_id')
      .eq('user_id', p.ids.onboarding)
    expect(read.data?.length).toBeGreaterThan(0)

    const remove = await p.clients.onboarding
      .from('profile_skills')
      .delete()
      .eq('user_id', p.ids.onboarding)
      .eq('skill_id', skillId)
    expect(remove.error).toBeNull()
  })

  it('refuses skills for another user', async () => {
    const skillId = await firstSkillId()
    const { error } = await p.clients.active
      .from('profile_skills')
      .insert({ user_id: p.ids.member, skill_id: skillId })
    expect(error).not.toBeNull()
  })

  it('refuses writes while suspended', async () => {
    const skillId = await firstSkillId()
    const { error } = await p.clients.suspended
      .from('profile_skills')
      .insert({ user_id: p.ids.suspended, skill_id: skillId })
    expect(error).not.toBeNull()
  })

  it('hides other users skills but shows them to admins', async () => {
    const skillId = await firstSkillId()
    await p.service.from('profile_skills').delete().eq('user_id', p.ids.member)
    const seeded = await p.service
      .from('profile_skills')
      .insert({ user_id: p.ids.member, skill_id: skillId })
    expect(seeded.error).toBeNull()

    const other = await p.clients.active
      .from('profile_skills')
      .select('user_id')
      .eq('user_id', p.ids.member)
    expect(other.data).toEqual([])

    const admin = await p.clients.admin
      .from('profile_skills')
      .select('user_id')
      .eq('user_id', p.ids.member)
    expect(admin.data?.length).toBe(1)
  })
})

describe('resumes', () => {
  it('lets a user upload a PDF and record it', async () => {
    const upload = await p.clients.active.storage
      .from('resumes')
      .upload(resumePath(p.ids.active), pdf(), { contentType: 'application/pdf', upsert: true })
    expect(upload.error).toBeNull()

    const row = await p.clients.active
      .from('resumes')
      .insert({ user_id: p.ids.active, storage_path: resumePath(p.ids.active) })
    expect(row.error).toBeNull()
  })

  it('rejects non-PDF and oversized uploads', async () => {
    const wrongType = await p.clients.active.storage.from('resumes').upload(
      resumePath(p.ids.active),
      new Blob(['hello'], { type: 'text/plain' }),
      { contentType: 'text/plain', upsert: true },
    )
    expect(wrongType.error).not.toBeNull()

    const tooBig = await p.clients.active.storage
      .from('resumes')
      .upload(resumePath(p.ids.active), pdf(1_600_000), { contentType: 'application/pdf', upsert: true })
    expect(tooBig.error).not.toBeNull()
  })

  it('refuses uploads into another users folder or while suspended', async () => {
    const other = await p.clients.member.storage
      .from('resumes')
      .upload(resumePath(p.ids.active), pdf(), { contentType: 'application/pdf', upsert: true })
    expect(other.error).not.toBeNull()

    const suspended = await p.clients.suspended.storage
      .from('resumes')
      .upload(resumePath(p.ids.suspended), pdf(), { contentType: 'application/pdf', upsert: true })
    expect(suspended.error).not.toBeNull()
  })

  it('lets only the owner and admins read the file and the row', async () => {
    const owner = await p.clients.active.storage.from('resumes').download(resumePath(p.ids.active))
    expect(owner.error).toBeNull()

    const other = await p.clients.member.storage.from('resumes').download(resumePath(p.ids.active))
    expect(other.error).not.toBeNull()

    const admin = await p.clients.admin.storage.from('resumes').download(resumePath(p.ids.active))
    expect(admin.error).toBeNull()

    const row = await p.clients.member.from('resumes').select('user_id').eq('user_id', p.ids.active)
    expect(row.data).toEqual([])

    const adminRow = await p.clients.admin.from('resumes').select('user_id').eq('user_id', p.ids.active)
    expect(adminRow.data?.length).toBe(1)
  })

  it('refuses a resume row for another user', async () => {
    const { error } = await p.clients.member
      .from('resumes')
      .insert({ user_id: p.ids.active, storage_path: resumePath(p.ids.active) })
    expect(error).not.toBeNull()
  })
})

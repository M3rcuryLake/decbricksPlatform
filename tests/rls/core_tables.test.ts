// RLS tests for the T1.1 tables: profiles, consents, notifications, audit_log.
// Every test acts as a persona through the public API, never through the service role,
// except for arranging rows the app itself would create server-side.
import { beforeAll, describe, expect, it } from 'vitest'
import { createPersonas, type Personas } from './setup.ts'

let p: Personas

beforeAll(async () => {
  p = await createPersonas()
}, 120_000)

// RLS hides rows (empty result); missing grants raise an error. Either is a denial.

describe('profiles', () => {
  it('lets a member read their own profile', async () => {
    const { data, error } = await p.clients.active
      .from('profiles')
      .select('id, handle, status')
      .eq('id', p.ids.active)

    expect(error).toBeNull()
    expect(data).toHaveLength(1)
    expect(data?.[0]?.handle).toBe('active')
  })

  it('hides other profiles from members', async () => {
    const { data, error } = await p.clients.active
      .from('profiles')
      .select('id')
      .eq('id', p.ids.admin)

    expect(error).toBeNull()
    expect(data).toEqual([])
  })

  it('hides other profiles from applied users', async () => {
    const { data } = await p.clients.applied.from('profiles').select('id').eq('id', p.ids.active)
    expect(data).toEqual([])
  })

  it('hides other profiles from suspended users', async () => {
    const { data } = await p.clients.suspended.from('profiles').select('id').eq('id', p.ids.active)
    expect(data).toEqual([])
  })

  it('lets admins read any profile', async () => {
    const { data, error } = await p.clients.admin
      .from('profiles')
      .select('id, handle')
      .eq('id', p.ids.active)

    expect(error).toBeNull()
    expect(data?.[0]?.handle).toBe('active')
  })

  it('gives anon nothing', async () => {
    const { error } = await p.anon.from('profiles').select('id')
    expect(error).not.toBeNull()
  })

  it('lets a user update their own allowed fields', async () => {
    const { data, error } = await p.clients.active
      .from('profiles')
      .update({ bio: 'Hello from the RLS tests' })
      .eq('id', p.ids.active)
      .select('bio')

    expect(error).toBeNull()
    expect(data?.[0]?.bio).toBe('Hello from the RLS tests')
  })

  it('never lets a user set their own status', async () => {
    const { error } = await p.clients.applied
      .from('profiles')
      .update({ status: 'active' })
      .eq('id', p.ids.applied)

    expect(error).not.toBeNull()
  })

  it('never lets a user set their own global_role', async () => {
    const { error } = await p.clients.active
      .from('profiles')
      .update({ global_role: 'admin' })
      .eq('id', p.ids.active)

    expect(error).not.toBeNull()
  })

  it('blocks updates while suspended', async () => {
    const { data, error } = await p.clients.suspended
      .from('profiles')
      .update({ bio: 'Should not stick' })
      .eq('id', p.ids.suspended)
      .select('id')

    expect(error).toBeNull()
    expect(data).toEqual([])
  })

  it('locks the handle once applied', async () => {
    const { error } = await p.clients.applied
      .from('profiles')
      .update({ handle: 'applied_renamed' })
      .eq('id', p.ids.applied)

    expect(error?.message).toContain('HANDLE_LOCKED')
  })

  it('still lets an onboarding user pick a handle', async () => {
    const { data, error } = await p.clients.onboarding
      .from('profiles')
      .update({ handle: 'onboarding_2' })
      .eq('id', p.ids.onboarding)
      .select('handle')

    expect(error).toBeNull()
    expect(data?.[0]?.handle).toBe('onboarding_2')
  })
})

describe('consents', () => {
  it('lets a user append their own consent', async () => {
    const { error } = await p.clients.onboarding.from('consents').insert({
      user_id: p.ids.onboarding,
      kind: 'terms_privacy',
      version: 'draft',
      granted: true,
    })

    expect(error).toBeNull()
  })

  it('refuses a consent for another user', async () => {
    const { error } = await p.clients.onboarding.from('consents').insert({
      user_id: p.ids.active,
      kind: 'terms_privacy',
      version: 'draft',
      granted: true,
    })

    expect(error).not.toBeNull()
  })

  it('shows a user only their own consents', async () => {
    const own = await p.clients.onboarding.from('consents').select('user_id')
    expect(own.error).toBeNull()
    expect(own.data?.length).toBeGreaterThan(0)
    expect(own.data?.every((row) => row.user_id === p.ids.onboarding)).toBe(true)

    const other = await p.clients.active.from('consents').select('id').eq('user_id', p.ids.onboarding)
    expect(other.data).toEqual([])
  })

  it('lets an admin read them', async () => {
    const { data, error } = await p.clients.admin
      .from('consents')
      .select('id')
      .eq('user_id', p.ids.onboarding)

    expect(error).toBeNull()
    expect(data?.length).toBeGreaterThan(0)
  })

  it('is append only', async () => {
    const update = await p.clients.onboarding
      .from('consents')
      .update({ granted: false })
      .eq('user_id', p.ids.onboarding)
    expect(update.error).not.toBeNull()

    const remove = await p.clients.onboarding.from('consents').delete().eq('user_id', p.ids.onboarding)
    expect(remove.error).not.toBeNull()
  })
})

async function seedNotification(userId: string): Promise<string> {
  const { data, error } = await p.service
    .from('notifications')
    .insert({ user_id: userId, type: 'account_approved', payload: { seeded: true } })
    .select('id')
    .single()
  if (error) throw error
  return data.id as string
}

describe('notifications', () => {
  it('lets a user read and mark their own notification', async () => {
    const id = await seedNotification(p.ids.active)

    const read = await p.clients.active.from('notifications').select('id, read_at').eq('id', id)
    expect(read.error).toBeNull()
    expect(read.data?.[0]?.read_at).toBeNull()

    const update = await p.clients.active
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('id', id)
      .select('read_at')
    expect(update.error).toBeNull()
    expect(update.data?.[0]?.read_at).not.toBeNull()
  })

  it('hides other users notifications, even from admins', async () => {
    const id = await seedNotification(p.ids.active)

    const member = await p.clients.member.from('notifications').select('id').eq('id', id)
    expect(member.data).toEqual([])

    const admin = await p.clients.admin.from('notifications').select('id').eq('id', id)
    expect(admin.data).toEqual([])
  })

  it('only allows read_at to be updated', async () => {
    const id = await seedNotification(p.ids.active)

    const { error } = await p.clients.active.from('notifications').update({ type: 'hacked' }).eq('id', id)
    expect(error).not.toBeNull()
  })

  it('does not let users create notifications', async () => {
    const { error } = await p.clients.active
      .from('notifications')
      .insert({ user_id: p.ids.active, type: 'account_approved' })
    expect(error).not.toBeNull()
  })
})

describe('audit_log', () => {
  async function seedAudit(): Promise<string> {
    const { data, error } = await p.service
      .from('audit_log')
      .insert({ actor_id: p.ids.admin, action: 'test_action', target_type: 'profiles', target_id: p.ids.active })
      .select('id')
      .single()
    if (error) throw error
    return data.id as string
  }

  it('lets an admin read it', async () => {
    const id = await seedAudit()
    const { data, error } = await p.clients.admin.from('audit_log').select('id, action').eq('id', id)

    expect(error).toBeNull()
    expect(data?.[0]?.action).toBe('test_action')
  })

  it('hides it from non-admins', async () => {
    const id = await seedAudit()
    const { data } = await p.clients.active.from('audit_log').select('id').eq('id', id)
    expect(data).toEqual([])
  })

  it('does not let even admins write to it through the API', async () => {
    const { error } = await p.clients.admin
      .from('audit_log')
      .insert({ actor_id: p.ids.admin, action: 'forged' })
    expect(error).not.toBeNull()
  })
})

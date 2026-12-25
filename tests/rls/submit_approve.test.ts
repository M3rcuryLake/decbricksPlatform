// Tests for T1.6: submit_profile, admin_set_status, admin_set_role and their
// allowed and forbidden transitions (docs/spec/access.md 3).
import { beforeAll, describe, expect, it } from 'vitest'
import { createPersonas, TEST_PASSWORD, type Persona, type Personas } from './setup.ts'

let p: Personas

beforeAll(async () => {
  p = await createPersonas()
}, 120_000)

const resumePath = (userId: string) => `${userId}/resume.pdf`

function pdf(): Blob {
  return new Blob(['%PDF-1.4\n%%EOF\n'], { type: 'application/pdf' })
}

async function fillFields(persona: Persona) {
  const { error } = await p.clients[persona]
    .from('profiles')
    .update({
      full_name: `Test ${persona}`,
      university: 'Test University',
      course: 'Computer Science',
      year: 2,
      grad_year: 2028,
      bio: 'Testing the submit flow.',
      linkedin_url: 'https://linkedin.com/in/test-persona',
      github_url: 'https://github.com/test-persona',
    })
    .eq('id', p.ids[persona])
  if (error) throw error
}

async function addResume(persona: Persona) {
  const id = p.ids[persona]
  const upload = await p.clients[persona].storage
    .from('resumes')
    .upload(resumePath(id), pdf(), { contentType: 'application/pdf', upsert: true })
  if (upload.error) throw upload.error

  const row = await p.clients[persona]
    .from('resumes')
    .upsert({ user_id: id, storage_path: resumePath(id) })
  if (row.error) throw row.error
}

async function addSkill(persona: Persona) {
  const { data } = await p.clients.active.from('skills').select('id').limit(1).single()
  const { error } = await p.clients[persona]
    .from('profile_skills')
    .insert({ user_id: p.ids[persona], skill_id: data!.id as number })
  if (error) throw error
}

async function addConsents(persona: Persona) {
  const { error } = await p.clients[persona].from('consents').insert(
    ['terms_privacy', 'age_18', 'confidentiality'].map((kind) => ({
      user_id: p.ids[persona],
      kind,
      version: 'draft',
      granted: true,
    })),
  )
  if (error) throw error
}

// Ad-hoc user for admin action tests, so the shared personas keep their state.
async function createExtra(status: 'applied' | 'active'): Promise<string> {
  const email = `extra-${crypto.randomUUID()}@example.test`
  const { data, error } = await p.service.auth.admin.createUser({
    email,
    password: TEST_PASSWORD,
    email_confirm: true,
  })
  if (error || !data.user) throw error ?? new Error('could not create extra user')

  const handle = `extra_${Math.random().toString(36).slice(2, 10)}`
  const update = await p.service.from('profiles').update({ handle, status }).eq('id', data.user.id)
  if (update.error) throw update.error

  return data.user.id
}

describe('submit_profile', () => {
  it('refuses an incomplete profile', async () => {
    const { error } = await p.clients.onboarding.rpc('submit_profile')
    expect(error?.message).toContain('INCOMPLETE')
  })

  it('refuses an active account', async () => {
    const { error } = await p.clients.active.rpc('submit_profile')
    expect(error?.message).toContain('NOT_ALLOWED')
  })

  it('requires the mandatory consents', async () => {
    await fillFields('onboarding')
    await addResume('onboarding')
    await addSkill('onboarding')

    const { error } = await p.clients.onboarding.rpc('submit_profile')
    expect(error?.message).toContain('INCOMPLETE')
  })

  it('submits a complete profile, sets applied and notifies admins', async () => {
    await addConsents('onboarding')

    const { error } = await p.clients.onboarding.rpc('submit_profile')
    expect(error).toBeNull()

    const me = await p.clients.onboarding.from('profiles').select('status').eq('id', p.ids.onboarding).single()
    expect(me.data?.status).toBe('applied')

    const notes = await p.service
      .from('notifications')
      .select('type, user_id')
      .eq('user_id', p.ids.admin)
      .eq('type', 'account_submitted')
    expect(notes.data?.length).toBe(1)
  })

  it('lets a rejected user resubmit', async () => {
    // Continues from the previous test: the onboarding persona is applied with a complete profile.
    const reject = await p.clients.admin.rpc('admin_set_status', {
      target_user: p.ids.onboarding,
      new_status: 'rejected',
    })
    expect(reject.error).toBeNull()

    const resubmit = await p.clients.onboarding.rpc('submit_profile')
    expect(resubmit.error).toBeNull()

    const me = await p.clients.onboarding.from('profiles').select('status').eq('id', p.ids.onboarding).single()
    expect(me.data?.status).toBe('applied')
  })
})

describe('admin_set_status', () => {
  it('approves an applied user, notifies them and writes the audit entry', async () => {
    const target = await createExtra('applied')

    const { data: notificationId, error } = await p.clients.admin.rpc('admin_set_status', {
      target_user: target,
      new_status: 'active',
    })
    expect(error).toBeNull()
    expect(notificationId).toBeTruthy()

    const profile = await p.service.from('profiles').select('status').eq('id', target).single()
    expect(profile.data?.status).toBe('active')

    const notification = await p.service.from('notifications').select('type').eq('id', notificationId).single()
    expect(notification.data?.type).toBe('account_approved')

    const audit = await p.service
      .from('audit_log')
      .select('action, target_id')
      .eq('target_id', target)
      .eq('action', 'account_approved')
    expect(audit.data?.length).toBe(1)
  })

  it('rejects an applied user', async () => {
    const target = await createExtra('applied')

    const { data: notificationId, error } = await p.clients.admin.rpc('admin_set_status', {
      target_user: target,
      new_status: 'rejected',
    })
    expect(error).toBeNull()

    const notification = await p.service.from('notifications').select('type').eq('id', notificationId).single()
    expect(notification.data?.type).toBe('account_rejected')
  })

  it('suspends and reactivates an active user', async () => {
    const target = await createExtra('active')

    const suspend = await p.clients.admin.rpc('admin_set_status', { target_user: target, new_status: 'suspended' })
    expect(suspend.error).toBeNull()
    expect(suspend.data).toBeNull()

    const reactivate = await p.clients.admin.rpc('admin_set_status', { target_user: target, new_status: 'active' })
    expect(reactivate.error).toBeNull()
    expect(reactivate.data).toBeNull()

    const audit = await p.service.from('audit_log').select('action').eq('target_id', target)
    expect(audit.data?.map((row) => row.action).sort()).toEqual(['account_reactivated', 'account_suspended'])
  })

  it('refuses bad transitions', async () => {
    const target = await createExtra('active')

    const { error } = await p.clients.admin.rpc('admin_set_status', { target_user: target, new_status: 'rejected' })
    expect(error?.message).toContain('BAD_TRANSITION')
  })

  it('refuses non-admins and changes to yourself', async () => {
    const target = await createExtra('applied')

    const nonAdmin = await p.clients.other_epm.rpc('admin_set_status', {
      target_user: target,
      new_status: 'active',
    })
    expect(nonAdmin.error?.message).toContain('NOT_ALLOWED')

    const self = await p.clients.admin.rpc('admin_set_status', {
      target_user: p.ids.admin,
      new_status: 'suspended',
    })
    expect(self.error?.message).toContain('NOT_ALLOWED')
  })
})

describe('admin_set_role', () => {
  it('changes a role and audits it', async () => {
    const target = await createExtra('active')

    const { error } = await p.clients.admin.rpc('admin_set_role', { target_user: target, new_role: 'exec_pm' })
    expect(error).toBeNull()

    const profile = await p.service.from('profiles').select('global_role').eq('id', target).single()
    expect(profile.data?.global_role).toBe('exec_pm')

    const audit = await p.service
      .from('audit_log')
      .select('action')
      .eq('target_id', target)
      .eq('action', 'role_changed')
    expect(audit.data?.length).toBe(1)
  })

  it('refuses non-admins and changes to yourself', async () => {
    const target = await createExtra('active')

    const nonAdmin = await p.clients.other_epm.rpc('admin_set_role', { target_user: target, new_role: 'admin' })
    expect(nonAdmin.error?.message).toContain('NOT_ALLOWED')

    const self = await p.clients.admin.rpc('admin_set_role', { target_user: p.ids.admin, new_role: 'contributor' })
    expect(self.error?.message).toContain('NOT_ALLOWED')
  })
})

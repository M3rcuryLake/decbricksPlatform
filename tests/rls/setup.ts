// Fake personas for RLS tests (docs/spec/access.md 6). Local Supabase only.
// Also reused by `npm run seed:dev` so the local Studio has data to look at.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export const PERSONAS = [
  'onboarding',
  'applied',
  'active',
  'unlisted',
  'applicant',
  'member',
  'lead',
  'epm',
  'other_epm',
  'admin',
  'finance',
  'suspended',
] as const

export type Persona = (typeof PERSONAS)[number]

export const TEST_PASSWORD = 'test-password-123'
export const TEST_EMAIL_DOMAIN = '@example.test'

type PersonaSettings = {
  status: 'onboarding' | 'applied' | 'active' | 'suspended'
  globalRole?: 'contributor' | 'lead' | 'exec_pm' | 'admin'
  directoryVisible?: boolean
  isFinanceAdmin?: boolean
}

const PERSONA_SETTINGS: Record<Persona, PersonaSettings> = {
  onboarding: { status: 'onboarding' },
  applied: { status: 'applied' },
  active: { status: 'active', directoryVisible: true },
  unlisted: { status: 'active' },
  applicant: { status: 'active' },
  member: { status: 'active' },
  lead: { status: 'active', globalRole: 'lead' },
  epm: { status: 'active', globalRole: 'exec_pm' },
  other_epm: { status: 'active', globalRole: 'exec_pm' },
  admin: { status: 'active', globalRole: 'admin' },
  finance: { status: 'active', isFinanceAdmin: true },
  suspended: { status: 'suspended' },
}

export type Personas = {
  service: SupabaseClient
  anon: SupabaseClient
  clients: Record<Persona, SupabaseClient>
  ids: Record<Persona, string>
}

function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) {
    throw new Error(`Missing ${name}. Add the local Supabase keys to .env.test (see supabase status -o env).`)
  }
  return value
}

export async function createPersonas(): Promise<Personas> {
  const url = requireEnv('VITE_SUPABASE_URL')
  const publishableKey = requireEnv('VITE_SUPABASE_PUBLISHABLE_KEY')
  const secretKey = requireEnv('SUPABASE_SECRET_KEY')

  const service = createClient(url, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  // Start clean: deleting an auth user cascades its profile and rows.
  const { data: existing, error: listError } = await service.auth.admin.listUsers({ perPage: 1000 })
  if (listError) throw listError
  for (const user of existing.users) {
    if (user.email?.endsWith(TEST_EMAIL_DOMAIN)) {
      // Storage objects do not cascade with the auth user.
      await service.storage.from('resumes').remove([`${user.id}/resume.pdf`])
      const { error } = await service.auth.admin.deleteUser(user.id)
      if (error) throw error
    }
  }

  const anon = createClient(url, publishableKey, { auth: { persistSession: false } })
  const clients = {} as Record<Persona, SupabaseClient>
  const ids = {} as Record<Persona, string>

  for (const persona of PERSONAS) {
    const email = `${persona}${TEST_EMAIL_DOMAIN}`
    const { data: created, error: createError } = await service.auth.admin.createUser({
      email,
      password: TEST_PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: `Test ${persona}` },
    })
    if (createError || !created.user) {
      throw createError ?? new Error(`Could not create the ${persona} persona`)
    }

    const settings = PERSONA_SETTINGS[persona]
    const { error: updateError } = await service
      .from('profiles')
      .update({
        handle: persona,
        status: settings.status,
        global_role: settings.globalRole ?? 'contributor',
        directory_visible: settings.directoryVisible ?? false,
        is_finance_admin: settings.isFinanceAdmin ?? false,
      })
      .eq('id', created.user.id)
    if (updateError) throw updateError

    const client = createClient(url, publishableKey, { auth: { persistSession: false } })
    const { error: signInError } = await client.auth.signInWithPassword({ email, password: TEST_PASSWORD })
    if (signInError) throw signInError

    clients[persona] = client
    ids[persona] = created.user.id
  }

  return { service, anon, clients, ids }
}

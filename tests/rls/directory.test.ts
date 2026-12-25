import { createClient } from '@supabase/supabase-js'
import { beforeAll, describe, expect, it } from 'vitest'
import { createPersonas, TEST_EMAIL_DOMAIN, TEST_PASSWORD, type Personas } from './setup.ts'

describe('Task 2.1: Directory search RPC + RLS + 500-profile benchmark', () => {
  let p: Personas
  let rustSkillId: number
  let reactSkillId: number

  beforeAll(async () => {
    p = await createPersonas()

    // Seed two skills for filtering/masking tests.
    const { data: rustId, error: e1 } = await p.clients.active.rpc('add_skill', { skill_name: 'Rust' })
    if (e1) throw e1
    rustSkillId = rustId as number

    const { data: reactId, error: e2 } = await p.clients.active.rpc('add_skill', { skill_name: 'React' })
    if (e2) throw e2
    reactSkillId = reactId as number

    // Configure `active` as a listed member with visible fields and directory consent.
    const { error: u1 } = await p.service
      .from('profiles')
      .update({
        full_name: 'Alice Visible',
        bio: 'Builds distributed systems',
        university: 'MIT',
        course: 'Computer Science',
        year: 3,
        grad_year: 2027,
        github_url: 'https://github.com/alicevisible',
        github_verified: true,
        directory_visible: true,
        hidden_fields: [],
      })
      .eq('id', p.ids.active)
    if (u1) throw u1

    const { error: c1 } = await p.service.from('consents').insert({
      user_id: p.ids.active,
      kind: 'directory',
      version: 'v1',
      granted: true,
    })
    if (c1) throw c1

    const { error: s1 } = await p.service.from('profile_skills').insert([
      { user_id: p.ids.active, skill_id: rustSkillId },
      { user_id: p.ids.active, skill_id: reactSkillId },
    ])
    if (s1) throw s1

    // Configure `member` as a listed member with university, bio, skills, and github_url hidden.
    const { error: u2 } = await p.service
      .from('profiles')
      .update({
        full_name: 'Bob Masked',
        bio: 'SecretQuantumBio',
        university: 'SecretStanfordUniv',
        course: 'Physics',
        year: 4,
        grad_year: 2026,
        github_url: 'https://github.com/bobmasked',
        github_verified: true,
        directory_visible: true,
        hidden_fields: ['university', 'bio', 'skills', 'github_url'],
      })
      .eq('id', p.ids.member)
    if (u2) throw u2

    const { error: c2 } = await p.service.from('consents').insert({
      user_id: p.ids.member,
      kind: 'directory',
      version: 'v1',
      granted: true,
    })
    if (c2) throw c2

    const { error: s2 } = await p.service.from('profile_skills').insert({
      user_id: p.ids.member,
      skill_id: rustSkillId,
    })
    if (s2) throw s2

    // Configure `lead` with directory_visible = true but NO directory consent.
    const { error: u3 } = await p.service
      .from('profiles')
      .update({
        full_name: 'Carol NoConsent',
        directory_visible: true,
      })
      .eq('id', p.ids.lead)
    if (u3) throw u3

    // Configure `epm` with directory_visible = true, consent granted then revoked.
    const { error: u4 } = await p.service
      .from('profiles')
      .update({
        full_name: 'Dave RevokedConsent',
        directory_visible: true,
      })
      .eq('id', p.ids.epm)
    if (u4) throw u4

    const t0 = new Date(Date.now() - 10_000).toISOString()
    const t1 = new Date().toISOString()
    const { error: c4 } = await p.service.from('consents').insert([
      { user_id: p.ids.epm, kind: 'directory', version: 'v1', granted: true, created_at: t0 },
      { user_id: p.ids.epm, kind: 'directory', version: 'v1', granted: false, created_at: t1 },
    ])
    if (c4) throw c4

    // Configure `suspended` with directory_visible = true and consent granted (still must be absent).
    const { error: u5 } = await p.service
      .from('profiles')
      .update({
        full_name: 'Eve SuspendedTarget',
        directory_visible: true,
      })
      .eq('id', p.ids.suspended)
    if (u5) throw u5

    const { error: c5 } = await p.service.from('consents').insert({
      user_id: p.ids.suspended,
      kind: 'directory',
      version: 'v1',
      granted: true,
    })
    if (c5) throw c5
  })

  it('masks hidden fields and prevents leaking them via p_q, p_university, or p_skills', async () => {
    // Searching by Bob's visible name returns Bob with hidden fields nulled/emptied.
    const { data: byName, error: e1 } = await p.clients.active.rpc('search_directory', {
      p_q: 'Bob Masked',
    })
    expect(e1).toBeNull()
    expect(byName).toHaveLength(1)
    expect(byName[0]).toMatchObject({
      id: p.ids.member,
      handle: 'member',
      full_name: 'Bob Masked',
      bio: null,
      university: null,
      github_url: null,
      github_verified: false,
      skills: [],
      course: 'Physics',
      year: 4,
    })

    // Hidden bio must not match p_q.
    const { data: byBio, error: e2 } = await p.clients.active.rpc('search_directory', {
      p_q: 'SecretQuantumBio',
    })
    expect(e2).toBeNull()
    expect(byBio).toHaveLength(0)

    // Hidden university must not match p_university or p_q.
    const { data: byUniv, error: e3 } = await p.clients.active.rpc('search_directory', {
      p_university: 'SecretStanford',
    })
    expect(e3).toBeNull()
    expect(byUniv).toHaveLength(0)

    const { data: byUnivQ, error: e4 } = await p.clients.active.rpc('search_directory', {
      p_q: 'SecretStanford',
    })
    expect(e4).toBeNull()
    expect(byUnivQ).toHaveLength(0)

    // Hidden skills must not match p_skills or p_q (only Alice matches Rust, not Bob).
    const { data: bySkill, error: e5 } = await p.clients.active.rpc('search_directory', {
      p_skills: ['rust'],
    })
    expect(e5).toBeNull()
    expect(bySkill.map((r: { handle: string }) => r.handle)).toEqual(['active'])
    expect(bySkill[0].skills).toEqual(['React', 'Rust'])
    expect(Number(bySkill[0].total_count)).toBe(1)

    const { data: bySkillQ, error: e6 } = await p.clients.active.rpc('search_directory', {
      p_q: 'Rust',
    })
    expect(e6).toBeNull()
    expect(bySkillQ.map((r: { handle: string }) => r.handle)).toEqual(['active'])
  })

  it('excludes users without active directory consent or with revoked consent', async () => {
    const { data, error } = await p.clients.active.rpc('search_directory', {})
    expect(error).toBeNull()
    const handles = data.map((r: { handle: string }) => r.handle)
    expect(handles).toContain('active')
    expect(handles).toContain('member')
    expect(handles).not.toContain('lead') // directory_visible=true, no consent
    expect(handles).not.toContain('epm') // directory_visible=true, latest consent granted=false
    expect(handles).not.toContain('unlisted') // directory_visible=false
    expect(handles).not.toContain('suspended') // suspended target
  })

  it('blocks suspended caller even with a live JWT obtained before suspension', async () => {
    // Create a fresh active user, sign in to obtain a live JWT, then suspend them.
    const url = process.env.VITE_SUPABASE_URL!
    const publishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY!
    const email = `live_suspend${TEST_EMAIL_DOMAIN}`

    const { data: created, error: createErr } = await p.service.auth.admin.createUser({
      email,
      password: TEST_PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: 'Live Suspend' },
    })
    if (createErr || !created.user) throw createErr ?? new Error('create failed')

    try {
      const { error: actErr } = await p.service
        .from('profiles')
        .update({ handle: 'live_suspend', status: 'active' })
        .eq('id', created.user.id)
      if (actErr) throw actErr

      const liveClient = createClient(url, publishableKey, { auth: { persistSession: false } })
      const { error: signInErr } = await liveClient.auth.signInWithPassword({
        email,
        password: TEST_PASSWORD,
      })
      if (signInErr) throw signInErr

      // Before suspension: can see listed members.
      const { data: beforeRows, error: beforeErr } = await liveClient.rpc('search_directory', {})
      expect(beforeErr).toBeNull()
      expect(beforeRows.length).toBeGreaterThanOrEqual(2)

      // Suspend the user in DB while their JWT is still live.
      const { error: suspErr } = await p.service
        .from('profiles')
        .update({ status: 'suspended' })
        .eq('id', created.user.id)
      if (suspErr) throw suspErr

      // Immediately after suspension: same live JWT gets 0 rows.
      const { data: afterRows, error: afterErr } = await liveClient.rpc('search_directory', {})
      expect(afterErr).toBeNull()
      expect(afterRows).toHaveLength(0)
    } finally {
      await p.service.auth.admin.deleteUser(created.user.id)
    }
  })

  it('denies anon, onboarding, applied, and rejected callers', async () => {
    // anon has execute revoked -> error
    const { data: anonData, error: anonErr } = await p.anon.rpc('search_directory', {})
    expect(anonErr).not.toBeNull()
    expect(anonData).toBeNull()

    // onboarding and applied -> 0 rows
    const { data: onbData, error: onbErr } = await p.clients.onboarding.rpc('search_directory', {})
    expect(onbErr).toBeNull()
    expect(onbData).toHaveLength(0)

    const { data: appData, error: appErr } = await p.clients.applied.rpc('search_directory', {})
    expect(appErr).toBeNull()
    expect(appData).toHaveLength(0)

    // rejected caller -> 0 rows
    const { error: rejErr } = await p.service
      .from('profiles')
      .update({ status: 'rejected' })
      .eq('id', p.ids.applied)
    if (rejErr) throw rejErr

    try {
      const { data: rejData, error: rejCallErr } = await p.clients.applied.rpc('search_directory', {})
      expect(rejCallErr).toBeNull()
      expect(rejData).toHaveLength(0)
    } finally {
      await p.service.from('profiles').update({ status: 'applied' }).eq('id', p.ids.applied)
    }
  })

  it('filters accurately by p_handle for listed, unlisted, suspended, and nonexistent handles', async () => {
    const { data: listed, error: e1 } = await p.clients.active.rpc('search_directory', {
      p_handle: 'ACTIVE',
    })
    expect(e1).toBeNull()
    expect(listed).toHaveLength(1)
    expect(listed[0].handle).toBe('active')

    for (const handle of ['unlisted', 'suspended', 'does_not_exist']) {
      const { data, error } = await p.clients.active.rpc('search_directory', { p_handle: handle })
      expect(error).toBeNull()
      expect(data).toHaveLength(0)
    }
  })

  it(
    'performs search_directory under 1000 ms across 500 synthetic listed profiles',
    async () => {
      const total = 500
      const batchSize = 25
      const createdIds: string[] = []

      try {
        for (let start = 0; start < total; start += batchSize) {
          const indices = Array.from(
            { length: Math.min(batchSize, total - start) },
            (_, k) => start + k,
          )
          const results = await Promise.all(
            indices.map((i) =>
              p.service.auth.admin.createUser({
                email: `bench_${String(i).padStart(3, '0')}${TEST_EMAIL_DOMAIN}`,
                password: TEST_PASSWORD,
                email_confirm: true,
                user_metadata: { full_name: `Bench User ${String(i).padStart(3, '0')}` },
              }),
            ),
          )
          for (const res of results) {
            if (res.error || !res.data.user) {
              throw res.error ?? new Error('Failed to create synthetic benchmark user')
            }
            createdIds.push(res.data.user.id)
          }
        }

        const profileRows = createdIds.map((id, i) => ({
          id,
          handle: `bench_${String(i).padStart(3, '0')}`,
          full_name: `Bench User ${String(i).padStart(3, '0')}`,
          bio: `Synthetic benchmark contributor #${i}`,
          university: i % 2 === 0 ? 'Benchmark Tech' : 'State University',
          year: (i % 4) + 1,
          status: 'active' as const,
          directory_visible: true,
        }))

        const { error: profErr } = await p.service.from('profiles').upsert(profileRows, {
          onConflict: 'id',
        })
        if (profErr) throw profErr

        const consentRows = createdIds.map((id) => ({
          user_id: id,
          kind: 'directory',
          version: 'v1',
          granted: true,
        }))
        const { error: consErr } = await p.service.from('consents').insert(consentRows)
        if (consErr) throw consErr

        const skillRows = createdIds.map((id, i) => ({
          user_id: id,
          skill_id: i % 2 === 0 ? rustSkillId : reactSkillId,
        }))
        const { error: skillErr } = await p.service.from('profile_skills').insert(skillRows)
        if (skillErr) throw skillErr

        const t0 = performance.now()
        const { data, error } = await p.clients.active.rpc('search_directory', {
          p_q: 'Bench',
          p_limit: 24,
        })
        const elapsedMs = performance.now() - t0

        expect(error).toBeNull()
        expect(data).toHaveLength(24)
        expect(Number(data[0].total_count)).toBe(500)
        console.info(`[directory-bench] search_directory(p_q='Bench', p_limit=24) over 500 profiles: ${elapsedMs.toFixed(2)} ms`)
        expect(elapsedMs).toBeLessThan(1000)
      } finally {
        for (let start = 0; start < createdIds.length; start += batchSize) {
          const chunk = createdIds.slice(start, start + batchSize)
          await Promise.all(chunk.map((id) => p.service.auth.admin.deleteUser(id)))
        }
      }
    },
    120_000,
  )
})

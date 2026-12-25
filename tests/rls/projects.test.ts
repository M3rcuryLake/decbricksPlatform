import { beforeAll, describe, expect, it } from 'vitest'
import { createPersonas, type Persona, type Personas } from './setup.ts'

describe('Task 3.1: Projects schema, confidential brief vault, slot triggers, RPCs, and RLS', () => {
  let p: Personas
  let openProjectId: string
  let draftProjectId: string
  const INITIAL_BRIEF = 'CONFIDENTIAL_BRIEF_ALPHA_9942'

  beforeAll(async () => {
    p = await createPersonas()

    // Clean any leftover projects from previous runs.
    const { error: delErr } = await p.service
      .from('projects')
      .delete()
      .in('slug', [
        'alpha-open',
        'beta-draft',
        'admin-created',
        'epm-created',
        'slots-test',
        'denied-proj',
      ])
    if (delErr) throw delErr

    // Create an open project with epm, lead, and member assigned.
    const { data: openId, error: e1 } = await p.clients.admin.rpc('create_project', {
      p_title: 'Alpha Open Project',
      p_slug: 'alpha-open',
      p_summary: 'Publicly visible open project',
      p_tech_stack: ['TypeScript', 'Postgres'],
      p_member_slots: 2,
      p_brief: INITIAL_BRIEF,
      p_epm_id: p.ids.epm,
      p_lead_id: p.ids.lead,
    })
    if (e1) throw e1
    openProjectId = openId as string

    const { error: openStatusErr } = await p.clients.epm
      .from('projects')
      .update({ status: 'open' })
      .eq('id', openProjectId)
    if (openStatusErr) throw openStatusErr

    const { error: addMemberErr } = await p.clients.epm.from('project_members').insert({
      project_id: openProjectId,
      user_id: p.ids.member,
      role: 'member',
    })
    if (addMemberErr) throw addMemberErr

    // Create a draft project with epm, lead, and member assigned.
    const { data: draftId, error: e2 } = await p.clients.admin.rpc('create_project', {
      p_title: 'Beta Draft Project',
      p_slug: 'beta-draft',
      p_summary: 'Internal draft project',
      p_member_slots: 3,
      p_brief: 'DRAFT_SECRET_BRIEF',
      p_epm_id: p.ids.epm,
      p_lead_id: p.ids.lead,
    })
    if (e2) throw e2
    draftProjectId = draftId as string

    const { error: addDraftMemberErr } = await p.clients.epm.from('project_members').insert({
      project_id: draftProjectId,
      user_id: p.ids.member,
      role: 'member',
    })
    if (addDraftMemberErr) throw addDraftMemberErr
  })

  it('denies direct select on project_briefs for EVERY persona including admin', async () => {
    const personasToCheck: Persona[] = [
      'onboarding',
      'applied',
      'active',
      'member',
      'lead',
      'epm',
      'admin',
      'suspended',
    ]

    const { data: anonData, error: anonErr } = await p.anon.from('project_briefs').select('*')
    expect(anonErr).not.toBeNull()
    expect(anonData).toBeNull()

    for (const persona of personasToCheck) {
      const { data, error } = await p.clients[persona].from('project_briefs').select('*')
      expect(error, `expected direct select on project_briefs to fail for ${persona}`).not.toBeNull()
      expect(data).toBeNull()
    }
  })

  it('refuses get_project_brief for anon, onboarding, applied, suspended, active non-member, and other_epm', async () => {
    const { data: anonData, error: anonErr } = await p.anon.rpc('get_project_brief', {
      p_project: openProjectId,
    })
    expect(anonErr).not.toBeNull()
    expect(anonData).toBeNull()

    const refused: Persona[] = ['onboarding', 'applied', 'suspended', 'active', 'other_epm']
    for (const persona of refused) {
      const { data, error } = await p.clients[persona].rpc('get_project_brief', {
        p_project: openProjectId,
      })
      expect(error, `expected get_project_brief to fail for ${persona}`).not.toBeNull()
      expect(error?.message).toContain('NOT_ALLOWED')
      expect(data).toBeNull()
    }
  })

  it('allows get_project_brief for member, lead, epm, and admin and audits EVERY call', async () => {
    const allowed: Persona[] = ['member', 'lead', 'epm', 'admin']

    const { count: beforeCount, error: beforeErr } = await p.service
      .from('audit_log')
      .select('id', { count: 'exact', head: true })
      .eq('action', 'brief.read')
      .eq('target_id', openProjectId)
    expect(beforeErr).toBeNull()

    for (const persona of allowed) {
      const { data, error } = await p.clients[persona].rpc('get_project_brief', {
        p_project: openProjectId,
      })
      expect(error, `expected get_project_brief to succeed for ${persona}`).toBeNull()
      expect(data).toBe(INITIAL_BRIEF)
    }

    const { data: logs, error: afterErr } = await p.service
      .from('audit_log')
      .select('actor_id, action, target_type, target_id, meta')
      .eq('action', 'brief.read')
      .eq('target_id', openProjectId)
      .order('created_at', { ascending: false })
      .limit(allowed.length)

    expect(afterErr).toBeNull()
    expect(logs).toHaveLength(allowed.length)

    const { count: afterCount } = await p.service
      .from('audit_log')
      .select('id', { count: 'exact', head: true })
      .eq('action', 'brief.read')
      .eq('target_id', openProjectId)
    expect((afterCount ?? 0) - (beforeCount ?? 0)).toBe(allowed.length)

    const actors = new Set(logs?.map((l) => l.actor_id))
    for (const persona of allowed) {
      expect(actors.has(p.ids[persona])).toBe(true)
    }
    for (const log of logs ?? []) {
      expect(log.target_type).toBe('projects')
      expect(JSON.stringify(log.meta)).not.toContain(INITIAL_BRIEF)
    }
  })

  it('allows save_project_brief for lead, epm, and admin; refuses member and non-members; audits updates', async () => {
    const refused: Persona[] = ['member', 'active', 'other_epm', 'suspended', 'onboarding']
    for (const persona of refused) {
      const { error } = await p.clients[persona].rpc('save_project_brief', {
        p_project: openProjectId,
        p_brief: `UNAUTHORIZED_${persona}`,
      })
      expect(error, `expected save_project_brief to fail for ${persona}`).not.toBeNull()
      expect(error?.message).toContain('NOT_ALLOWED')
    }

    const { error: anonErr } = await p.anon.rpc('save_project_brief', {
      p_project: openProjectId,
      p_brief: 'UNAUTHORIZED_ANON',
    })
    expect(anonErr).not.toBeNull()

    const { count: beforeCount } = await p.service
      .from('audit_log')
      .select('id', { count: 'exact', head: true })
      .eq('action', 'brief.updated')
      .eq('target_id', openProjectId)

    const writers: Persona[] = ['lead', 'epm', 'admin']
    for (const persona of writers) {
      const updatedText = `UPDATED_BY_${persona}_SECRET`
      const { error } = await p.clients[persona].rpc('save_project_brief', {
        p_project: openProjectId,
        p_brief: updatedText,
      })
      expect(error, `expected save_project_brief to succeed for ${persona}`).toBeNull()

      const { data: readBack, error: readErr } = await p.clients[persona].rpc('get_project_brief', {
        p_project: openProjectId,
      })
      expect(readErr).toBeNull()
      expect(readBack).toBe(updatedText)
    }

    const { data: updateLogs, error: logErr } = await p.service
      .from('audit_log')
      .select('actor_id, action, target_type, target_id, meta')
      .eq('action', 'brief.updated')
      .eq('target_id', openProjectId)
      .order('created_at', { ascending: false })
      .limit(writers.length)
    expect(logErr).toBeNull()
    expect(updateLogs).toHaveLength(writers.length)

    const { count: afterCount } = await p.service
      .from('audit_log')
      .select('id', { count: 'exact', head: true })
      .eq('action', 'brief.updated')
      .eq('target_id', openProjectId)
    expect((afterCount ?? 0) - (beforeCount ?? 0)).toBe(writers.length)

    for (const log of updateLogs ?? []) {
      expect(log.target_type).toBe('projects')
      expect(JSON.stringify(log.meta)).not.toContain('SECRET')
    }
  })

  it('allows create_project for admin and epm and refuses active, lead, onboarding, suspended, anon', async () => {
    const { data: adminProjId, error: adminErr } = await p.clients.admin.rpc('create_project', {
      p_title: 'Admin Created Project',
      p_slug: 'admin-created',
      p_brief: 'ADMIN_BRIEF_SECRET',
    })
    expect(adminErr).toBeNull()
    expect(typeof adminProjId).toBe('string')

    // epm calling without p_epm_id defaults exec_pm to caller.
    const { data: epmProjId, error: epmErr } = await p.clients.epm.rpc('create_project', {
      p_title: 'EPM Created Project',
      p_slug: 'epm-created',
      p_brief: 'EPM_BRIEF_SECRET',
    })
    expect(epmErr).toBeNull()
    expect(typeof epmProjId).toBe('string')

    const { data: epmMember } = await p.service
      .from('project_members')
      .select('role')
      .eq('project_id', epmProjId)
      .eq('user_id', p.ids.epm)
      .single()
    expect(epmMember?.role).toBe('exec_pm')

    const { data: createdLog } = await p.service
      .from('audit_log')
      .select('actor_id, action, target_type, target_id, meta')
      .eq('action', 'project.created')
      .eq('target_id', epmProjId)
      .single()
    expect(createdLog?.actor_id).toBe(p.ids.epm)
    expect(createdLog?.target_type).toBe('projects')
    expect(JSON.stringify(createdLog?.meta)).not.toContain('EPM_BRIEF_SECRET')

    const refused: Persona[] = ['active', 'lead', 'onboarding', 'suspended']
    for (const persona of refused) {
      const { data, error } = await p.clients[persona].rpc('create_project', {
        p_title: 'Denied Project',
        p_slug: 'denied-proj',
      })
      expect(error, `expected create_project to fail for ${persona}`).not.toBeNull()
      expect(error?.message).toContain('NOT_ALLOWED')
      expect(data).toBeNull()
    }

    const { error: anonErr } = await p.anon.rpc('create_project', {
      p_title: 'Anon Denied',
      p_slug: 'denied-proj',
    })
    expect(anonErr).not.toBeNull()
  })

  it('enforces member_slots trigger (excludes lead/epm, rejects overflow, blocks lowering below count)', async () => {
    const { data: slotProjId, error: createErr } = await p.clients.admin.rpc('create_project', {
      p_title: 'Slots Enforcement Project',
      p_slug: 'slots-test',
      p_member_slots: 2,
      p_epm_id: p.ids.epm,
      p_lead_id: p.ids.lead,
    })
    expect(createErr).toBeNull()

    // Lead + EPM do NOT count toward member_slots (2): we can add 2 members.
    const { error: m1Err } = await p.clients.epm.from('project_members').insert({
      project_id: slotProjId,
      user_id: p.ids.member,
      role: 'member',
    })
    expect(m1Err).toBeNull()

    const { error: m2Err } = await p.clients.epm.from('project_members').insert({
      project_id: slotProjId,
      user_id: p.ids.active,
      role: 'member',
    })
    expect(m2Err).toBeNull()

    // 3rd member (member_slots + 1) must be refused with project_full.
    const { error: m3Err } = await p.clients.epm.from('project_members').insert({
      project_id: slotProjId,
      user_id: p.ids.applicant,
      role: 'member',
    })
    expect(m3Err).not.toBeNull()
    expect(m3Err?.message).toContain('project_full')

    // Updating an existing member row in place must not falsely trigger project_full.
    const { error: selfUpdErr } = await p.clients.epm
      .from('project_members')
      .update({ role: 'member' })
      .eq('project_id', slotProjId)
      .eq('user_id', p.ids.member)
    expect(selfUpdErr).toBeNull()

    // Second lead on same project must be blocked by one_lead_one_epm unique index.
    const { error: dupLeadErr } = await p.clients.admin.from('project_members').insert({
      project_id: slotProjId,
      user_id: p.ids.unlisted,
      role: 'lead',
    })
    expect(dupLeadErr).not.toBeNull()

    // Lowering member_slots below current member count (2 -> 1) must fail with slots_below_members.
    const { error: lowerErr } = await p.clients.epm
      .from('projects')
      .update({ member_slots: 1 })
      .eq('id', slotProjId)
    expect(lowerErr).not.toBeNull()
    expect(lowerErr?.message).toContain('slots_below_members')

    // Raising member_slots to 3 succeeds and then allows adding the 3rd member.
    const { error: raiseErr } = await p.clients.epm
      .from('projects')
      .update({ member_slots: 3 })
      .eq('id', slotProjId)
    expect(raiseErr).toBeNull()

    const { error: m3OkErr } = await p.clients.epm.from('project_members').insert({
      project_id: slotProjId,
      user_id: p.ids.applicant,
      role: 'member',
    })
    expect(m3OkErr).toBeNull()
  })

  it('hides draft projects from active non-members and exposes them to assigned team and admin', async () => {
    // Active non-member and other_epm cannot see draft project, but CAN see open project.
    for (const persona of ['active', 'other_epm'] as Persona[]) {
      const { data: draftRows, error: dErr } = await p.clients[persona]
        .from('projects')
        .select('id')
        .eq('id', draftProjectId)
      expect(dErr).toBeNull()
      expect(draftRows).toHaveLength(0)

      const { data: openRows, error: oErr } = await p.clients[persona]
        .from('projects')
        .select('id')
        .eq('id', openProjectId)
      expect(oErr).toBeNull()
      expect(openRows).toHaveLength(1)
    }

    // Assigned team (member, lead, epm) and admin CAN see draft project.
    for (const persona of ['member', 'lead', 'epm', 'admin'] as Persona[]) {
      const { data: draftRows, error: dErr } = await p.clients[persona]
        .from('projects')
        .select('id')
        .eq('id', draftProjectId)
      expect(dErr).toBeNull()
      expect(draftRows, `expected ${persona} to see draft project`).toHaveLength(1)
    }

    // Onboarding and suspended personas see neither open nor draft projects.
    for (const persona of ['onboarding', 'suspended'] as Persona[]) {
      const { data, error } = await p.clients[persona]
        .from('projects')
        .select('id')
        .in('id', [openProjectId, draftProjectId])
      expect(error).toBeNull()
      expect(data).toHaveLength(0)
    }

    // Applied (unverified) contributors can browse open projects, never draft projects.
    const { data: appliedRows, error: appErr } = await p.clients.applied
      .from('projects')
      .select('id')
      .in('id', [openProjectId, draftProjectId])
    expect(appErr).toBeNull()
    expect(appliedRows?.map((r) => r.id)).toEqual([openProjectId])

    // list_project_team enforces the same visibility rules and returns minimal team fields.
    const { data: activeTeam, error: tErr } = await p.clients.active.rpc('list_project_team', {
      p_project_ids: [openProjectId, draftProjectId],
    })
    expect(tErr).toBeNull()
    expect(activeTeam.every((r: { project_id: string }) => r.project_id === openProjectId)).toBe(true)
    expect(activeTeam.map((r: { handle: string }) => r.handle).sort()).toEqual([
      'epm',
      'lead',
      'member',
    ])

    const { data: memberTeam, error: mTErr } = await p.clients.member.rpc('list_project_team', {
      p_project_ids: [draftProjectId],
    })
    expect(mTErr).toBeNull()
    expect(memberTeam).toHaveLength(3)

    const { data: suspendedTeam, error: sTErr } = await p.clients.suspended.rpc('list_project_team', {
      p_project_ids: [openProjectId],
    })
    expect(sTErr).toBeNull()
    expect(suspendedTeam).toHaveLength(0)
  })
})

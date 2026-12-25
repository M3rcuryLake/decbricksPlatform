import { beforeAll, describe, expect, it } from 'vitest'
import { createPersonas, type Personas } from './setup.ts'

describe('v1.5 Features (B1-B5) & Track A Security Hardening', () => {
  let p: Personas
  let projectId: string
  let completedProjectId: string
  let milestoneId: string

  beforeAll(async () => {
    p = await createPersonas()

    // Ensure active user has directory consent and test fields (keep existing locked handle 'active').
    const { error: activeUpdErr } = await p.service
      .from('profiles')
      .update({
        full_name: 'V15 Active Builder',
        university: 'Test Tech 100%',
        directory_visible: true,
        availability: 'available',
        weekly_hours: 15,
      })
      .eq('id', p.ids.active)
    if (activeUpdErr) throw activeUpdErr

    await p.service.from('consents').insert({
      user_id: p.ids.active,
      kind: 'directory',
      version: 'v1',
      granted: true,
    })

    // Ensure a shared skill exists for active user
    const { data: skillId } = await p.clients.active.rpc('add_skill', { skill_name: 'RustLang' })
    await p.service
      .from('profile_skills')
      .upsert({ user_id: p.ids.active, skill_id: skillId as number })

    // Create an open project with lead + epm + member
    const { data: projId, error: projErr } = await p.clients.epm.rpc('create_project', {
      p_title: 'V15 Milestone Build',
      p_slug: `v15-milestone-${Date.now()}`,
      p_summary: 'Testing v1.5 features',
      p_tech_stack: ['RustLang', 'Postgres'],
      p_member_slots: 3,
      p_brief: 'SECRET_V15_BRIEF',
      p_epm_id: p.ids.epm,
      p_lead_id: p.ids.lead,
    })
    if (projErr) throw projErr
    projectId = projId as string

    await p.service.from('projects').update({ status: 'open' }).eq('id', projectId)
    await p.service
      .from('project_members')
      .insert({ project_id: projectId, user_id: p.ids.member, role: 'member' })

    // Create a completed project for B5 portfolio summary
    const { data: compId, error: compErr } = await p.clients.epm.rpc('create_project', {
      p_title: 'V15 Shipped Build',
      p_slug: `v15-shipped-${Date.now()}`,
      p_summary: 'Completed build',
      p_tech_stack: ['TypeScript'],
      p_member_slots: 2,
      p_brief: 'SECRET_SHIPPED_BRIEF',
      p_epm_id: p.ids.epm,
      p_lead_id: p.ids.lead,
    })
    if (compErr) throw compErr
    completedProjectId = compId as string
    await p.service
      .from('project_members')
      .insert({ project_id: completedProjectId, user_id: p.ids.active, role: 'member' })
    await p.service.from('projects').update({ status: 'completed' }).eq('id', completedProjectId)
    await p.service.from('reviews').insert({
      project_id: completedProjectId,
      reviewer_id: p.ids.lead,
      reviewee_id: p.ids.active,
      rating: 5,
      comment: 'Solid shipping velocity.',
    })
  }, 120_000)

  it('Track A: escapes ILIKE wildcards in search_directory and blocks suspended resumes mutations', async () => {
    const literalPercent = await p.clients.active.rpc('search_directory', { p_q: '100%' })
    expect(literalPercent.error).toBeNull()
    expect(literalPercent.data?.some((r: { id: string }) => r.id === p.ids.active)).toBe(
      true,
    )

    const wildcardOnly = await p.clients.active.rpc('search_directory', { p_q: '%%%%' })
    expect(wildcardOnly.error).toBeNull()
    expect(wildcardOnly.data?.length).toBe(0)

    const { error: suspResumeErr } = await p.clients.suspended.from('resumes').insert({
      user_id: p.ids.suspended,
      storage_path: `${p.ids.suspended}/resume.pdf`,
    })
    expect(suspResumeErr).not.toBeNull()
  })

  it('B1: enforces milestone RLS for team/managers vs non-members and member field restrictions', async () => {
    // Lead creates a milestone assigned to member
    const createRes = await p.clients.lead
      .from('project_milestones')
      .insert({
        project_id: projectId,
        title: 'Ship API layer',
        assignee_id: p.ids.member,
        created_by: p.ids.lead,
      })
      .select('id')
      .single()
    expect(createRes.error).toBeNull()
    milestoneId = createRes.data!.id as string

    // Non-member active user cannot read milestones
    const nonMemberRead = await p.clients.active
      .from('project_milestones')
      .select('id')
      .eq('project_id', projectId)
    expect(nonMemberRead.data).toEqual([])

    // Assigned member can submit deliverable_url and move to in_review
    const memberSubmit = await p.clients.member
      .from('project_milestones')
      .update({
        status: 'in_review',
        deliverable_url: 'https://github.com/decbricks/pr/1',
      })
      .eq('id', milestoneId)
    expect(memberSubmit.error).toBeNull()

    // Assigned member CANNOT self-approve to done or rename title
    const memberDone = await p.clients.member
      .from('project_milestones')
      .update({ status: 'done' })
      .eq('id', milestoneId)
    expect(memberDone.error).not.toBeNull()

    const memberRename = await p.clients.member
      .from('project_milestones')
      .update({ title: 'Hacked title' })
      .eq('id', milestoneId)
    expect(memberRename.error).not.toBeNull()

    // Lead CAN mark milestone done
    const leadDone = await p.clients.lead
      .from('project_milestones')
      .update({ status: 'done' })
      .eq('id', milestoneId)
    expect(leadDone.error).toBeNull()
  })

  it('B2: notifies matching opted-in active contributors once without brief text', async () => {
    // Active user opts in (default) and matches RustLang skill
    const first = await p.clients.epm.rpc('notify_project_opened', { p_project: projectId })
    expect(first.error).toBeNull()
    expect(Number(first.data)).toBeGreaterThanOrEqual(1)

    // Verify active user received project_opened without brief text
    const notifs = await p.clients.active
      .from('notifications')
      .select('type, payload')
      .eq('type', 'project_opened')
    const match = notifs.data?.find(
      (n) => (n.payload as Record<string, unknown>)?.project_id === projectId,
    )
    expect(match).toBeDefined()
    expect(JSON.stringify(match?.payload)).not.toContain('SECRET_V15_BRIEF')

    // Second call is idempotent (0 duplicate notifications)
    const second = await p.clients.epm.rpc('notify_project_opened', { p_project: projectId })
    expect(second.error).toBeNull()
    expect(second.data).toBe(0)

    // Ordinary member cannot trigger fan-out
    const unauth = await p.clients.active.rpc('notify_project_opened', { p_project: projectId })
    expect(unauth.error).not.toBeNull()
  })

  it('B3 & B4: allows availability self-update, blocks status_reason self-update, persists admin rejection reason', async () => {
    const availOk = await p.clients.active
      .from('profiles')
      .update({ availability: 'busy', weekly_hours: 10 })
      .eq('id', p.ids.active)
    expect(availOk.error).toBeNull()

    const reasonCheat = await p.clients.active
      .from('profiles')
      .update({ status_reason: 'forged' })
      .eq('id', p.ids.active)
    expect(reasonCheat.error).not.toBeNull()

    const rej = await p.clients.admin.rpc('admin_set_status', {
      target_user: p.ids.applied,
      new_status: 'rejected',
      reason: 'Please add a GitHub portfolio link',
    })
    expect(rej.error).toBeNull()

    const { data: appliedRow } = await p.clients.applied
      .from('profiles')
      .select('status, status_reason')
      .eq('id', p.ids.applied)
      .single()
    expect(appliedRow?.status).toBe('rejected')
    expect(appliedRow?.status_reason).toBe('Please add a GitHub portfolio link')
  })

  it('B5: returns shipped portfolio summary for listed active user and hides unlisted/non-active', async () => {
    const { data: activeProfile } = await p.service
      .from('profiles')
      .select('handle')
      .eq('id', p.ids.active)
      .single()
    const activeHandle = activeProfile!.handle as string

    const summary = await p.clients.member.rpc('get_contributor_summary', {
      p_handle: activeHandle,
    })
    expect(summary.error).toBeNull()
    const row = summary.data?.[0]
    expect(Number(row?.completed_projects)).toBeGreaterThanOrEqual(1)
    expect(Number(row?.review_count)).toBeGreaterThanOrEqual(1)
    expect(Number(row?.avg_rating)).toBe(5)
    expect(JSON.stringify(row?.shipped_projects)).toContain('V15 Shipped Build')
    expect(JSON.stringify(row?.shipped_projects)).not.toContain('SECRET_SHIPPED_BRIEF')

    // Unlisted user returns empty (no handle oracle)
    const { data: unlistedProfile } = await p.service
      .from('profiles')
      .select('handle')
      .eq('id', p.ids.unlisted)
      .single()
    const unlistedHandle = unlistedProfile!.handle as string

    await p.service
      .from('profiles')
      .update({ directory_visible: false })
      .eq('id', p.ids.unlisted)
    const hidden = await p.clients.member.rpc('get_contributor_summary', {
      p_handle: unlistedHandle,
    })
    expect(hidden.error).toBeNull()
    expect(hidden.data).toEqual([])
  })
})

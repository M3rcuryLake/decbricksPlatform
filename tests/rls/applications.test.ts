import { beforeAll, describe, expect, it } from 'vitest'
import { createPersonas, type Personas } from './setup.ts'

const resumePath = (userId: string) => `${userId}/resume.pdf`

function pdf(): Blob {
  return new Blob(['%PDF-1.4\n%test-resume\n'], { type: 'application/pdf' })
}

describe('Tasks 4.1 & 4.2: Applications, staff resume access, decide_application RPC, and concurrency', () => {
  let p: Personas
  let openProjectId: string
  let otherProjectId: string
  let draftProjectId: string
  let inProgressProjectId: string
  let completedProjectId: string
  let raceProjectId: string

  beforeAll(async () => {
    p = await createPersonas()

    // Clean any leftover projects from previous runs.
    const { error: delErr } = await p.service
      .from('projects')
      .delete()
      .in('slug', [
        'app-open',
        'app-other',
        'app-draft',
        'app-in-progress',
        'app-completed',
        'app-race',
      ])
    if (delErr) throw delErr

    async function createProject(
      slug: string,
      status: 'draft' | 'open' | 'in_progress' | 'completed',
      opts?: { slots?: number; epmId?: string; leadId?: string | null },
    ): Promise<string> {
      const { data, error } = await p.clients.admin.rpc('create_project', {
        p_title: `Project ${slug}`,
        p_slug: slug,
        p_member_slots: opts?.slots ?? 3,
        p_epm_id: opts?.epmId ?? p.ids.epm,
        p_lead_id: opts?.leadId === undefined ? p.ids.lead : opts.leadId,
      })
      if (error) throw error
      const id = data as string
      if (status !== 'draft') {
        const { error: uErr } = await p.service
          .from('projects')
          .update({ status })
          .eq('id', id)
        if (uErr) throw uErr
      }
      return id
    }

    openProjectId = await createProject('app-open', 'open', { slots: 3 })
    otherProjectId = await createProject('app-other', 'open', {
      slots: 3,
      epmId: p.ids.other_epm,
      leadId: null,
    })
    draftProjectId = await createProject('app-draft', 'draft')
    inProgressProjectId = await createProject('app-in-progress', 'in_progress')
    completedProjectId = await createProject('app-completed', 'completed')
    raceProjectId = await createProject('app-race', 'open', { slots: 1 })

    // Upload a resume for applicant.
    const up = await p.clients.applicant.storage
      .from('resumes')
      .upload(resumePath(p.ids.applicant), pdf(), { contentType: 'application/pdf', upsert: true })
    if (up.error) throw up.error

    const row = await p.clients.applicant
      .from('resumes')
      .upsert({ user_id: p.ids.applicant, storage_path: resumePath(p.ids.applicant) })
    if (row.error) throw row.error
  }, 120_000)

  it('refuses applications to draft, in_progress, and completed projects', async () => {
    for (const projId of [draftProjectId, inProgressProjectId, completedProjectId]) {
      const { error } = await p.clients.applicant.from('applications').insert({
        project_id: projId,
        user_id: p.ids.applicant,
        note: 'Cannot apply to closed project',
      })
      expect(error, `expected insert into non-open project ${projId} to fail`).not.toBeNull()
    }

    // Inactive personas cannot apply even to open projects.
    for (const persona of ['onboarding', 'applied', 'suspended'] as const) {
      const { error } = await p.clients[persona].from('applications').insert({
        project_id: openProjectId,
        user_id: p.ids[persona],
        note: 'Not active',
      })
      expect(error).not.toBeNull()
    }
  })

  it('prevents duplicate pending/accepted applications and enforces own-withdraw & visibility rules', async () => {
    // Active applies to openProjectId.
    const { data: activeApp, error: e1 } = await p.clients.active
      .from('applications')
      .insert({ project_id: openProjectId, user_id: p.ids.active, note: 'Interested!' })
      .select('id, status')
      .single()
    expect(e1).toBeNull()
    expect(activeApp?.status).toBe('pending')

    // Duplicate pending application fails (unique partial index one_live_application).
    const { error: dupPending } = await p.clients.active.from('applications').insert({
      project_id: openProjectId,
      user_id: p.ids.active,
      note: 'Second try',
    })
    expect(dupPending).not.toBeNull()

    // Applicant cannot read active's application.
    const { data: otherRead, error: otherReadErr } = await p.clients.applicant
      .from('applications')
      .select('id')
      .eq('id', activeApp!.id)
    expect(otherReadErr).toBeNull()
    expect(otherRead).toEqual([])

    // Active cannot accept own application via UPDATE or via decide_application RPC.
    const { error: selfAcceptUpd } = await p.clients.active
      .from('applications')
      .update({ status: 'accepted' })
      .eq('id', activeApp!.id)
    expect(selfAcceptUpd).not.toBeNull()

    const { error: selfAcceptRpc } = await p.clients.active.rpc('decide_application', {
      p_application: activeApp!.id,
      p_accept: true,
    })
    expect(selfAcceptRpc).not.toBeNull()
    expect(selfAcceptRpc?.message).toContain('NOT_ALLOWED')

    // Active CAN withdraw own pending application.
    const { data: withdrawn, error: withdrawErr } = await p.clients.active
      .from('applications')
      .update({ status: 'withdrawn' })
      .eq('id', activeApp!.id)
      .select('status')
      .single()
    expect(withdrawErr).toBeNull()
    expect(withdrawn?.status).toBe('withdrawn')

    // After withdrawal, re-applying succeeds and can be accepted by lead; duplicate after acceptance fails.
    const { data: reapply, error: reapplyErr } = await p.clients.active
      .from('applications')
      .insert({ project_id: openProjectId, user_id: p.ids.active, note: 'Re-applying' })
      .select('id')
      .single()
    expect(reapplyErr).toBeNull()

    const { data: notifId, error: acceptErr } = await p.clients.lead.rpc('decide_application', {
      p_application: reapply!.id,
      p_accept: true,
    })
    expect(acceptErr).toBeNull()
    expect(typeof notifId).toBe('string')

    // Duplicate application after accepted fails (one_live_application covers pending + accepted).
    const { error: dupAccepted } = await p.clients.active.from('applications').insert({
      project_id: openProjectId,
      user_id: p.ids.active,
      note: 'Already accepted',
    })
    expect(dupAccepted).not.toBeNull()

    // Check notification and audit_log were written.
    const { data: notif } = await p.service
      .from('notifications')
      .select('user_id, type, payload')
      .eq('id', notifId)
      .single()
    expect(notif?.user_id).toBe(p.ids.active)
    expect(notif?.type).toBe('application_decided')
    expect(notif?.payload).toMatchObject({
      project_id: openProjectId,
      application_id: reapply!.id,
      accepted: true,
    })

    const { data: audit } = await p.service
      .from('audit_log')
      .select('actor_id, action, target_type, target_id, meta')
      .eq('action', 'application.accepted')
      .eq('target_id', reapply!.id)
      .single()
    expect(audit?.actor_id).toBe(p.ids.lead)
    expect(audit?.target_type).toBe('applications')
    expect(audit?.meta).toMatchObject({
      project_id: openProjectId,
      applicant_id: p.ids.active,
    })
  })

  it('grants lead/epm resume access while application is pending and revokes immediately on reject or withdraw; refuses other_epm', async () => {
    // Before applying, neither lead, epm, nor other_epm can read applicant's resume.
    for (const staff of ['lead', 'epm', 'other_epm'] as const) {
      const row = await p.clients[staff]
        .from('resumes')
        .select('user_id')
        .eq('user_id', p.ids.applicant)
      expect(row.data).toEqual([])
      const dl = await p.clients[staff].storage
        .from('resumes')
        .download(resumePath(p.ids.applicant))
      expect(dl.error).not.toBeNull()
    }

    // Applicant applies to openProjectId (where lead and epm are staff; other_epm is staff of otherProjectId).
    const { data: app1, error: a1Err } = await p.clients.applicant
      .from('applications')
      .insert({ project_id: openProjectId, user_id: p.ids.applicant, note: 'Check my resume' })
      .select('id')
      .single()
    expect(a1Err).toBeNull()

    // Lead & EPM of openProjectId can read resumes row + download file, and see applicant via list_project_applicants.
    for (const staff of ['lead', 'epm'] as const) {
      const row = await p.clients[staff]
        .from('resumes')
        .select('user_id')
        .eq('user_id', p.ids.applicant)
      expect(row.error).toBeNull()
      expect(row.data).toHaveLength(1)

      const dl = await p.clients[staff].storage
        .from('resumes')
        .download(resumePath(p.ids.applicant))
      expect(dl.error).toBeNull()
    }

    const { data: listed, error: listErr } = await p.clients.lead.rpc('list_project_applicants', {
      p_project: openProjectId,
    })
    expect(listErr).toBeNull()
    const applicantRow = listed.find((r: { user_id: string }) => r.user_id === p.ids.applicant)
    expect(applicantRow).toMatchObject({
      application_id: app1!.id,
      handle: 'applicant',
      status: 'pending',
      has_resume: true,
    })

    // other_epm (staff of Q = otherProjectId, not P) is refused resume and list_project_applicants.
    expect(otherProjectId).toBeTruthy()
    const otherRow = await p.clients.other_epm
      .from('resumes')
      .select('user_id')
      .eq('user_id', p.ids.applicant)
    expect(otherRow.data).toEqual([])
    const otherDl = await p.clients.other_epm.storage
      .from('resumes')
      .download(resumePath(p.ids.applicant))
    expect(otherDl.error).not.toBeNull()

    const { data: otherList } = await p.clients.other_epm.rpc('list_project_applicants', {
      p_project: openProjectId,
    })
    expect(otherList).toEqual([])

    // Reject application -> lead and epm lose resume access immediately.
    const { error: rejErr } = await p.clients.epm.rpc('decide_application', {
      p_application: app1!.id,
      p_accept: false,
    })
    expect(rejErr).toBeNull()

    for (const staff of ['lead', 'epm'] as const) {
      const row = await p.clients[staff]
        .from('resumes')
        .select('user_id')
        .eq('user_id', p.ids.applicant)
      expect(row.data).toEqual([])
      const dl = await p.clients[staff].storage
        .from('resumes')
        .download(resumePath(p.ids.applicant))
      expect(dl.error).not.toBeNull()
    }

    // Re-apply then withdraw -> lead and epm gain access while pending, then lose access immediately on withdraw.
    const { data: app2, error: a2Err } = await p.clients.applicant
      .from('applications')
      .insert({ project_id: openProjectId, user_id: p.ids.applicant, note: 'Second attempt' })
      .select('id')
      .single()
    expect(a2Err).toBeNull()

    const whilePending = await p.clients.lead.storage
      .from('resumes')
      .download(resumePath(p.ids.applicant))
    expect(whilePending.error).toBeNull()

    const { error: wErr } = await p.clients.applicant
      .from('applications')
      .update({ status: 'withdrawn' })
      .eq('id', app2!.id)
    expect(wErr).toBeNull()

    for (const staff of ['lead', 'epm'] as const) {
      const row = await p.clients[staff]
        .from('resumes')
        .select('user_id')
        .eq('user_id', p.ids.applicant)
      expect(row.data).toEqual([])
      const dl = await p.clients[staff].storage
        .from('resumes')
        .download(resumePath(p.ids.applicant))
      expect(dl.error).not.toBeNull()
    }
  })

  it('concurrency: two simultaneous accepts on a 1-slot project succeed once and fail once with project_full', async () => {
    const { data: app1Row, error: e1 } = await p.clients.applicant
      .from('applications')
      .insert({ project_id: raceProjectId, user_id: p.ids.applicant, note: 'Race 1' })
      .select('id')
      .single()
    expect(e1).toBeNull()

    const { data: app2Row, error: e2 } = await p.clients.active
      .from('applications')
      .insert({ project_id: raceProjectId, user_id: p.ids.active, note: 'Race 2' })
      .select('id')
      .single()
    expect(e2).toBeNull()

    const results = await Promise.all([
      p.clients.lead.rpc('decide_application', { p_application: app1Row!.id, p_accept: true }),
      p.clients.epm.rpc('decide_application', { p_application: app2Row!.id, p_accept: true }),
    ])

    const succeeded = results.filter((r) => r.error === null)
    const failed = results.filter((r) => r.error !== null)

    expect(succeeded).toHaveLength(1)
    expect(failed).toHaveLength(1)
    expect(failed[0].error?.message).toContain('project_full')

    const { count: memberCount, error: cErr } = await p.service
      .from('project_members')
      .select('user_id', { count: 'exact', head: true })
      .eq('project_id', raceProjectId)
      .eq('role', 'member')
    expect(cErr).toBeNull()
    expect(memberCount).toBe(1)
  })
})

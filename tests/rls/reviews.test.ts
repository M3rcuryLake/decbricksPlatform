import { beforeAll, describe, expect, it } from 'vitest'
import { createPersonas, type Personas } from './setup.ts'

describe('Task 5.1: Reviews schema, constraints, and RLS', () => {
  let p: Personas
  let draftProjectId: string
  let openProjectId: string
  let inProgressProjectId: string
  let completedProjectId: string

  beforeAll(async () => {
    p = await createPersonas()

    const { error: delErr } = await p.service
      .from('projects')
      .delete()
      .in('slug', ['rev-draft', 'rev-open', 'rev-in-progress', 'rev-completed'])
    if (delErr) throw delErr

    async function createProjectWithMember(
      slug: string,
      status: 'draft' | 'open' | 'in_progress' | 'completed',
    ): Promise<string> {
      const { data, error } = await p.clients.admin.rpc('create_project', {
        p_title: `Review ${slug}`,
        p_slug: slug,
        p_member_slots: 3,
        p_epm_id: p.ids.epm,
        p_lead_id: p.ids.lead,
      })
      if (error) throw error
      const id = data as string

      const { error: mErr } = await p.service.from('project_members').insert({
        project_id: id,
        user_id: p.ids.member,
        role: 'member',
      })
      if (mErr) throw mErr

      if (status !== 'draft') {
        const { error: uErr } = await p.service
          .from('projects')
          .update({ status })
          .eq('id', id)
        if (uErr) throw uErr
      }
      return id
    }

    draftProjectId = await createProjectWithMember('rev-draft', 'draft')
    openProjectId = await createProjectWithMember('rev-open', 'open')
    inProgressProjectId = await createProjectWithMember('rev-in-progress', 'in_progress')
    completedProjectId = await createProjectWithMember('rev-completed', 'completed')
  }, 120_000)

  it('rejects inserts when project status is not completed', async () => {
    for (const projId of [draftProjectId, openProjectId, inProgressProjectId]) {
      const { error } = await p.clients.lead.from('reviews').insert({
        project_id: projId,
        reviewer_id: p.ids.lead,
        reviewee_id: p.ids.member,
        rating: 5,
        comment: 'Too early',
      })
      expect(error, `expected insert for non-completed project ${projId} to fail`).not.toBeNull()
    }
  })

  it('rejects inserts from member, active non-member, other_epm, suspended, and anon', async () => {
    for (const persona of ['member', 'active', 'other_epm', 'suspended'] as const) {
      const { error } = await p.clients[persona].from('reviews').insert({
        project_id: completedProjectId,
        reviewer_id: p.ids[persona],
        reviewee_id: persona === 'member' ? p.ids.lead : p.ids.member,
        rating: 4,
        comment: 'Not allowed',
      })
      expect(error, `expected insert by ${persona} to fail`).not.toBeNull()
    }

    const { error: anonErr } = await p.anon.from('reviews').insert({
      project_id: completedProjectId,
      reviewer_id: p.ids.lead,
      reviewee_id: p.ids.member,
      rating: 4,
      comment: 'Anon attempt',
    })
    expect(anonErr).not.toBeNull()
  })

  it('rejects self-reviews and reviews of non-members', async () => {
    const { error: selfErr } = await p.clients.lead.from('reviews').insert({
      project_id: completedProjectId,
      reviewer_id: p.ids.lead,
      reviewee_id: p.ids.lead,
      rating: 5,
      comment: 'Self review',
    })
    expect(selfErr).not.toBeNull()

    const { error: nonMemberErr } = await p.clients.lead.from('reviews').insert({
      project_id: completedProjectId,
      reviewer_id: p.ids.lead,
      reviewee_id: p.ids.active,
      rating: 5,
      comment: 'Not on project',
    })
    expect(nonMemberErr).not.toBeNull()
  })

  it('allows lead and epm to review a member on a completed project, blocks duplicates, and restricts select', async () => {
    // Lead inserts review for member.
    const { data: leadReview, error: leadErr } = await p.clients.lead
      .from('reviews')
      .insert({
        project_id: completedProjectId,
        reviewer_id: p.ids.lead,
        reviewee_id: p.ids.member,
        rating: 5,
        comment: 'Great delivery on the milestone.',
      })
      .select('id, rating, comment')
      .single()
    expect(leadErr).toBeNull()
    expect(leadReview?.rating).toBe(5)

    // Duplicate (project_id, reviewer_id, reviewee_id) fails.
    const { error: dupErr } = await p.clients.lead.from('reviews').insert({
      project_id: completedProjectId,
      reviewer_id: p.ids.lead,
      reviewee_id: p.ids.member,
      rating: 4,
      comment: 'Duplicate review',
    })
    expect(dupErr).not.toBeNull()

    // Select visibility for lead's review: ONLY reviewer (lead), reviewee (member), and admin can see it.
    for (const allowed of ['lead', 'member', 'admin'] as const) {
      const { data, error } = await p.clients[allowed]
        .from('reviews')
        .select('id')
        .eq('id', leadReview!.id)
      expect(error).toBeNull()
      expect(data?.map((r) => r.id)).toEqual([leadReview!.id])
    }

    // epm (did not write this review), other_epm, and active get empty array.
    for (const denied of ['epm', 'other_epm', 'active'] as const) {
      const { data, error } = await p.clients[denied]
        .from('reviews')
        .select('id')
        .eq('id', leadReview!.id)
      expect(error).toBeNull()
      expect(data).toEqual([])
    }

    // EPM can also insert their own review for the member on the completed project.
    const { data: epmReview, error: epmErr } = await p.clients.epm
      .from('reviews')
      .insert({
        project_id: completedProjectId,
        reviewer_id: p.ids.epm,
        reviewee_id: p.ids.member,
        rating: 4,
        comment: 'Solid work.',
      })
      .select('id')
      .single()
    expect(epmErr).toBeNull()
    expect(epmReview?.id).toBeTruthy()
  })
})

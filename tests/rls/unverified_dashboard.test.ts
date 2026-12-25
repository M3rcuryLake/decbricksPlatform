import { beforeAll, describe, expect, it } from 'vitest'
import { createPersonas, type Personas } from './setup.ts'

describe('Unverified contributor dashboard access & apply gate', () => {
  let p: Personas
  let openProjectId: string
  let draftProjectId: string

  beforeAll(async () => {
    p = await createPersonas()

    const { data: openProj, error: openErr } = await p.service
      .from('projects')
      .insert({
        title: 'Unverified Browse Test Open',
        slug: `unverified-open-${Date.now()}`,
        status: 'open',
        summary: 'Visible to submitted contributors',
        member_slots: 3,
      })
      .select('id')
      .single()
    if (openErr || !openProj) throw openErr ?? new Error('open project insert failed')
    openProjectId = openProj.id

    await p.service
      .from('project_briefs')
      .insert({ project_id: openProjectId, brief: 'TOP_SECRET_UNVERIFIED_CHECK' })

    const { data: draftProj, error: draftErr } = await p.service
      .from('projects')
      .insert({
        title: 'Unverified Browse Test Draft',
        slug: `unverified-draft-${Date.now()}`,
        status: 'draft',
        summary: 'Draft hidden from unverified',
        member_slots: 3,
      })
      .select('id')
      .single()
    if (draftErr || !draftProj) throw draftErr ?? new Error('draft project insert failed')
    draftProjectId = draftProj.id
  })

  it('lets applied (unverified) contributor browse open projects but hides draft and blocks briefs + apply', async () => {
    const { data: openRows, error: openErr } = await p.clients.applied
      .from('projects')
      .select('id, title')
      .eq('id', openProjectId)
    expect(openErr).toBeNull()
    expect(openRows).toHaveLength(1)

    const { data: draftRows } = await p.clients.applied
      .from('projects')
      .select('id')
      .eq('id', draftProjectId)
    expect(draftRows).toEqual([])

    const { error: briefErr } = await p.clients.applied.rpc('get_project_brief', {
      p_project: openProjectId,
    })
    expect(briefErr).not.toBeNull()

    const { error: applyErr } = await p.clients.applied.from('applications').insert({
      project_id: openProjectId,
      user_id: p.ids.applied,
      note: 'Should be blocked until verified',
    })
    expect(applyErr).not.toBeNull()
  })

  it('still blocks onboarding and suspended users from browsing projects', async () => {
    for (const persona of ['onboarding', 'suspended'] as const) {
      const { data } = await p.clients[persona]
        .from('projects')
        .select('id')
        .eq('id', openProjectId)
      expect(data).toEqual([])
    }
  })
})

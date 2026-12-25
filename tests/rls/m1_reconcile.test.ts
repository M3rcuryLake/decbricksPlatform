import { beforeAll, describe, expect, it } from 'vitest'
import { createPersonas, type Personas } from './setup.ts'

describe('Task 1.11: M1 schema reconciliation', () => {
  let p: Personas

  beforeAll(async () => {
    p = await createPersonas()
  })

  it('renames global_role student to contributor and sets is_finance_admin default false', async () => {
    const { data: activeRow, error } = await p.service
      .from('profiles')
      .select('global_role, is_finance_admin')
      .eq('id', p.ids.active)
      .single()
    expect(error).toBeNull()
    expect(activeRow?.global_role).toBe('contributor')
    expect(activeRow?.is_finance_admin).toBe(false)

    const { data: finRow } = await p.service
      .from('profiles')
      .select('is_finance_admin')
      .eq('id', p.ids.finance)
      .single()
    expect(finRow?.is_finance_admin).toBe(true)
  })

  it('blocks clients from escalating is_finance_admin', async () => {
    const { error } = await p.clients.active
      .from('profiles')
      .update({ is_finance_admin: true })
      .eq('id', p.ids.active)
    expect(error).not.toBeNull()
  })

  it('allows PDF uploads up to 5 MB and rejects > 5 MB', async () => {
    const twoMb = new Uint8Array(2 * 1024 * 1024)
    twoMb.set([0x25, 0x50, 0x44, 0x46, 0x2d]) // %PDF-
    const { error: okErr } = await p.clients.active.storage
      .from('resumes')
      .upload(`${p.ids.active}/resume.pdf`, twoMb, {
        contentType: 'application/pdf',
        upsert: true,
      })
    expect(okErr).toBeNull()

    const overFiveMb = new Uint8Array(5 * 1024 * 1024 + 1024)
    overFiveMb.set([0x25, 0x50, 0x44, 0x46, 0x2d])
    const { error: bigErr } = await p.clients.active.storage
      .from('resumes')
      .upload(`${p.ids.active}/resume.pdf`, overFiveMb, {
        contentType: 'application/pdf',
        upsert: true,
      })
    expect(bigErr).not.toBeNull()
  })

  it('isolates rate_limits from anon, active, and admin clients', async () => {
    for (const client of [p.anon, p.clients.active, p.clients.admin]) {
      const { error: selErr } = await client.from('rate_limits').select('*')
      expect(selErr).not.toBeNull()
      const { error: insErr } = await client
        .from('rate_limits')
        .insert({ key: 'probe', count: 1, reset_at: new Date().toISOString() })
      expect(insErr).not.toBeNull()
    }
  })

  it('stores optional reason in audit_log.meta via admin_set_status', async () => {
    const { error } = await p.clients.admin.rpc('admin_set_status', {
      target_user: p.ids.applied,
      new_status: 'rejected',
      reason: 'Missing GitHub link',
    })
    expect(error).toBeNull()

    const { data: logs } = await p.service
      .from('audit_log')
      .select('action, meta')
      .eq('target_id', p.ids.applied)
      .order('created_at', { ascending: false })
      .limit(1)
    expect(logs?.[0]?.action).toBe('account_rejected')
    expect(logs?.[0]?.meta).toMatchObject({
      from: 'applied',
      to: 'rejected',
      reason: 'Missing GitHub link',
    })
  })
})

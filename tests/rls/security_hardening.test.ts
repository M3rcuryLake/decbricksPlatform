import { beforeAll, describe, expect, it } from 'vitest'
import { createPersonas, type Personas } from './setup.ts'

describe('Security hardening: rate_limit_hit_detail & canonical resume path', () => {
  let p: Personas

  beforeAll(async () => {
    p = await createPersonas()
  })

  it('isolates rate_limit_hit_detail to service_role and returns retry_after when exceeded', async () => {
    for (const client of [p.anon, p.clients.active, p.clients.admin]) {
      const { error } = await client.rpc('rate_limit_hit_detail', {
        p_key: 'probe:unauth',
        p_max: 5,
        p_window_seconds: 60,
      })
      expect(error).not.toBeNull()
    }

    const key = `test:rl:${Date.now()}`
    const first = await p.service.rpc('rate_limit_hit_detail', {
      p_key: key,
      p_max: 1,
      p_window_seconds: 120,
    })
    expect(first.error).toBeNull()
    expect(first.data?.[0]?.allowed).toBe(true)
    expect(first.data?.[0]?.retry_after).toBeGreaterThanOrEqual(1)

    const second = await p.service.rpc('rate_limit_hit_detail', {
      p_key: key,
      p_max: 1,
      p_window_seconds: 120,
    })
    expect(second.error).toBeNull()
    expect(second.data?.[0]?.allowed).toBe(false)
    expect(second.data?.[0]?.retry_after).toBeGreaterThanOrEqual(1)
  })

  it('rejects arbitrary filenames in resumes bucket outside <uid>/resume.pdf', async () => {
    const pdf = new Blob(['%PDF-1.4\n'], { type: 'application/pdf' })
    const { error: badNameErr } = await p.clients.active.storage
      .from('resumes')
      .upload(`${p.ids.active}/other.pdf`, pdf, { contentType: 'application/pdf', upsert: true })
    expect(badNameErr).not.toBeNull()

    const { error: nestedErr } = await p.clients.active.storage
      .from('resumes')
      .upload(`${p.ids.active}/sub/resume.pdf`, pdf, { contentType: 'application/pdf', upsert: true })
    expect(nestedErr).not.toBeNull()

    const { error: canonicalErr } = await p.clients.active.storage
      .from('resumes')
      .upload(`${p.ids.active}/resume.pdf`, pdf, { contentType: 'application/pdf', upsert: true })
    expect(canonicalErr).toBeNull()
  })
})

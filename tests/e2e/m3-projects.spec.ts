import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { expect, test } from '@playwright/test'

function loadEnvTest(): Record<string, string> {
  const raw = readFileSync('.env.test', 'utf8')
  const out: Record<string, string> = {}
  for (const line of raw.split('\n')) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/)
    if (!match) continue
    out[match[1]] = match[2].replace(/^["']|["']$/g, '')
  }
  return out
}

const SECRET_MARKER = 'BRIEF_SECRET_MARKER_991'

test.describe('Milestone 3: Projects & Confidential Brief Isolation', () => {
  test('brief secret marker never appears in network responses or DOM for an active non-member', async ({
    page,
  }) => {
    const env = loadEnvTest()
    const service = createClient(env.VITE_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    const email = `e2e_nonmember_${Date.now()}@example.test`
    const password = 'test-password-123'
    const slug = `e2e-brief-test-${Date.now()}`

    const { data: created, error: createErr } = await service.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: 'E2E Non Member' },
    })
    if (createErr || !created.user) throw createErr ?? new Error('createUser failed')
    const userId = created.user.id

    const { data: proj, error: projErr } = await service
      .from('projects')
      .insert({
        title: 'E2E Confidential Project',
        slug,
        status: 'open',
        summary: 'Public summary visible to active contributors.',
        tech_stack: ['TypeScript'],
        member_slots: 3,
      })
      .select('id')
      .single()
    if (projErr || !proj) throw projErr ?? new Error('project insert failed')

    try {
      await service
        .from('profiles')
        .update({ handle: `e2e_nm_${Date.now().toString().slice(-6)}`, status: 'active' })
        .eq('id', userId)

      const { error: briefErr } = await service
        .from('project_briefs')
        .insert({ project_id: proj.id, brief: `Top secret client spec: ${SECRET_MARKER}` })
      if (briefErr) throw briefErr

      const leakedResponses: string[] = []
      page.on('response', async (res) => {
        try {
          const ct = res.headers()['content-type'] ?? ''
          if (ct.includes('json') || ct.includes('text')) {
            const body = await res.text()
            if (body.includes(SECRET_MARKER)) {
              leakedResponses.push(res.url())
            }
          }
        } catch {
          // ignore unreadable/aborted responses
        }
      })

      await page.goto('/login')
      await page.getByLabel(/email or handle/i).fill(email)
      await page.getByLabel(/password/i).fill(password)
      await page.getByRole('button', { name: /sign in/i }).click()

      await expect(page).toHaveURL(/\/$/, { timeout: 15_000 })

      await page.goto('/projects')
      await expect(page.getByText('E2E Confidential Project')).toBeVisible({ timeout: 10_000 })
      expect(await page.content()).not.toContain(SECRET_MARKER)

      await page.goto(`/projects/${slug}`)
      await expect(page.getByRole('heading', { name: 'E2E Confidential Project' })).toBeVisible({
        timeout: 10_000,
      })
      await expect(page.getByText(/Public summary visible to active contributors/i)).toBeVisible()
      expect(await page.content()).not.toContain(SECRET_MARKER)
      expect(leakedResponses).toEqual([])
    } finally {
      await service.from('projects').delete().eq('id', proj.id)
      await service.auth.admin.deleteUser(userId)
    }
  })
})

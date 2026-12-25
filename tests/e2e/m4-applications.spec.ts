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

test.describe('Milestone 4: Applications & Notifications flow', () => {
  test('contributor applies to open project, withdraws, and reads notification inbox', async ({ page }) => {
    const env = loadEnvTest()
    const service = createClient(env.VITE_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    const stamp = Date.now()
    const email = `e2e_app_${stamp}@example.test`
    const password = 'test-password-123'
    const slug = `e2e-apply-${stamp}`

    const { data: created, error: createErr } = await service.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: 'E2E Applicant' },
    })
    if (createErr || !created.user) throw createErr ?? new Error('createUser failed')
    const userId = created.user.id

    const { data: proj, error: projErr } = await service
      .from('projects')
      .insert({
        title: 'E2E Apply Project',
        slug,
        status: 'open',
        summary: 'Open project for E2E application test.',
        tech_stack: ['React'],
        member_slots: 2,
      })
      .select('id')
      .single()
    if (projErr || !proj) throw projErr ?? new Error('project insert failed')

    try {
      await service
        .from('profiles')
        .update({ handle: `e2e_ap_${stamp.toString().slice(-6)}`, status: 'active' })
        .eq('id', userId)

      await service.from('notifications').insert({
        user_id: userId,
        type: 'account_approved',
        payload: { status: 'active' },
      })

      await page.goto('/login')
      await page.getByLabel(/email or handle/i).fill(email)
      await page.getByLabel(/password/i).fill(password)
      await page.getByRole('button', { name: /sign in/i }).click()
      await expect(page).toHaveURL(/\/$/, { timeout: 15_000 })

      await page.goto(`/projects/${slug}`)
      await expect(page.getByRole('heading', { name: 'E2E Apply Project' })).toBeVisible({
        timeout: 10_000,
      })
      await page.getByRole('button', { name: /apply to project/i }).click()
      await expect(page.getByText(/application pending/i)).toBeVisible({ timeout: 10_000 })

      await page.getByRole('button', { name: /withdraw application/i }).click()
      await expect(page.getByRole('button', { name: /apply to project/i })).toBeVisible({
        timeout: 10_000,
      })

      await page.goto('/notifications')
      await expect(page.getByText(/your profile was approved/i)).toBeVisible({ timeout: 10_000 })
      await page.getByRole('button', { name: /mark read/i }).first().click()
      await expect(page.getByRole('button', { name: /mark read/i })).toHaveCount(0, {
        timeout: 10_000,
      })
    } finally {
      await service.from('projects').delete().eq('id', proj.id)
      await service.auth.admin.deleteUser(userId)
    }
  })
})

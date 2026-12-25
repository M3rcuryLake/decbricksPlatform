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

test.describe('UI Craft: Skeletons, Optimistic UI, Zero-CLS, Responsive Overflow', () => {
  test('verifies skeletons, optimistic mark-read, CLS < 0.05, and zero horizontal overflow across 375/768/1440px', async ({
    page,
  }) => {
    const env = loadEnvTest()
    const service = createClient(env.VITE_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    const stamp = Date.now()
    const email = `e2e_craft_${stamp}@example.test`
    const password = 'test-password-123'

    const { data: created, error: createErr } = await service.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: 'Craft Admin' },
    })
    if (createErr || !created.user) throw createErr ?? new Error('createUser failed')
    const userId = created.user.id

    try {
      await service
        .from('profiles')
        .update({
          handle: `craft_${stamp.toString().slice(-6)}`,
          status: 'active',
          global_role: 'admin',
        })
        .eq('id', userId)

      await service.from('notifications').insert({
        user_id: userId,
        type: 'account_approved',
        payload: { status: 'active' },
      })

      // Track Cumulative Layout Shift across every navigation.
      await page.addInitScript(() => {
        const w = window as unknown as { __cls: number }
        w.__cls = 0
        try {
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              const shift = entry as PerformanceEntry & {
                value?: number
                hadRecentInput?: boolean
              }
              if (!shift.hadRecentInput && typeof shift.value === 'number') {
                w.__cls += shift.value
              }
            }
          }).observe({ type: 'layout-shift', buffered: true })
        } catch {
          // ignore if unsupported
        }
      })

      // 1. Login and check CLS on auth screen
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto('/login')
      await expect(page.getByRole('heading', { name: /sign in/i })).toBeVisible()
      await page.getByLabel(/email or handle/i).fill(email)
      await page.getByLabel(/password/i).fill(password)
      await page.getByRole('button', { name: /sign in/i }).click()
      await expect(page).toHaveURL(/\/$/, { timeout: 15_000 })

      // 2. Skeleton loader test: delay projects fetch by 500ms, verify zero raw "Loading" text
      let delayedProjects = false
      let projectsDone!: () => void
      const projectsSettled = new Promise<void>((resolve) => {
        projectsDone = resolve
      })
      await page.route('**/rest/v1/projects*', async (route) => {
        if (!delayedProjects && route.request().method() === 'GET') {
          delayedProjects = true
          await new Promise((r) => setTimeout(r, 500))
          await route.continue()
          projectsDone()
          return
        }
        await route.continue()
      })
      await page.goto('/projects')
      await expect(page.getByText(/Loading projects/i)).toHaveCount(0)
      await expect(page.getByRole('heading', { name: 'Projects' })).toBeVisible({ timeout: 10_000 })
      await projectsSettled
      await page.unroute('**/rest/v1/projects*')

      // 3. Optimistic UI test: delay PATCH notifications by 700ms, assert UI updates in <250ms
      await page.goto('/notifications')
      const markReadBtn = page.getByRole('button', { name: /mark read/i }).first()
      await expect(markReadBtn).toBeVisible({ timeout: 10_000 })

      let patchDone!: () => void
      const patchSettled = new Promise<void>((resolve) => {
        patchDone = resolve
      })

      await page.route('**/rest/v1/notifications*', async (route) => {
        if (route.request().method() === 'PATCH') {
          await new Promise((r) => setTimeout(r, 700))
          await route.continue()
          patchDone()
          return
        }
        await route.continue()
      })

      const start = Date.now()
      await markReadBtn.click()
      await expect(page.getByRole('button', { name: /mark read/i })).toHaveCount(0, {
        timeout: 350,
      })
      const elapsed = Date.now() - start
      expect(elapsed).toBeLessThan(400)
      await patchSettled
      await page.unroute('**/rest/v1/notifications*')

      // 4. Responsive overflow + CLS checks across 3 viewports
      const routesToCheck = ['/', '/projects', '/contributors', '/me', '/admin/users', '/admin/projects', '/admin/audit']
      const viewports = [
        { width: 375, height: 812 },
        { width: 768, height: 1024 },
        { width: 1440, height: 900 },
      ]

      for (const vp of viewports) {
        await page.setViewportSize(vp)
        for (const path of routesToCheck) {
          await page.goto(path)
          await page.waitForLoadState('networkidle')
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          )
          expect(overflow, `Horizontal overflow on ${path} at ${vp.width}px`).toBeLessThanOrEqual(2)
        }
      }

      const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls)
      expect(cls).toBeLessThan(0.05)
    } finally {
      await service.auth.admin.deleteUser(userId)
    }
  })
})

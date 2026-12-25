import { expect, test } from '@playwright/test'

test.describe('Milestone 2: Contributor directory access control', () => {
  test('unauthenticated visitor is redirected from /contributors and /u/:handle to /login', async ({ page }) => {
    await page.goto('/contributors')
    await expect(page).toHaveURL(/\/login/)

    await page.goto('/u/nonexistent_handle_999')
    await expect(page).toHaveURL(/\/login/)
  })
})

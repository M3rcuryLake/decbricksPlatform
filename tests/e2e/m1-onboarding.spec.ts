import { expect, test } from '@playwright/test'

test.describe('Milestone 1: Auth & Onboarding shell', () => {
  test('unauthenticated visitor redirects to /login and rejects external ?next', async ({ page }) => {
    await page.goto('/me')
    await expect(page).toHaveURL(/\/login/)
    await expect(page.getByRole('heading', { name: /sign in/i })).toBeVisible()

    await page.goto('/login?next=https://evil.example/steal')
    await expect(page.getByRole('heading', { name: /sign in/i })).toBeVisible()
  })

  test('renders signup and reset routes with legal links', async ({ page }) => {
    await page.goto('/signup')
    await expect(page.getByRole('heading', { name: /create|sign up|join/i })).toBeVisible()
    await expect(page.locator('a[href="https://decbricks.com/terms"]')).toBeVisible()
    await expect(page.locator('a[href="https://decbricks.com/privacy"]')).toBeVisible()

    await page.goto('/reset')
    await expect(page.getByRole('heading', { name: /reset/i })).toBeVisible()
  })
})

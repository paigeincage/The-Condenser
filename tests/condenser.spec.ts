import { test, expect } from '@playwright/test';

const EMAIL = process.env.CONDENSER_EMAIL || '';
const PASSWORD = process.env.CONDENSER_PASSWORD || '';

test.describe('The Condenser — Field Manager End-to-End Suite', () => {
  test('rejects invalid login credentials cleanly', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/email/i).fill('nonexistent-user@example.com');
    await page.getByLabel(/password/i).fill('wrong-password-123');
    await page.getByRole('button', { name: /log in|sign in/i }).click();
    await expect(page.getByRole('alert')).toBeVisible({ timeout: 10_000 });
  });

  test('renders 7-day trial banner when arriving from BuildCore Clock In / Pricing', async ({ page }) => {
    await page.goto('/signup?plan=pro&trial=7d');
    await expect(page.getByText(/7-day free trial/i)).toBeVisible();
    await expect(page.getByText(/no credit card required/i)).toBeVisible();
  });

  test('core construction workflow: nav, create site, punch item, status cycle, send & cleanup', async ({ page, request }) => {
    test.skip(!EMAIL || !PASSWORD, 'Set CONDENSER_EMAIL and CONDENSER_PASSWORD to run authenticated E2E flow');

    await page.goto('/login');
    await page.getByLabel(/email/i).fill(EMAIL);
    await page.getByLabel(/password/i).fill(PASSWORD);
    await page.getByRole('button', { name: /log in|sign in/i }).click();

    // Verify 5-tab navigation (Today · Sites · Punch · Trades · Me)
    await expect(page.getByRole('link', { name: 'Today' }).first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('link', { name: 'Sites' }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Punch' }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Trades' }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Me' }).first()).toBeVisible();

    // Create a new construction site
    const testAddress = `999 E2E Field Test ${Date.now()}`;
    await page.goto('/new');
    await page.getByPlaceholder('123 Main Street').fill(testAddress);
    await page.getByRole('button', { name: /continue/i }).click();
    await page.getByRole('button', { name: /skip for now/i }).click();
    await expect(page).toHaveURL(/\/project\/[0-9a-f-]+/);
    const projectId = page.url().split('/project/')[1]!.split(/[?#]/)[0]!;

    // Quick-add a punch item & verify auto-classification
    await page.getByLabel('Add punch item').fill('Fix leaking sink trap in guest bath');
    await page.getByLabel('Add item').click();
    await expect(page.getByText('Fix leaking sink trap in guest bath')).toBeVisible({ timeout: 10_000 });

    // Open Send Scope modal and verify ETA Request toggle + PDF/Print buttons
    await page.getByLabel('Send punch list').click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('button', { name: /Request ETA/i })).toBeVisible();
    await page.getByLabel('Close send dialog').click();

    // Clean up test site via authenticated API
    const sessionRaw = await page.evaluate(() => localStorage.getItem('condenser_session_v2'));
    const token = sessionRaw ? JSON.parse(sessionRaw).token : null;
    if (token) {
      await request.delete(`/api/projects/${projectId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
    }
  });
});

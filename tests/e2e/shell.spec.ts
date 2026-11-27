import { expect, test } from '@playwright/test';

test.describe('M1 Web PWA Shell', () => {
  test('renders responsive navigation, mode toggle, and non-sensitive sample items without console/CSP errors', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');

    await expect(page.getByText('Personal Vault')).toBeVisible();
    await expect(page.getByText('Example Web Portal')).toBeVisible();
    await expect(page.getByTestId('sync-badge')).toContainText('Synced');

    // Switch to Developer mode via Workspace mode toggle
    await page
      .getByRole('group', { name: 'Workspace mode' })
      .getByRole('button', { name: 'Developer' })
      .click();
    await expect(page.getByText('Developer Workspace Preview')).toBeVisible();
    await expect(page.getByText('Sample API Token Placeholder')).toBeVisible();

    // Navigate remaining shell tabs
    await page.getByRole('button', { name: 'Generator' }).click();
    await expect(page.getByRole('heading', { name: /Generator/i })).toBeVisible();

    await page.getByRole('button', { name: 'Security' }).click();
    await expect(page.getByRole('heading', { name: /Security/i })).toBeVisible();

    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(page.getByRole('heading', { name: /Settings/i })).toBeVisible();

    expect(pageErrors).toEqual([]);
  });
});

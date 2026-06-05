import { Page, expect } from '@playwright/test';

export async function signInAsPassenger(page: Page, email = 'demo@aerolink.com') {
  await page.goto('/');
  await expect(page.locator('#view-sign-in')).toBeVisible();
  await page.locator('#form-sign-in input[name="email"]').fill(email);
  await page.locator('#form-sign-in select[name="role"]').selectOption('passenger');
  await page.locator('#form-sign-in button[type="submit"]').click();
  await expect(page.locator('#view-dashboard')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Travel hub' })).toBeVisible();
}

export async function openHubCard(page: Page, viewId: string) {
  await page.locator(`.dash-card[data-go="${viewId}"]`).click();
}

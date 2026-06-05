import { test, expect } from '@playwright/test';
import { openHubCard, signInAsPassenger } from './helpers';

test.describe('Booking flow (UI)', () => {
  test('select flight and open seat map', async ({ page }) => {
    await signInAsPassenger(page);
    await openHubCard(page, 'view-flights');

    const firstFlight = page.locator('#flights-list .flight-card').first();
    await expect(firstFlight).toBeVisible({ timeout: 15_000 });
    await firstFlight.click();

    await expect(page.locator('#view-seats')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Choose your seat' })).toBeVisible();
    await expect(page.locator('#seat-map .seat:not(.occupied)').first()).toBeVisible({
      timeout: 15_000,
    });
  });

  test('pick seat and reach passenger details form', async ({ page }) => {
    await signInAsPassenger(page);
    await openHubCard(page, 'view-flights');

    await page.locator('#flights-list .flight-card').first().click();
    await page.locator('#seat-map .seat:not(.occupied)').first().click();
    await page.locator('#btn-to-passenger').click();

    await expect(page.locator('#view-passenger')).toBeVisible();
    await expect(page.locator('#form-book')).toBeVisible();
    await expect(page.locator('#form-book input[name="firstName"]')).toBeVisible();
  });
});

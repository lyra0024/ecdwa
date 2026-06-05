import { test, expect } from '@playwright/test';
import { openHubCard, signInAsPassenger } from './helpers';

test.describe('Passenger hub & navigation', () => {
  test.beforeEach(async ({ page }) => {
    await signInAsPassenger(page);
  });

  test('shows main nav links after sign-in', async ({ page }) => {
    await expect(page.locator('#main-nav')).toBeVisible();
    await expect(page.locator('.nav-link', { hasText: 'Book' })).toBeVisible();
    await expect(page.locator('.nav-link', { hasText: 'Check-in' })).toBeVisible();
    await expect(page.locator('.nav-link', { hasText: 'Baggage' })).toBeVisible();
  });

  test('flights page loads flight cards', async ({ page }) => {
    await openHubCard(page, 'view-flights');
    await expect(page.locator('#view-flights')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Find a flight' })).toBeVisible();
    await expect(page.locator('#flights-list .flight-card').first()).toBeVisible({
      timeout: 15_000,
    });
  });

  test('check-in page shows lookup form', async ({ page }) => {
    await openHubCard(page, 'view-check-in');
    await expect(page.locator('#view-check-in')).toBeVisible();
    await expect(page.locator('#form-check-in-lookup')).toBeVisible();
    await expect(page.locator('#form-check-in-lookup input[name="bookingId"]')).toBeVisible();
  });

  test('baggage page shows register and track forms', async ({ page }) => {
    await openHubCard(page, 'view-baggage');
    await expect(page.locator('#view-baggage')).toBeVisible();
    await expect(page.locator('#form-baggage-register')).toBeVisible();
    await expect(page.locator('#form-baggage-track-tag')).toBeVisible();
  });

  test('my trips page loads', async ({ page }) => {
    await openHubCard(page, 'view-bookings');
    await expect(page.locator('#view-bookings')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'My bookings' })).toBeVisible();
    await expect(page.locator('#bookings-list')).toBeVisible({ timeout: 15_000 });
  });
});

import { getPool, initEventLogTable } from '@aerolink/shared';
import {
  logBookingSyncEvent,
  upsertSchedulePricing,
  upsertSeatAvailability,
} from './db';

const SYNC_TYPES = [
  'SchedulePricingUpdated',
  'SeatAvailabilityChanged',
  'BookingConfirmed',
  'PaymentSucceeded',
  'BaggageStatusChanged',
  'CheckInCompleted',
] as const;

/** Local dev: consume event_log rows (mirrors SQS Lambdas in AWS). */
export function startLocalSyncWorker(): void {
  if (process.env.EVENT_MODE === 'aws') return;

  const intervalMs = Number(process.env.SYNC_POLL_MS || 2000);
  console.log(`[booking-sync] local worker polling every ${intervalMs}ms`);

  setInterval(async () => {
    try {
      await initEventLogTable();
      const { rows } = await getPool().query(
        `SELECT id, event_type, payload
         FROM event_log
         WHERE processed_at IS NULL AND event_type = ANY($1::text[])
         ORDER BY id ASC LIMIT 20`,
        [SYNC_TYPES],
      );

      for (const row of rows) {
        const payload = row.payload as { data?: Record<string, unknown> };
        const data = (payload.data ?? payload) as Record<string, unknown>;
        await applySync(row.event_type as string, data);
        await getPool().query(
          `UPDATE event_log SET processed_at = NOW() WHERE id = $1`,
          [row.id],
        );
      }
    } catch (err) {
      console.error('[booking-sync] local worker error', err);
    }
  }, intervalMs);
}

export async function applySync(
  eventType: string,
  data: Record<string, unknown>,
): Promise<void> {
  if (eventType === 'SchedulePricingUpdated') {
    const flightId = data.flightId as string;
    const price = data.price as number;
    const departureAt = data.departureAt as string;
    if (!flightId || price == null || !departureAt) return;
    await upsertSchedulePricing({ flightId, price, departureAt });
    console.log('[booking-sync] SchedulePricingUpdated', flightId);
    return;
  }

  if (eventType === 'SeatAvailabilityChanged') {
    const flightId = data.flightId as string;
    const availableSeats = data.availableSeats as number;
    if (!flightId || availableSeats == null) return;
    await upsertSeatAvailability({ flightId, availableSeats });
    console.log('[booking-sync] SeatAvailabilityChanged', flightId);
    return;
  }

  if (eventType === 'BookingConfirmed') {
    await logBookingSyncEvent(eventType, data);
    console.log('[booking-sync] BookingConfirmed', data.bookingId);
  }
}

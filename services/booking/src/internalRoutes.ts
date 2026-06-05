import { Express, Request, Response } from 'express';
import { internalSyncMiddleware, param } from '@aerolink/shared';
import {
  getFlightPricingView,
  listFlightPricingView,
  logBookingSyncEvent,
} from './db';
import { applySync } from './syncWorker';

export function registerInternalRoutes(app: Express): void {
  const guard = internalSyncMiddleware;

  app.post(
    '/bookings/internal/schedule-pricing',
    guard,
    async (req: Request, res: Response) => {
      const { flightId, price, departureAt } = req.body as {
        flightId?: string;
        price?: number;
        departureAt?: string;
      };
      if (!flightId || price == null || !departureAt) {
        res.status(400).json({ error: 'flightId, price, departureAt required' });
        return;
      }
      await applySync('SchedulePricingUpdated', { flightId, price, departureAt });
      const view = await getFlightPricingView(flightId);
      res.json({ ok: true, view });
    },
  );

  app.post(
    '/bookings/internal/seat-availability',
    guard,
    async (req: Request, res: Response) => {
      const { flightId, availableSeats } = req.body as {
        flightId?: string;
        availableSeats?: number;
      };
      if (!flightId || availableSeats == null) {
        res.status(400).json({ error: 'flightId, availableSeats required' });
        return;
      }
      await applySync('SeatAvailabilityChanged', { flightId, availableSeats });
      const view = await getFlightPricingView(flightId);
      res.json({ ok: true, view });
    },
  );

  app.post(
    '/bookings/internal/booking-confirmed',
    guard,
    async (req: Request, res: Response) => {
      await applySync('BookingConfirmed', req.body as Record<string, unknown>);
      res.json({ ok: true });
    },
  );

  app.get('/flights/pricing-view', async (_req: Request, res: Response) => {
    res.json(await listFlightPricingView());
  });

  app.get('/bookings/pricing-view', async (_req: Request, res: Response) => {
    res.json(await listFlightPricingView());
  });

  app.get('/flights/:id/pricing-view', async (req: Request, res: Response) => {
    const view = await getFlightPricingView(param(req.params.id));
    if (!view) {
      res.status(404).json({ error: 'No pricing view for flight yet' });
      return;
    }
    res.json(view);
  });
}

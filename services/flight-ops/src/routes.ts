import { Express, Request, Response } from 'express';
import { EventPublisher, authMiddleware, requireRole, param } from '@aerolink/shared';
import {
  getFlight,
  getOccupiedSeatNumbers,
  initSchema,
  listFlights,
  releaseSeat,
  reserveSeat,
  updatePrice,
  updateSchedule,
} from './db';
import { buildSeatLayout } from './seats';

const events = new EventPublisher('aerolink.flight-ops');

export function registerRoutes(app: Express): void {
  app.get('/flights', async (_req: Request, res: Response) => {
    res.json(await listFlights());
  });

  app.get('/flights/:id', async (req: Request, res: Response) => {
    const flight = await getFlight(param(req.params.id));
    if (!flight) {
      res.status(404).json({ error: 'Flight not found' });
      return;
    }
    res.json(flight);
  });

  app.get('/flights/:id/seats', async (req: Request, res: Response) => {
    const flight = await getFlight(param(req.params.id));
    if (!flight) {
      res.status(404).json({ error: 'Flight not found' });
      return;
    }
    const occupied = await getOccupiedSeatNumbers(flight.id);
    const occupiedSet = new Set(occupied);
    const layout = buildSeatLayout(flight.totalSeats, occupiedSet);
    res.json({
      flightId: flight.id,
      availableSeats: flight.availableSeats,
      totalSeats: flight.totalSeats,
      rows: layout.rows,
      seats: layout.seats,
      occupied,
    });
  });

  app.patch(
    '/flights/:id/seats/reserve',
    authMiddleware,
    async (req: Request, res: Response) => {
      const flight = await reserveSeat(param(req.params.id));
      if (!flight) {
        res.status(409).json({ error: 'No seats available' });
        return;
      }
      await events.publish('SeatAvailabilityChanged', {
        flightId: flight.id,
        availableSeats: flight.availableSeats,
      });
      res.json(flight);
    },
  );

  app.patch(
    '/flights/:id/seats/release',
    authMiddleware,
    async (req: Request, res: Response) => {
      await releaseSeat(param(req.params.id));
      const flight = await getFlight(param(req.params.id));
      if (flight) {
        await events.publish('SeatAvailabilityChanged', {
          flightId: flight.id,
          availableSeats: flight.availableSeats,
        });
      }
      res.json(flight);
    },
  );

  app.patch(
    '/flights/:id/pricing',
    authMiddleware,
    requireRole('agent', 'admin'),
    async (req: Request, res: Response) => {
      const { price } = req.body as { price?: number };
      if (typeof price !== 'number') {
        res.status(400).json({ error: 'price is required' });
        return;
      }
      const flight = await updatePrice(param(req.params.id), price);
      if (!flight) {
        res.status(404).json({ error: 'Flight not found' });
        return;
      }
      await events.publish('SchedulePricingUpdated', {
        flightId: flight.id,
        price: flight.price,
        departureAt: flight.departureAt,
      });
      res.json(flight);
    },
  );

  app.patch(
    '/flights/:id/schedule',
    authMiddleware,
    requireRole('agent', 'admin'),
    async (req: Request, res: Response) => {
      const { departureAt } = req.body as { departureAt?: string };
      if (!departureAt) {
        res.status(400).json({ error: 'departureAt is required' });
        return;
      }
      const flight = await updateSchedule(param(req.params.id), departureAt);
      if (!flight) {
        res.status(404).json({ error: 'Flight not found' });
        return;
      }
      await events.publish('SchedulePricingUpdated', {
        flightId: flight.id,
        price: flight.price,
        departureAt: flight.departureAt,
      });
      res.json(flight);
    },
  );
}

export async function bootstrap(): Promise<void> {
  await initSchema();
}

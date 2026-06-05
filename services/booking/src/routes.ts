import { Express, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import {
  EventPublisher,
  AeroLinkEvent,
  authMiddleware,
  signToken,
  param,
  resilientFetch,
  recordBookingAnalytics,
  getOpenSearchHealth,
} from '@aerolink/shared';
import {
  confirmBooking,
  createBooking,
  getBooking,
  initSchema,
  isSeatTaken,
  listBookings,
  listFlightPricingView,
} from './db';
import { getPool, initEventLogTable } from '@aerolink/shared';

const events = new EventPublisher('aerolink.booking');
const FLIGHT_OPS_URL =
  process.env.FLIGHT_OPS_URL || 'http://localhost:3004';

async function reserveSeatOnFlight(
  flightId: string,
  token?: string,
): Promise<boolean> {
  const res = await resilientFetch(
    `${FLIGHT_OPS_URL}/flights/${flightId}/seats/reserve`,
    {
      method: 'PATCH',
      headers: {
        Authorization: token || '',
        'Content-Type': 'application/json',
      },
    },
    'booking-to-flight-ops',
  );
  return res.ok;
}

export function registerRoutes(app: Express): void {
  const observabilityStatus = async (_req: Request, res: Response) => {
    res.json({
      xray: process.env.XRAY_ENABLED === 'true',
      cloudwatch: process.env.EVENT_MODE === 'aws',
      opensearch: await getOpenSearchHealth(),
      region: process.env.AWS_REGION,
      opensearchRegion: process.env.OPENSEARCH_REGION || 'us-east-1',
    });
  };
  app.get('/observability/status', observabilityStatus);
  // ALB /bookings prefix routes here; /observability alone may hit the gateway service
  app.get('/bookings/observability/status', observabilityStatus);

  app.get('/flights/pricing-view', async (_req: Request, res: Response) => {
    res.json(await listFlightPricingView());
  });

  app.get('/bookings/pricing-view', async (_req: Request, res: Response) => {
    res.json(await listFlightPricingView());
  });

  app.post('/auth/token', (req: Request, res: Response) => {
    const { email, role } = req.body as {
      email?: string;
      role?: 'passenger' | 'agent' | 'admin';
    };
    if (!email) {
      res.status(400).json({ error: 'email is required' });
      return;
    }
    const token = signToken({
      sub: email,
      email,
      role: role || 'passenger',
    });
    res.json({ accessToken: token, tokenType: 'Bearer', expiresIn: '8h' });
  });

  app.get('/bookings', authMiddleware, async (_req: Request, res: Response) => {
    res.json(await listBookings());
  });

  app.get('/events', authMiddleware, async (req: Request, res: Response) => {
    await initEventLogTable();
    const limit = Math.min(Number(req.query.limit) || 30, 100);
    const { rows } = await getPool().query(
      `SELECT id, event_type, source, payload, created_at
       FROM event_log ORDER BY created_at DESC LIMIT $1`,
      [limit],
    );
    res.json(
      rows.map((row) => {
        const raw = row.payload as AeroLinkEvent | Record<string, unknown>;
        const envelope =
          raw && typeof raw === 'object' && 'data' in raw
            ? (raw as AeroLinkEvent)
            : null;
        return {
          id: row.id,
          type: row.event_type,
          source: row.source,
          timestamp:
            envelope?.timestamp ??
            (row.created_at as Date).toISOString(),
          data: envelope?.data ?? raw,
        };
      }),
    );
  });

  app.get('/bookings/:id', authMiddleware, async (req: Request, res: Response) => {
    const booking = await getBooking(param(req.params.id));
    if (!booking) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }
    res.json(booking);
  });

  app.post('/bookings', authMiddleware, async (req: Request, res: Response) => {
    const { flightId, passengerName, passengerEmail, seatNumber } = req.body as {
      flightId?: string;
      passengerName?: string;
      passengerEmail?: string;
      seatNumber?: string;
    };

    if (!flightId || !passengerName || !passengerEmail || !seatNumber) {
      res.status(400).json({
        error: 'flightId, passengerName, passengerEmail, seatNumber are required',
      });
      return;
    }

    const seat = seatNumber.toUpperCase();
    if (await isSeatTaken(flightId, seat)) {
      res.status(409).json({ error: `Seat ${seat} is already taken` });
      return;
    }

    const token = req.headers.authorization || '';
    const reserved = await reserveSeatOnFlight(flightId, token);
    if (!reserved) {
      res.status(409).json({ error: 'Unable to reserve seat on flight' });
      return;
    }

    const booking = await createBooking({
      id: uuidv4(),
      flightId,
      passengerName,
      passengerEmail,
      seatNumber: seat,
    });

    void recordBookingAnalytics({
      bookingId: booking.id,
      flightId: booking.flightId,
      passengerEmail: booking.passengerEmail,
    });

    res.status(201).json(booking);
  });

  app.post(
    '/bookings/:id/confirm',
    authMiddleware,
    async (req: Request, res: Response) => {
      const booking = await confirmBooking(param(req.params.id));
      if (!booking) {
        res.status(404).json({ error: 'Booking not found' });
        return;
      }
      await events.publish('BookingConfirmed', {
        bookingId: booking.id,
        flightId: booking.flightId,
        status: booking.status,
      });
      res.json(booking);
    },
  );
}

export async function bootstrap(): Promise<void> {
  await initSchema();
}

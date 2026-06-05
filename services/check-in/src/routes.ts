import { Express, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import {
  authMiddleware,
  param,
  sendBoardingPassEmail,
  resilientFetch,
  EventPublisher,
} from '@aerolink/shared';
import { createCheckIn, getCheckInByBooking, initSchema } from './db';

const events = new EventPublisher('aerolink.check-in');
const BOOKING_URL = process.env.BOOKING_URL || 'http://localhost:3001';
const FLIGHT_OPS_URL = process.env.FLIGHT_OPS_URL || 'http://localhost:3004';

interface BookingDetails {
  id: string;
  flightId: string;
  passengerName: string;
  passengerEmail: string;
  seatNumber: string;
  status: string;
}

interface FlightDetails {
  flightNumber: string;
  origin: string;
  destination: string;
  departureAt: string;
}

async function getBooking(
  bookingId: string,
  token: string,
): Promise<BookingDetails | null> {
  const res = await resilientFetch(
    `${BOOKING_URL}/bookings/${bookingId}`,
    { headers: { Authorization: token } },
    'check-in-to-booking',
  );
  if (!res.ok) return null;
  return res.json() as Promise<BookingDetails>;
}

async function getFlight(flightId: string): Promise<FlightDetails | null> {
  const res = await resilientFetch(
    `${FLIGHT_OPS_URL}/flights/${flightId}`,
    undefined,
    'check-in-to-flight-ops',
  );
  if (!res.ok) return null;
  return res.json() as Promise<FlightDetails>;
}

async function emailBoardingPass(
  booking: BookingDetails,
  flight: FlightDetails,
  boardingPassCode: string,
  toEmail?: string,
) {
  const to = (toEmail || booking.passengerEmail || '').trim();
  if (!to) {
    return {
      sent: false,
      mode: process.env.EMAIL_MODE || 'log',
      error: 'No passenger email on booking',
    };
  }

  const result = await sendBoardingPassEmail({
    to,
    passengerName: booking.passengerName,
    flightNumber: flight.flightNumber,
    origin: flight.origin,
    destination: flight.destination,
    departureAt: flight.departureAt,
    seatNumber: booking.seatNumber,
    boardingPassCode,
    bookingId: booking.id,
  });

  if (!result.sent && result.error) {
    console.error('[check-in] boarding pass email failed', result.error);
  } else if (result.sent) {
    console.log(
      `[check-in] boarding pass emailed to ${result.to}`,
      result.intendedTo && result.intendedTo !== result.to
        ? `(booking email: ${result.intendedTo})`
        : '',
    );
  }

  return {
    sent: result.sent,
    mode: result.mode,
    error: result.error,
    emailedTo: result.to,
    intendedTo: result.intendedTo || to,
  };
}

function emailsMatch(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

async function performCheckIn(
  bookingId: string,
  token: string,
  res: Response,
  passengerEmail?: string,
): Promise<void> {
  const booking = await getBooking(bookingId, token);
  if (!booking) {
    res.status(404).json({ error: 'Booking not found' });
    return;
  }
  if (booking.status !== 'confirmed') {
    res.status(409).json({ error: 'Booking must be confirmed before check-in' });
    return;
  }

  const flight = await getFlight(booking.flightId);
  if (!flight) {
    res.status(502).json({ error: 'Flight details unavailable' });
    return;
  }

  const mailTo = passengerEmail?.trim() || booking.passengerEmail;

  const existing = await getCheckInByBooking(bookingId);
  if (existing) {
    const email = await emailBoardingPass(
      booking,
      flight,
      existing.boardingPassCode,
      mailTo,
    );
    res.json({
      ...existing,
      emailSent: email.sent,
      emailMode: email.mode,
      emailError: email.error,
      emailedTo: email.emailedTo,
      booking,
    });
    return;
  }

  const checkIn = await createCheckIn({
    id: uuidv4(),
    bookingId,
    boardingPassCode: `BP-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
  });

  const email = await emailBoardingPass(
    booking,
    flight,
    checkIn.boardingPassCode,
    mailTo,
  );

  await events.publish('CheckInCompleted', {
    bookingId,
    boardingPassCode: checkIn.boardingPassCode,
    passengerEmail: mailTo,
    emailSent: email.sent,
    emailedTo: email.emailedTo,
  });

  res.status(201).json({
    ...checkIn,
    emailSent: email.sent,
    emailMode: email.mode,
    emailError: email.error,
    emailedTo: email.emailedTo,
    booking,
  });
}

export function registerRoutes(app: Express): void {
  app.post('/check-in', authMiddleware, async (req: Request, res: Response) => {
    const { bookingId, passengerEmail } = req.body as {
      bookingId?: string;
      passengerEmail?: string;
    };
    if (!bookingId || !passengerEmail) {
      res.status(400).json({ error: 'bookingId and passengerEmail are required' });
      return;
    }
    const token = req.headers.authorization || '';
    const booking = await getBooking(bookingId, token);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }
    if (!emailsMatch(booking.passengerEmail, passengerEmail)) {
      res.status(403).json({ error: 'Email does not match this booking' });
      return;
    }
    await performCheckIn(bookingId, token, res, passengerEmail);
  });

  app.post(
    '/check-in/:bookingId',
    authMiddleware,
    async (req: Request, res: Response) => {
      const token = req.headers.authorization || '';
      const bookingId = param(req.params.bookingId);
      const { passengerEmail } = (req.body || {}) as { passengerEmail?: string };
      if (passengerEmail) {
        const booking = await getBooking(bookingId, token);
        if (!booking) {
          res.status(404).json({ error: 'Booking not found' });
          return;
        }
        if (!emailsMatch(booking.passengerEmail, passengerEmail)) {
          res.status(403).json({ error: 'Email does not match this booking' });
          return;
        }
      }
      await performCheckIn(bookingId, token, res, passengerEmail);
    },
  );

  app.get(
    '/check-in/:bookingId',
    authMiddleware,
    async (req: Request, res: Response) => {
      const checkIn = await getCheckInByBooking(param(req.params.bookingId));
      if (!checkIn) {
        res.status(404).json({ error: 'Check-in not found' });
        return;
      }
      res.json(checkIn);
    },
  );
}

export async function bootstrap(): Promise<void> {
  await initSchema();
}

import { Express, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import {
  EventPublisher,
  authMiddleware,
  param,
  sendEticketEmail,
  sendAdminBookingNotification,
  resilientFetch,
} from '@aerolink/shared';
import {
  createPayment,
  getPayment,
  initSchema,
  markPaymentSucceeded,
} from './db';

const events = new EventPublisher('aerolink.payment');
const BOOKING_URL = process.env.BOOKING_URL || 'http://localhost:3001';
const FLIGHT_OPS_URL = process.env.FLIGHT_OPS_URL || 'http://localhost:3004';
const OPS_NOTIFY_EMAIL =
  process.env.OPS_NOTIFY_EMAIL || 'devi.dissanyake@gmail.com';

async function sendBookingConfirmationEmail(
  bookingId: string,
  token: string,
): Promise<{ sent: boolean; error?: string; emailedTo?: string }> {
  const bookingRes = await resilientFetch(
    `${BOOKING_URL}/bookings/${bookingId}`,
    { headers: { Authorization: token } },
    'payment-to-booking',
  );
  if (!bookingRes.ok) {
    return { sent: false, error: 'Could not load booking for e-ticket email' };
  }

  const booking = (await bookingRes.json()) as {
    id: string;
    flightId: string;
    passengerName: string;
    passengerEmail: string;
    seatNumber: string;
  };

  const flightRes = await resilientFetch(
    `${FLIGHT_OPS_URL}/flights/${booking.flightId}`,
    undefined,
    'payment-to-flight-ops',
  );
  if (!flightRes.ok) {
    return { sent: false, error: 'Could not load flight for e-ticket email' };
  }

  const flight = (await flightRes.json()) as {
    flightNumber: string;
    origin: string;
    destination: string;
    departureAt: string;
  };

  const result = await sendEticketEmail({
    to: booking.passengerEmail,
    passengerName: booking.passengerName,
    flightNumber: flight.flightNumber,
    origin: flight.origin,
    destination: flight.destination,
    departureAt: flight.departureAt,
    seatNumber: booking.seatNumber,
    bookingId: booking.id,
    subject: `AeroLink e-ticket — ${flight.flightNumber}`,
  });

  if (!result.sent) {
    console.error('[payment] e-ticket email failed', result.error);
  }
  return {
    sent: result.sent,
    error: result.error,
    emailedTo: result.to,
  };
}

async function notifyAdminBookingConfirmed(
  bookingId: string,
  token: string,
  amount: number,
  currency: string,
): Promise<void> {
  const bookingRes = await resilientFetch(
    `${BOOKING_URL}/bookings/${bookingId}`,
    { headers: { Authorization: token } },
    'payment-admin-booking',
  );
  if (!bookingRes.ok) return;
  const booking = (await bookingRes.json()) as {
    id: string;
    flightId: string;
    passengerName: string;
    passengerEmail: string;
    seatNumber: string;
  };
  const flightRes = await resilientFetch(
    `${FLIGHT_OPS_URL}/flights/${booking.flightId}`,
    undefined,
    'payment-admin-flight',
  );
  if (!flightRes.ok) return;
  const flight = (await flightRes.json()) as {
    flightNumber: string;
    origin: string;
    destination: string;
    departureAt: string;
  };
  await sendAdminBookingNotification({
    adminEmail: OPS_NOTIFY_EMAIL,
    passengerName: booking.passengerName,
    passengerEmail: booking.passengerEmail,
    bookingId: booking.id,
    flightNumber: flight.flightNumber,
    origin: flight.origin,
    destination: flight.destination,
    departureAt: flight.departureAt,
    seatNumber: booking.seatNumber,
    amount,
    currency,
  });
}

async function confirmBookingOnPayment(
  bookingId: string,
  token?: string,
): Promise<void> {
  await resilientFetch(
    `${BOOKING_URL}/bookings/${bookingId}/confirm`,
    {
      method: 'POST',
      headers: {
        Authorization: token || '',
        'Content-Type': 'application/json',
      },
    },
    'payment-to-booking',
  );
}

export function registerRoutes(app: Express): void {
  app.get('/payments/:id', authMiddleware, async (req: Request, res: Response) => {
    const payment = await getPayment(param(req.params.id));
    if (!payment) {
      res.status(404).json({ error: 'Payment not found' });
      return;
    }
    res.json(payment);
  });

  app.post('/payments', authMiddleware, async (req: Request, res: Response) => {
    const { bookingId, amount, currency } = req.body as {
      bookingId?: string;
      amount?: number;
      currency?: string;
    };

    if (!bookingId || typeof amount !== 'number') {
      res.status(400).json({ error: 'bookingId and amount are required' });
      return;
    }

    const payment = await createPayment({
      id: uuidv4(),
      bookingId,
      amount,
      currency,
    });

    res.status(201).json({
      ...payment,
      message: 'Mock payment created. POST /payments/:id/confirm to complete.',
      mockCheckoutUrl: `/payments/${payment.id}/confirm`,
    });
  });

  app.post(
    '/payments/:id/confirm',
    authMiddleware,
    async (req: Request, res: Response) => {
      const payment = await markPaymentSucceeded(param(req.params.id));
      if (!payment) {
        res.status(404).json({ error: 'Payment not found' });
        return;
      }

      await events.publish('PaymentSucceeded', {
        paymentId: payment.id,
        bookingId: payment.bookingId,
        amount: payment.amount,
        provider: 'mock',
      });

      const token = req.headers.authorization || '';
      await confirmBookingOnPayment(payment.bookingId, token);

      const eticket = await sendBookingConfirmationEmail(payment.bookingId, token);
      let adminNotified = false;
      let adminError: string | undefined;
      try {
        await notifyAdminBookingConfirmed(
          payment.bookingId,
          token,
          payment.amount,
          payment.currency,
        );
        adminNotified = true;
      } catch (err) {
        adminError = err instanceof Error ? err.message : String(err);
        console.error('[payment] admin notification failed', err);
      }

      res.json({
        ...payment,
        emailSent: eticket.sent,
        emailError: eticket.error,
        emailedTo: eticket.emailedTo,
        adminNotified,
        adminEmail: OPS_NOTIFY_EMAIL,
        adminError,
        note: 'E-ticket after payment · boarding pass emailed at check-in',
      });
    },
  );

  // Webhook endpoint (mirrors Payment Webhook Lambda for local/dev)
  app.post('/webhooks/payment', async (req: Request, res: Response) => {
    const { paymentId, bookingId, amount } = req.body as {
      paymentId?: string;
      bookingId?: string;
      amount?: number;
    };

    if (!paymentId || !bookingId) {
      res.status(400).json({ error: 'paymentId and bookingId required' });
      return;
    }

    await events.publish('PaymentSucceeded', {
      paymentId,
      bookingId,
      amount: amount ?? 0,
      provider: 'mock-webhook',
    });

    res.json({ received: true });
  });
}

export async function bootstrap(): Promise<void> {
  await initSchema();
}

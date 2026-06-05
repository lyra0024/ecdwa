import { Express, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import {
  EventPublisher,
  authMiddleware,
  requireRole,
  BaggageRecord,
  param,
} from '@aerolink/shared';
import {
  createBaggage,
  getBaggage,
  getBaggageByBooking,
  getBaggageByTag,
  initSchema,
  updateBaggageStatus,
} from './db';

const BAG_TYPES = ['checked', 'carry_on', 'oversized', 'sports'] as const;

const events = new EventPublisher('aerolink.baggage');

export function registerRoutes(app: Express): void {
  app.post('/baggage', authMiddleware, async (req: Request, res: Response) => {
    const { bookingId, bagType, weightKg } = req.body as {
      bookingId?: string;
      bagType?: string;
      weightKg?: number;
    };
    if (!bookingId) {
      res.status(400).json({ error: 'bookingId is required' });
      return;
    }
    if (bagType && !BAG_TYPES.includes(bagType as (typeof BAG_TYPES)[number])) {
      res.status(400).json({
        error: `bagType must be one of: ${BAG_TYPES.join(', ')}`,
      });
      return;
    }

    const tagNumber = `BAG-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const record = await createBaggage({
      id: uuidv4(),
      bookingId,
      tagNumber,
      bagType: bagType || 'checked',
      weightKg: weightKg != null ? Number(weightKg) : undefined,
    });

    await events.publish('BaggageStatusChanged', {
      baggageId: record.id,
      bookingId: record.bookingId,
      tagNumber: record.tagNumber,
      status: record.status,
    });

    res.status(201).json(record);
  });

  app.get(
    '/baggage/booking/:bookingId',
    authMiddleware,
    async (req: Request, res: Response) => {
      const records = await getBaggageByBooking(param(req.params.bookingId));
      res.json(records);
    },
  );

  app.get('/baggage/:id', authMiddleware, async (req: Request, res: Response) => {
    const record = await getBaggage(param(req.params.id));
    if (!record) {
      res.status(404).json({ error: 'Baggage not found' });
      return;
    }
    res.json(record);
  });

  app.get(
    '/baggage/tag/:tagNumber',
    authMiddleware,
    async (req: Request, res: Response) => {
      const record = await getBaggageByTag(param(req.params.tagNumber));
      if (!record) {
        res.status(404).json({ error: 'Baggage not found' });
        return;
      }
      res.json(record);
    },
  );

  app.patch(
    '/baggage/:id/status',
    authMiddleware,
    requireRole('agent', 'admin'),
    async (req: Request, res: Response) => {
      const { status } = req.body as { status?: BaggageRecord['status'] };
      const valid = ['checked_in', 'loaded', 'in_transit', 'delivered'];
      if (!status || !valid.includes(status)) {
        res.status(400).json({
          error: `status must be one of: ${valid.join(', ')}`,
        });
        return;
      }

      const record = await updateBaggageStatus(param(req.params.id), status);
      if (!record) {
        res.status(404).json({ error: 'Baggage not found' });
        return;
      }

      await events.publish('BaggageStatusChanged', {
        baggageId: record.id,
        bookingId: record.bookingId,
        tagNumber: record.tagNumber,
        status: record.status,
      });

      res.json(record);
    },
  );
}

export async function bootstrap(): Promise<void> {
  await initSchema();
}

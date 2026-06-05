import { Express, Request, Response } from 'express';
import { internalSyncMiddleware, param } from '@aerolink/shared';
import { getBaggageStatusByBooking, upsertBaggageStatusSync } from './db';

export function registerInternalRoutes(app: Express): void {
  app.post(
    '/check-in/internal/baggage-status',
    internalSyncMiddleware,
    async (req: Request, res: Response) => {
      const { bookingId, baggageId, tagNumber, status } = req.body as {
        bookingId?: string;
        baggageId?: string;
        tagNumber?: string;
        status?: string;
      };
      if (!bookingId || !baggageId || !tagNumber || !status) {
        res.status(400).json({
          error: 'bookingId, baggageId, tagNumber, status required',
        });
        return;
      }
      const record = await upsertBaggageStatusSync({
        bookingId,
        baggageId,
        tagNumber,
        status,
      });
      console.log('[check-in-sync] BaggageStatusChanged', bookingId, status);
      res.json({ ok: true, record });
    },
  );

  app.get(
    '/check-in/:bookingId/baggage-status',
    async (req: Request, res: Response) => {
      const record = await getBaggageStatusByBooking(param(req.params.bookingId));
      if (!record) {
        res.status(404).json({ error: 'No baggage sync for booking' });
        return;
      }
      res.json(record);
    },
  );
}

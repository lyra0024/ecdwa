import { SQSEvent } from 'aws-lambda';

const SYNC_HEADER = 'x-aerolink-sync-key';

interface ParsedMessage {
  detailType: string;
  detail: Record<string, unknown>;
}

function parseSqsBody(body: string): ParsedMessage {
  const outer = JSON.parse(body) as Record<string, unknown>;

  if (typeof outer.Message === 'string') {
    const sns = JSON.parse(outer.Message) as Record<string, unknown>;
    return {
      detailType: (sns.type as string) || 'SeatAvailabilityChanged',
      detail: sns,
    };
  }

  if (outer['detail-type'] && outer.detail) {
    const detail =
      typeof outer.detail === 'string'
        ? (JSON.parse(outer.detail) as Record<string, unknown>)
        : (outer.detail as Record<string, unknown>);
    return {
      detailType: outer['detail-type'] as string,
      detail,
    };
  }

  return {
    detailType: (outer.type as string) || 'Unknown',
    detail: outer,
  };
}

async function postSync(path: string, payload: Record<string, unknown>): Promise<void> {
  const base = process.env.API_GATEWAY_URL || process.env.BOOKING_SYNC_BASE || '';
  const key = process.env.INTERNAL_SYNC_KEY || '';
  if (!base || !key) {
    throw new Error('API_GATEWAY_URL and INTERNAL_SYNC_KEY must be set');
  }

  const url = `${base.replace(/\/$/, '')}${path}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      [SYNC_HEADER]: key,
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Sync POST ${path} failed ${res.status}: ${text}`);
  }
}

async function handleMessage(msg: ParsedMessage): Promise<void> {
  const { detailType, detail } = msg;

  if (detailType === 'SchedulePricingUpdated') {
    await postSync('/bookings/internal/schedule-pricing', {
      flightId: detail.flightId,
      price: detail.price,
      departureAt: detail.departureAt,
    });
    return;
  }

  if (detailType === 'SeatAvailabilityChanged') {
    await postSync('/bookings/internal/seat-availability', {
      flightId: detail.flightId,
      availableSeats: detail.availableSeats,
    });
    return;
  }

  if (detailType === 'BookingConfirmed') {
    await postSync('/bookings/internal/booking-confirmed', detail);
    return;
  }

  console.warn('booking-sync: unhandled detail-type', detailType);
}

export async function handler(event: SQSEvent): Promise<{ ok: boolean }> {
  for (const record of event.Records) {
    const parsed = parseSqsBody(record.body);
    await handleMessage(parsed);
    console.log('booking-sync processed', parsed.detailType, parsed.detail);
  }
  return { ok: true };
}

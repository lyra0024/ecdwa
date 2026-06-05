import { getPool } from '@aerolink/shared';
import { BaggageRecord } from '@aerolink/shared';

export async function initSchema(): Promise<void> {
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS baggage (
      id UUID PRIMARY KEY,
      booking_id UUID NOT NULL,
      tag_number VARCHAR(20) NOT NULL UNIQUE,
      status VARCHAR(20) NOT NULL,
      bag_type VARCHAR(20),
      weight_kg NUMERIC(6,1),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  await getPool().query(`
    ALTER TABLE baggage ADD COLUMN IF NOT EXISTS bag_type VARCHAR(20)
  `);
  await getPool().query(`
    ALTER TABLE baggage ADD COLUMN IF NOT EXISTS weight_kg NUMERIC(6,1)
  `);
}

function mapRow(row: Record<string, unknown>): BaggageRecord {
  const weight = row.weight_kg;
  return {
    id: row.id as string,
    bookingId: row.booking_id as string,
    tagNumber: row.tag_number as string,
    bagType: (row.bag_type as BaggageRecord['bagType']) || undefined,
    weightKg: weight != null ? Number(weight) : undefined,
    status: row.status as BaggageRecord['status'],
    updatedAt: (row.updated_at as Date).toISOString(),
  };
}

export async function createBaggage(input: {
  id: string;
  bookingId: string;
  tagNumber: string;
  bagType?: string;
  weightKg?: number;
}): Promise<BaggageRecord> {
  const { rows } = await getPool().query(
    `INSERT INTO baggage (id, booking_id, tag_number, status, bag_type, weight_kg)
     VALUES ($1, $2, $3, 'checked_in', $4, $5) RETURNING *`,
    [
      input.id,
      input.bookingId,
      input.tagNumber,
      input.bagType || 'checked',
      input.weightKg ?? null,
    ],
  );
  return mapRow(rows[0]);
}

export async function getBaggageByBooking(
  bookingId: string,
): Promise<BaggageRecord[]> {
  const { rows } = await getPool().query(
    'SELECT * FROM baggage WHERE booking_id = $1 ORDER BY updated_at DESC',
    [bookingId],
  );
  return rows.map((row) => mapRow(row));
}

export async function updateBaggageStatus(
  id: string,
  status: BaggageRecord['status'],
): Promise<BaggageRecord | null> {
  const { rows } = await getPool().query(
    `UPDATE baggage SET status = $2, updated_at = NOW() WHERE id = $1 RETURNING *`,
    [id, status],
  );
  return rows[0] ? mapRow(rows[0]) : null;
}

export async function getBaggage(id: string): Promise<BaggageRecord | null> {
  const { rows } = await getPool().query(
    'SELECT * FROM baggage WHERE id = $1',
    [id],
  );
  return rows[0] ? mapRow(rows[0]) : null;
}

export async function getBaggageByTag(
  tagNumber: string,
): Promise<BaggageRecord | null> {
  const { rows } = await getPool().query(
    'SELECT * FROM baggage WHERE tag_number = $1',
    [tagNumber],
  );
  return rows[0] ? mapRow(rows[0]) : null;
}

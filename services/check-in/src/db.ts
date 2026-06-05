import { getPool } from '@aerolink/shared';
import { CheckIn } from '@aerolink/shared';

export interface BaggageSyncRecord {
  bookingId: string;
  baggageId: string;
  tagNumber: string;
  status: string;
  updatedAt: string;
}

export async function initSchema(): Promise<void> {
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS check_ins (
      id UUID PRIMARY KEY,
      booking_id UUID NOT NULL UNIQUE,
      boarding_pass_code VARCHAR(20) NOT NULL,
      checked_in_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS baggage_status_sync (
      booking_id UUID PRIMARY KEY,
      baggage_id VARCHAR(64) NOT NULL,
      tag_number VARCHAR(32) NOT NULL,
      status VARCHAR(32) NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
}

export async function upsertBaggageStatusSync(input: {
  bookingId: string;
  baggageId: string;
  tagNumber: string;
  status: string;
}): Promise<BaggageSyncRecord> {
  const { rows } = await getPool().query(
    `INSERT INTO baggage_status_sync (booking_id, baggage_id, tag_number, status, updated_at)
     VALUES ($1, $2, $3, $4, NOW())
     ON CONFLICT (booking_id) DO UPDATE SET
       baggage_id = EXCLUDED.baggage_id,
       tag_number = EXCLUDED.tag_number,
       status = EXCLUDED.status,
       updated_at = NOW()
     RETURNING booking_id, baggage_id, tag_number, status, updated_at`,
    [input.bookingId, input.baggageId, input.tagNumber, input.status],
  );
  const row = rows[0];
  return {
    bookingId: row.booking_id as string,
    baggageId: row.baggage_id as string,
    tagNumber: row.tag_number as string,
    status: row.status as string,
    updatedAt: (row.updated_at as Date).toISOString(),
  };
}

export async function getBaggageStatusByBooking(
  bookingId: string,
): Promise<BaggageSyncRecord | null> {
  const { rows } = await getPool().query(
    `SELECT booking_id, baggage_id, tag_number, status, updated_at
     FROM baggage_status_sync WHERE booking_id = $1`,
    [bookingId],
  );
  if (!rows[0]) return null;
  const row = rows[0];
  return {
    bookingId: row.booking_id as string,
    baggageId: row.baggage_id as string,
    tagNumber: row.tag_number as string,
    status: row.status as string,
    updatedAt: (row.updated_at as Date).toISOString(),
  };
}

function mapRow(row: Record<string, unknown>): CheckIn {
  return {
    id: row.id as string,
    bookingId: row.booking_id as string,
    boardingPassCode: row.boarding_pass_code as string,
    checkedInAt: (row.checked_in_at as Date).toISOString(),
  };
}

export async function createCheckIn(input: {
  id: string;
  bookingId: string;
  boardingPassCode: string;
}): Promise<CheckIn> {
  const { rows } = await getPool().query(
    `INSERT INTO check_ins (id, booking_id, boarding_pass_code)
     VALUES ($1, $2, $3) RETURNING *`,
    [input.id, input.bookingId, input.boardingPassCode],
  );
  return mapRow(rows[0]);
}

export async function getCheckInByBooking(
  bookingId: string,
): Promise<CheckIn | null> {
  const { rows } = await getPool().query(
    'SELECT * FROM check_ins WHERE booking_id = $1',
    [bookingId],
  );
  return rows[0] ? mapRow(rows[0]) : null;
}

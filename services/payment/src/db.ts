import { getPool } from '@aerolink/shared';
import { Payment } from '@aerolink/shared';

export async function initSchema(): Promise<void> {
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS payments (
      id UUID PRIMARY KEY,
      booking_id UUID NOT NULL,
      amount NUMERIC(10,2) NOT NULL,
      currency VARCHAR(3) NOT NULL DEFAULT 'USD',
      status VARCHAR(20) NOT NULL,
      provider VARCHAR(20) NOT NULL DEFAULT 'mock',
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
}

function mapRow(row: Record<string, unknown>): Payment {
  return {
    id: row.id as string,
    bookingId: row.booking_id as string,
    amount: Number(row.amount),
    currency: row.currency as string,
    status: row.status as Payment['status'],
    provider: 'mock',
    createdAt: (row.created_at as Date).toISOString(),
  };
}

export async function createPayment(input: {
  id: string;
  bookingId: string;
  amount: number;
  currency?: string;
}): Promise<Payment> {
  const { rows } = await getPool().query(
    `INSERT INTO payments (id, booking_id, amount, currency, status, provider)
     VALUES ($1, $2, $3, $4, 'pending', 'mock') RETURNING *`,
    [input.id, input.bookingId, input.amount, input.currency || 'USD'],
  );
  return mapRow(rows[0]);
}

export async function markPaymentSucceeded(id: string): Promise<Payment | null> {
  const { rows } = await getPool().query(
    `UPDATE payments SET status = 'succeeded' WHERE id = $1 RETURNING *`,
    [id],
  );
  return rows[0] ? mapRow(rows[0]) : null;
}

export async function getPayment(id: string): Promise<Payment | null> {
  const { rows } = await getPool().query(
    'SELECT * FROM payments WHERE id = $1',
    [id],
  );
  return rows[0] ? mapRow(rows[0]) : null;
}

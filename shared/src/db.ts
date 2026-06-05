import { Pool } from 'pg';

let pool: Pool | null = null;

export function getPool(): Pool {
  if (!pool) {
    pool = new Pool({
      connectionString:
        process.env.DATABASE_URL ||
        'postgresql://aerolink:aerolink@localhost:5432/aerolink',
    });
  }
  return pool;
}

export async function initEventLogTable(): Promise<void> {
  const db = getPool();
  await db.query(`
    CREATE TABLE IF NOT EXISTS event_log (
      id SERIAL PRIMARY KEY,
      event_type VARCHAR(100) NOT NULL,
      source VARCHAR(100) NOT NULL,
      payload JSONB NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      processed_at TIMESTAMPTZ
    )
  `);
  await db.query(`
    ALTER TABLE event_log ADD COLUMN IF NOT EXISTS processed_at TIMESTAMPTZ
  `);
}

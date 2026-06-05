import { getPool } from '@aerolink/shared';
import { Flight } from '@aerolink/shared';

export async function initSchema(): Promise<void> {
  const db = getPool();
  await db.query(`
    CREATE TABLE IF NOT EXISTS flights (
      id UUID PRIMARY KEY,
      flight_number VARCHAR(20) NOT NULL,
      origin VARCHAR(10) NOT NULL,
      destination VARCHAR(10) NOT NULL,
      departure_at TIMESTAMPTZ NOT NULL,
      price NUMERIC(10,2) NOT NULL,
      total_seats INT NOT NULL,
      available_seats INT NOT NULL
    )
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS bookings (
      id UUID PRIMARY KEY,
      flight_id UUID NOT NULL,
      passenger_name VARCHAR(200) NOT NULL,
      passenger_email VARCHAR(200) NOT NULL,
      seat_number VARCHAR(10) NOT NULL,
      status VARCHAR(20) NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  const { rows } = await db.query('SELECT COUNT(*)::int AS count FROM flights');
  if (rows[0].count === 0) {
    await db.query(`
      INSERT INTO flights (id, flight_number, origin, destination, departure_at, price, total_seats, available_seats)
      VALUES
        ('11111111-1111-1111-1111-111111111111', 'AL101', 'CMB', 'DXB', NOW() + INTERVAL '2 days',  450.00, 180, 175),
        ('22222222-2222-2222-2222-222222222222', 'AL202', 'DXB', 'LHR', NOW() + INTERVAL '3 days',  620.00, 220, 220),
        ('33333333-3333-3333-3333-333333333333', 'AL303', 'LHR', 'CMB', NOW() + INTERVAL '5 days',  580.00, 200, 198),
        ('44444444-4444-4444-4444-444444444444', 'AL404', 'CMB', 'SIN', NOW() + INTERVAL '1 day',   320.00, 160, 160),
        ('55555555-5555-5555-5555-555555555555', 'AL505', 'SIN', 'DXB', NOW() + INTERVAL '4 days',  410.00, 180, 179),
        ('66666666-6666-6666-6666-666666666666', 'AL606', 'DXB', 'BOM', NOW() + INTERVAL '6 days',  280.00, 150, 150),
        ('77777777-7777-7777-7777-777777777777', 'AL707', 'BOM', 'CMB', NOW() + INTERVAL '7 days',  195.00, 140, 140),
        ('88888888-8888-8888-8888-888888888888', 'AL808', 'CMB', 'MLE', NOW() + INTERVAL '2 days',  240.00, 120, 118),
        ('99999999-9999-9999-9999-999999999999', 'AL909', 'LHR', 'JFK', NOW() + INTERVAL '10 days', 890.00, 300, 300),
        ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'AL110', 'DXB', 'SYD', NOW() + INTERVAL '12 days', 1050.00, 280, 280)
    `);
  }
}

function mapRow(row: Record<string, unknown>): Flight {
  return {
    id: row.id as string,
    flightNumber: row.flight_number as string,
    origin: row.origin as string,
    destination: row.destination as string,
    departureAt: (row.departure_at as Date).toISOString(),
    price: Number(row.price),
    totalSeats: row.total_seats as number,
    availableSeats: row.available_seats as number,
  };
}

export async function listFlights(): Promise<Flight[]> {
  const { rows } = await getPool().query(
    'SELECT * FROM flights ORDER BY departure_at',
  );
  return rows.map(mapRow);
}

export async function getFlight(id: string): Promise<Flight | null> {
  const { rows } = await getPool().query(
    'SELECT * FROM flights WHERE id = $1',
    [id],
  );
  return rows[0] ? mapRow(rows[0]) : null;
}

export async function reserveSeat(flightId: string): Promise<Flight | null> {
  const { rows } = await getPool().query(
    `UPDATE flights SET available_seats = available_seats - 1
     WHERE id = $1 AND available_seats > 0
     RETURNING *`,
    [flightId],
  );
  return rows[0] ? mapRow(rows[0]) : null;
}

export async function releaseSeat(flightId: string): Promise<void> {
  await getPool().query(
    `UPDATE flights SET available_seats = LEAST(available_seats + 1, total_seats) WHERE id = $1`,
    [flightId],
  );
}

export async function updatePrice(
  flightId: string,
  price: number,
): Promise<Flight | null> {
  const { rows } = await getPool().query(
    `UPDATE flights SET price = $2 WHERE id = $1 RETURNING *`,
    [flightId, price],
  );
  return rows[0] ? mapRow(rows[0]) : null;
}

export async function updateSchedule(
  flightId: string,
  departureAt: string,
): Promise<Flight | null> {
  const { rows } = await getPool().query(
    `UPDATE flights SET departure_at = $2 WHERE id = $1 RETURNING *`,
    [flightId, departureAt],
  );
  return rows[0] ? mapRow(rows[0]) : null;
}

export async function getOccupiedSeatNumbers(
  flightId: string,
): Promise<string[]> {
  const { rows } = await getPool().query(
    `SELECT seat_number FROM bookings
     WHERE flight_id = $1 AND status <> 'cancelled'`,
    [flightId],
  );
  return rows.map((r) => r.seat_number as string);
}

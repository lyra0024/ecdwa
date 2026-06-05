import { getPool } from '@aerolink/shared';
import { Booking } from '@aerolink/shared';

export async function initSchema(): Promise<void> {
  await getPool().query(`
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
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS flight_pricing_view (
      flight_id UUID PRIMARY KEY,
      price NUMERIC(10, 2) NOT NULL,
      departure_at TIMESTAMPTZ NOT NULL,
      available_seats INT,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS booking_sync_log (
      id SERIAL PRIMARY KEY,
      event_type VARCHAR(100) NOT NULL,
      payload JSONB NOT NULL,
      received_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
}

export interface FlightPricingView {
  flightId: string;
  price: number;
  departureAt: string;
  availableSeats: number | null;
  updatedAt: string;
}

export async function upsertSchedulePricing(input: {
  flightId: string;
  price: number;
  departureAt: string;
}): Promise<FlightPricingView> {
  const { rows } = await getPool().query(
    `INSERT INTO flight_pricing_view (flight_id, price, departure_at, updated_at)
     VALUES ($1, $2, $3, NOW())
     ON CONFLICT (flight_id) DO UPDATE SET
       price = EXCLUDED.price,
       departure_at = EXCLUDED.departure_at,
       updated_at = NOW()
     RETURNING flight_id, price, departure_at, available_seats, updated_at`,
    [input.flightId, input.price, input.departureAt],
  );
  return mapPricingRow(rows[0]);
}

export async function upsertSeatAvailability(input: {
  flightId: string;
  availableSeats: number;
}): Promise<FlightPricingView | null> {
  await getPool().query(
    `INSERT INTO flight_pricing_view (flight_id, price, departure_at, available_seats, updated_at)
     VALUES ($1, 0, NOW(), $2, NOW())
     ON CONFLICT (flight_id) DO UPDATE SET
       available_seats = EXCLUDED.available_seats,
       updated_at = NOW()`,
    [input.flightId, input.availableSeats],
  );
  return getFlightPricingView(input.flightId);
}

function mapPricingRow(row: Record<string, unknown>): FlightPricingView {
  return {
    flightId: row.flight_id as string,
    price: Number(row.price),
    departureAt: (row.departure_at as Date).toISOString(),
    availableSeats:
      row.available_seats == null ? null : Number(row.available_seats),
    updatedAt: (row.updated_at as Date).toISOString(),
  };
}

export async function listFlightPricingView(): Promise<FlightPricingView[]> {
  const { rows } = await getPool().query(
    `SELECT flight_id, price, departure_at, available_seats, updated_at
     FROM flight_pricing_view ORDER BY updated_at DESC`,
  );
  return rows.map(mapPricingRow);
}

export async function getFlightPricingView(
  flightId: string,
): Promise<FlightPricingView | null> {
  const { rows } = await getPool().query(
    `SELECT flight_id, price, departure_at, available_seats, updated_at
     FROM flight_pricing_view WHERE flight_id = $1`,
    [flightId],
  );
  return rows[0] ? mapPricingRow(rows[0]) : null;
}

export async function logBookingSyncEvent(
  eventType: string,
  payload: Record<string, unknown>,
): Promise<void> {
  await getPool().query(
    `INSERT INTO booking_sync_log (event_type, payload) VALUES ($1, $2)`,
    [eventType, JSON.stringify(payload)],
  );
}

function mapRow(row: Record<string, unknown>): Booking {
  return {
    id: row.id as string,
    flightId: row.flight_id as string,
    passengerName: row.passenger_name as string,
    passengerEmail: row.passenger_email as string,
    seatNumber: row.seat_number as string,
    status: row.status as Booking['status'],
    createdAt: (row.created_at as Date).toISOString(),
  };
}

export async function createBooking(input: {
  id: string;
  flightId: string;
  passengerName: string;
  passengerEmail: string;
  seatNumber: string;
}): Promise<Booking> {
  const { rows } = await getPool().query(
    `INSERT INTO bookings (id, flight_id, passenger_name, passenger_email, seat_number, status)
     VALUES ($1, $2, $3, $4, $5, 'pending') RETURNING *`,
    [
      input.id,
      input.flightId,
      input.passengerName,
      input.passengerEmail,
      input.seatNumber,
    ],
  );
  return mapRow(rows[0]);
}

export async function confirmBooking(id: string): Promise<Booking | null> {
  const { rows } = await getPool().query(
    `UPDATE bookings SET status = 'confirmed' WHERE id = $1 RETURNING *`,
    [id],
  );
  return rows[0] ? mapRow(rows[0]) : null;
}

export async function getBooking(id: string): Promise<Booking | null> {
  const { rows } = await getPool().query(
    'SELECT * FROM bookings WHERE id = $1',
    [id],
  );
  return rows[0] ? mapRow(rows[0]) : null;
}

export async function listBookings(): Promise<Booking[]> {
  const { rows } = await getPool().query(
    'SELECT * FROM bookings ORDER BY created_at DESC',
  );
  return rows.map(mapRow);
}

export async function isSeatTaken(
  flightId: string,
  seatNumber: string,
): Promise<boolean> {
  const { rows } = await getPool().query(
    `SELECT 1 FROM bookings
     WHERE flight_id = $1 AND seat_number = $2 AND status <> 'cancelled'`,
    [flightId, seatNumber.toUpperCase()],
  );
  return rows.length > 0;
}

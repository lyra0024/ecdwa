-- AeroLink demo flight data (idempotent upserts).
-- Run via: ./scripts/seed-db.sh  (local or AWS DATABASE_URL)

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
ON CONFLICT (id) DO UPDATE SET
  flight_number   = EXCLUDED.flight_number,
  origin          = EXCLUDED.origin,
  destination     = EXCLUDED.destination,
  departure_at    = EXCLUDED.departure_at,
  price           = EXCLUDED.price,
  total_seats     = EXCLUDED.total_seats,
  available_seats = EXCLUDED.available_seats;

-- Demo occupied seats on AL101 (flight-ops seat map reads this table)
INSERT INTO bookings (id, flight_id, passenger_name, passenger_email, seat_number, status)
VALUES
  ('b0000001-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Demo Passenger A', 'demo-a@aerolink.com', '1A', 'confirmed'),
  ('b0000002-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'Demo Passenger B', 'demo-b@aerolink.com', '1B', 'confirmed'),
  ('b0000003-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'Demo Passenger C', 'demo-c@aerolink.com', '12A', 'confirmed')
ON CONFLICT (id) DO NOTHING;

-- Booking service pricing cache (for /bookings/pricing-view demos)
INSERT INTO flight_pricing_view (flight_id, price, departure_at, available_seats, updated_at)
SELECT id, price, departure_at, available_seats, NOW()
FROM flights
ON CONFLICT (flight_id) DO UPDATE SET
  price           = EXCLUDED.price,
  departure_at    = EXCLUDED.departure_at,
  available_seats = EXCLUDED.available_seats,
  updated_at      = NOW();

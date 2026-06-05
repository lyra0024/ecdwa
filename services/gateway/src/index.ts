import express, { Request, Response } from 'express';
import path from 'path';

const PORT = Number(process.env.PORT || 8080);
const publicDir = path.join(__dirname, '..', 'public');

const apiConfig = {
  booking: process.env.PUBLIC_BOOKING_URL || 'http://localhost:3001',
  flightOps: process.env.PUBLIC_FLIGHT_OPS_URL || 'http://localhost:3004',
  payment: process.env.PUBLIC_PAYMENT_URL || 'http://localhost:3005',
  checkIn: process.env.PUBLIC_CHECK_IN_URL || 'http://localhost:3002',
  baggage: process.env.PUBLIC_BAGGAGE_URL || 'http://localhost:3003',
};

const services = [
  { name: 'Flight Ops', port: 3004, base: apiConfig.flightOps, try: '/flights' },
  { name: 'Booking', port: 3001, base: apiConfig.booking, try: '/auth/token' },
  { name: 'Payment', port: 3005, base: apiConfig.payment, try: '/health' },
  { name: 'Check-in', port: 3002, base: apiConfig.checkIn, try: '/health' },
  { name: 'Baggage', port: 3003, base: apiConfig.baggage, try: '/health' },
];

const app = express();

app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'gateway', timestamp: new Date().toISOString() });
});

app.get('/config.json', (_req: Request, res: Response) => {
  const emailHints = {
    sesFromEmail: process.env.SES_FROM_EMAIL || 'devi.dissanyake@gmail.com',
    opsNotifyEmail: process.env.OPS_NOTIFY_EMAIL || 'devi.dissanyake@gmail.com',
    defaultPassengerEmail:
      process.env.DEFAULT_PASSENGER_EMAIL || 'devi0024@yahoo.com',
    sesPassengerRedirect:
      process.env.SES_PASSENGER_REDIRECT || 'devi0024@yahoo.com',
  };
  if (process.env.PUBLIC_API_BASE === 'same-origin') {
    res.json({ apiBase: 'same-origin', ...emailHints });
    return;
  }
  res.json({
    ...apiConfig,
    apiBase: process.env.PUBLIC_API_BASE || '',
    ...emailHints,
  });
});

app.get('/api/info', (_req: Request, res: Response) => {
  res.json({
    platform: 'AeroLink',
    mode: 'local',
    ui: '/',
    apis: apiConfig,
    services,
  });
});

app.use(express.static(publicDir));

app.listen(PORT, () => {
  console.log(`gateway UI at http://localhost:${PORT}`);
});

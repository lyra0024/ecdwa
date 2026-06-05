import { createService, startService, initXRay } from '@aerolink/shared';
import { bootstrap, registerRoutes } from './routes';
import { registerInternalRoutes } from './internalRoutes';
import { startLocalSyncWorker } from './syncWorker';

async function main(): Promise<void> {
  initXRay('booking-service');
  await bootstrap();
  startLocalSyncWorker();
  const config = {
    name: 'booking-service',
    port: Number(process.env.PORT || 3001),
    registerRoutes,
    afterRoutes: registerInternalRoutes,
    enableXRay: true,
    endpoints: [
      { method: 'POST', path: '/auth/token', description: 'Get JWT (local dev)' },
      { method: 'GET', path: '/events', auth: true, description: 'Event log (local EventBridge)' },
      { method: 'GET', path: '/bookings', auth: true },
      { method: 'POST', path: '/bookings', auth: true },
      { method: 'GET', path: '/bookings/:id', auth: true },
      { method: 'POST', path: '/bookings/:id/confirm', auth: true },
      { method: 'GET', path: '/flights/pricing-view', description: 'Synced schedule/pricing cache' },
      { method: 'GET', path: '/flights/:id/pricing-view' },
      { method: 'GET', path: '/observability/status', description: 'X-Ray / CW / OpenSearch demo status' },
    ],
  };
  const app = createService(config);
  startService(app, config);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

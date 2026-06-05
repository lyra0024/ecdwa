import { createService, startService } from '@aerolink/shared';
import { bootstrap, registerRoutes } from './routes';
import { registerInternalRoutes } from './internalRoutes';

async function main(): Promise<void> {
  await bootstrap();
  const config = {
    name: 'check-in-service',
    port: Number(process.env.PORT || 3002),
    registerRoutes,
    endpoints: [
      { method: 'POST', path: '/check-in/:bookingId', auth: true },
      {
        method: 'GET',
        path: '/check-in/:bookingId/baggage-status',
        description: 'Synced baggage status',
      },
    ],
  };
  const app = createService(config);
  registerInternalRoutes(app);
  startService(app, config);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

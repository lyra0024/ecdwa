import { createService, startService } from '@aerolink/shared';
import { bootstrap, registerRoutes } from './routes';

async function main(): Promise<void> {
  await bootstrap();
  const config = {
    name: 'flight-ops-service',
    port: Number(process.env.PORT || 3004),
    registerRoutes,
    endpoints: [
      { method: 'GET', path: '/flights', description: 'List flights (start here)' },
      { method: 'GET', path: '/flights/:id' },
      { method: 'GET', path: '/flights/:id/seats', description: 'Seat map' },
      { method: 'PATCH', path: '/flights/:id/seats/reserve', auth: true },
      { method: 'PATCH', path: '/flights/:id/pricing', auth: true },
      { method: 'PATCH', path: '/flights/:id/schedule', auth: true },
    ],
  };
  startService(createService(config), config);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

import { createService, startService } from '@aerolink/shared';
import { bootstrap, registerRoutes } from './routes';

async function main(): Promise<void> {
  await bootstrap();
  const config = {
    name: 'baggage-service',
    port: Number(process.env.PORT || 3003),
    registerRoutes,
    endpoints: [
      { method: 'POST', path: '/baggage', auth: true },
      { method: 'GET', path: '/baggage/:id', auth: true },
      { method: 'GET', path: '/baggage/tag/:tagNumber', auth: true },
      { method: 'PATCH', path: '/baggage/:id/status', auth: true },
    ],
  };
  startService(createService(config), config);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

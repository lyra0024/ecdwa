import { createService, startService } from '@aerolink/shared';
import { bootstrap, registerRoutes } from './routes';

async function main(): Promise<void> {
  await bootstrap();
  const config = {
    name: 'payment-service',
    port: Number(process.env.PORT || 3005),
    registerRoutes,
    endpoints: [
      { method: 'POST', path: '/payments', auth: true },
      { method: 'POST', path: '/payments/:id/confirm', auth: true },
      { method: 'GET', path: '/payments/:id', auth: true },
      { method: 'POST', path: '/webhooks/payment', description: 'Local mock webhook' },
    ],
  };
  startService(createService(config), config);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

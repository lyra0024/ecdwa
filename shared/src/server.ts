import express, { Express, Request, Response } from 'express';

export interface ApiEndpoint {
  method: string;
  path: string;
  description?: string;
  auth?: boolean;
}

export interface ServiceConfig {
  name: string;
  port: number;
  registerRoutes: (app: Express) => void;
  /** Called after registerRoutes, before X-Ray close segment. */
  afterRoutes?: (app: Express) => void;
  endpoints?: ApiEndpoint[];
  /** When XRAY_ENABLED=true, wrap requests in an X-Ray segment (booking demo). */
  enableXRay?: boolean;
}

export function createService(config: ServiceConfig): Express {
  const app = express();
  const useXRay =
    config.enableXRay === true && process.env.XRAY_ENABLED === 'true';

  if (useXRay) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const AWSXRayExpress = require('aws-xray-sdk-express') as typeof import('aws-xray-sdk-express');
    app.use(AWSXRayExpress.openSegment(config.name));
  }

  app.use((req, res, next) => {
    res.setHeader(
      'Access-Control-Allow-Origin',
      process.env.CORS_ORIGIN || 'http://localhost:8080',
    );
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization',
    );
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.use(express.json());

  app.get('/', (_req: Request, res: Response) => {
    res.json({
      service: config.name,
      message: 'AeroLink API — local mode (no AWS required)',
      health: '/health',
      hub: 'http://localhost:8080',
      endpoints: config.endpoints ?? [],
    });
  });

  app.get('/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: config.name,
      timestamp: new Date().toISOString(),
    });
  });

  config.registerRoutes(app);
  if (config.afterRoutes) {
    config.afterRoutes(app);
  }

  app.use(
    (
      err: Error,
      _req: Request,
      res: Response,
      _next: express.NextFunction,
    ) => {
      console.error(`[${config.name}]`, err);
      res.status(500).json({ error: err.message || 'Internal server error' });
    },
  );

  if (useXRay) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const AWSXRayExpress = require('aws-xray-sdk-express') as typeof import('aws-xray-sdk-express');
    app.use(AWSXRayExpress.closeSegment());
  }

  return app;
}

export function startService(app: Express, config: ServiceConfig): void {
  app.listen(config.port, () => {
    console.log(`${config.name} listening on port ${config.port}`);
  });
}

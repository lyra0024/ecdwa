import type { Express } from 'express';

let initialized = false;

/** Enable AWS X-Ray when XRAY_ENABLED=true (booking service on EKS). */
export function initXRay(serviceName: string): void {
  if (process.env.XRAY_ENABLED !== 'true' || initialized) {
    return;
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const AWSXRay = require('aws-xray-sdk') as typeof import('aws-xray-sdk');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const http = require('http') as typeof import('http');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const https = require('https') as typeof import('https');

  AWSXRay.captureHTTPsGlobal(http);
  AWSXRay.captureHTTPsGlobal(https);
  AWSXRay.setContextMissingStrategy('LOG_ERROR');
  console.log(
    JSON.stringify({
      level: 'info',
      component: 'xray',
      message: 'X-Ray enabled',
      service: serviceName,
      daemon: process.env.AWS_XRAY_DAEMON_ADDRESS || '127.0.0.1:2000',
    }),
  );
  initialized = true;
}

export function applyXRayMiddleware(app: Express, segmentName: string): void {
  if (process.env.XRAY_ENABLED !== 'true') {
    return;
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const AWSXRayExpress = require('aws-xray-sdk-express') as typeof import('aws-xray-sdk-express');
  app.use(AWSXRayExpress.openSegment(segmentName));
  app.use(AWSXRayExpress.closeSegment());
}

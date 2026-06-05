import { APIGatewayProxyWebsocketEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { createClient } from 'redis';

const CONNECTIONS_KEY = 'ws:connections';

async function withRedis<T>(fn: (client: ReturnType<typeof createClient>) => Promise<T>): Promise<T> {
  const host = process.env.REDIS_HOST;
  if (!host) {
    throw new Error('REDIS_HOST not set');
  }
  const client = createClient({ url: `redis://${host}:6379` });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.quit();
  }
}

export async function handler(
  event: APIGatewayProxyWebsocketEventV2,
): Promise<APIGatewayProxyResultV2> {
  const connectionId = event.requestContext.connectionId;
  const routeKey = event.requestContext.routeKey;

  if (routeKey === '$connect') {
    await withRedis((redis) => redis.sAdd(CONNECTIONS_KEY, connectionId));
    return { statusCode: 200, body: 'connected' };
  }

  if (routeKey === '$disconnect') {
    await withRedis((redis) => redis.sRem(CONNECTIONS_KEY, connectionId));
    return { statusCode: 200, body: 'disconnected' };
  }

  return { statusCode: 400, body: 'unknown route' };
}

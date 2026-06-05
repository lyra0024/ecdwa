import {
  ApiGatewayManagementApiClient,
  PostToConnectionCommand,
} from '@aws-sdk/client-apigatewaymanagementapi';
import { SNSClient, PublishCommand } from '@aws-sdk/client-sns';
import { EventBridgeEvent } from 'aws-lambda';
import { createClient } from 'redis';

const sns = new SNSClient({});

interface SeatDetail {
  flightId: string;
  availableSeats: number;
}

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

async function pushWebSocketUpdate(detail: SeatDetail): Promise<void> {
  const endpoint = process.env.WEBSOCKET_API_ENDPOINT;
  if (!endpoint) {
    console.warn('WEBSOCKET_API_ENDPOINT not set — skip push');
    return;
  }

  const api = new ApiGatewayManagementApiClient({ endpoint });
  const message = JSON.stringify({
    type: 'SeatAvailabilityChanged',
    ...detail,
    timestamp: new Date().toISOString(),
  });

  const connectionIds = await withRedis((redis) =>
    redis.sMembers(CONNECTIONS_KEY),
  );

  await Promise.all(
    connectionIds.map(async (connectionId) => {
      try {
        await api.send(
          new PostToConnectionCommand({
            ConnectionId: connectionId,
            Data: Buffer.from(message),
          }),
        );
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 410) {
          await withRedis((redis) => redis.sRem(CONNECTIONS_KEY, connectionId));
        } else {
          console.warn('PostToConnection failed', connectionId, err);
        }
      }
    }),
  );
}

export async function handler(
  event: EventBridgeEvent<'SeatAvailabilityChanged', SeatDetail>,
): Promise<{ ok: boolean }> {
  const detail = event.detail;
  const redisKey = `seat:${detail.flightId}`;

  await withRedis((redis) => redis.set(redisKey, String(detail.availableSeats)));
  console.log(`Redis updated ${redisKey}=${detail.availableSeats}`);

  const topicArn = process.env.SEAT_SNS_TOPIC_ARN;
  if (topicArn) {
    await sns.send(
      new PublishCommand({
        TopicArn: topicArn,
        Subject: 'SeatAvailabilityChanged',
        Message: JSON.stringify({
          type: 'SeatAvailabilityChanged',
          ...detail,
          processedAt: new Date().toISOString(),
        }),
      }),
    );
  }

  await pushWebSocketUpdate(detail);
  console.log('Seat availability published to SNS and WebSocket clients', detail);
  return { ok: true };
}

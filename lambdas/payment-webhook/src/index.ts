import {
  EventBridgeClient,
  PutEventsCommand,
} from '@aws-sdk/client-eventbridge';
import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';

const client = new EventBridgeClient({});

export async function handler(
  event: APIGatewayProxyEvent,
): Promise<APIGatewayProxyResult> {
  const body = event.body ? JSON.parse(event.body) : {};

  await client.send(
    new PutEventsCommand({
      Entries: [
        {
          Source: 'aerolink.payment.webhook',
          DetailType: 'PaymentSucceeded',
          Detail: JSON.stringify(body),
          EventBusName: process.env.EVENT_BUS_NAME || 'aerolink-events',
        },
      ],
    }),
  );

  return {
    statusCode: 200,
    body: JSON.stringify({ received: true, mode: 'mock-payment-webhook' }),
  };
}

import { DynamoDBClient, PutItemCommand } from '@aws-sdk/client-dynamodb';
import { SQSEvent } from 'aws-lambda';

const dynamodb = new DynamoDBClient({});

interface BaggageDetail {
  baggageId: string;
  bookingId: string;
  tagNumber: string;
  status: string;
}

function parseBaggageDetail(recordBody: string): BaggageDetail {
  const outer = JSON.parse(recordBody) as { Message?: string };
  const payload =
    typeof outer.Message === 'string' ? JSON.parse(outer.Message) : outer;
  return payload as BaggageDetail;
}

export async function handler(event: SQSEvent): Promise<{ ok: boolean }> {
  const tableName = process.env.BAGGAGE_EVENTS_TABLE;
  if (!tableName) {
    throw new Error('BAGGAGE_EVENTS_TABLE not set');
  }

  for (const record of event.Records) {
    const detail = parseBaggageDetail(record.body);
    const pk = `${detail.baggageId}:${Date.now()}`;

    await dynamodb.send(
      new PutItemCommand({
        TableName: tableName,
        Item: {
          pk: { S: pk },
          baggageId: { S: detail.baggageId },
          bookingId: { S: detail.bookingId },
          tagNumber: { S: detail.tagNumber },
          status: { S: detail.status },
          processedAt: { S: new Date().toISOString() },
        },
      }),
    );

    await syncToCheckIn(detail);
    console.log('BaggageStatusChanged processed from SQS', detail);
  }

  return { ok: true };
}

async function syncToCheckIn(detail: BaggageDetail): Promise<void> {
  const base = process.env.API_GATEWAY_URL || '';
  const key = process.env.INTERNAL_SYNC_KEY || '';
  if (!base || !key) {
    console.warn('API_GATEWAY_URL or INTERNAL_SYNC_KEY unset — skip check-in sync');
    return;
  }

  const url = `${base.replace(/\/$/, '')}/check-in/internal/baggage-status`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-aerolink-sync-key': key,
    },
    body: JSON.stringify(detail),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`check-in sync failed ${res.status}: ${text}`);
  }
}

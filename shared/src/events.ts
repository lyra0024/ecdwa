import {
  EventBridgeClient,
  PutEventsCommand,
} from '@aws-sdk/client-eventbridge';
import { AeroLinkEvent, EventType } from './types';
import { getPool, initEventLogTable } from './db';

export class EventPublisher {
  private source: string;
  private mode: string;
  private client: EventBridgeClient | null = null;

  constructor(source: string) {
    this.source = source;
    this.mode = process.env.EVENT_MODE || 'local';
    if (this.mode === 'aws') {
      this.client = new EventBridgeClient({
        region: process.env.AWS_REGION || 'ap-south-1',
      });
    }
  }

  /** Persist for Live Events UI (all modes). */
  private async persistEventLog(event: AeroLinkEvent): Promise<void> {
    await initEventLogTable();
    const db = getPool();
    await db.query(
      `INSERT INTO event_log (event_type, source, payload) VALUES ($1, $2, $3)`,
      [event.type, event.source, JSON.stringify(event)],
    );
  }

  async publish<T extends Record<string, unknown>>(
    type: EventType,
    data: T,
  ): Promise<AeroLinkEvent<T>> {
    const event: AeroLinkEvent<T> = {
      type,
      source: this.source,
      timestamp: new Date().toISOString(),
      data,
    };

    await this.persistEventLog(event);

    if (this.mode === 'aws' && this.client) {
      await this.client.send(
        new PutEventsCommand({
          Entries: [
            {
              Source: this.source,
              DetailType: type,
              Detail: JSON.stringify(data),
              EventBusName: process.env.EVENT_BUS_NAME || 'aerolink-events',
            },
          ],
        }),
      );
    } else {
      console.log(`[EVENT] ${type}`, JSON.stringify(data));
    }

    return event;
  }
}

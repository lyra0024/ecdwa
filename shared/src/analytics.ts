import {
  CloudWatchClient,
  PutMetricDataCommand,
} from '@aws-sdk/client-cloudwatch';

const METRIC_NAMESPACE = 'AeroLink/Booking';

function analyticsEnabled(): boolean {
  return process.env.EVENT_MODE === 'aws';
}

function logStructured(event: string, fields: Record<string, unknown>): void {
  console.log(JSON.stringify({ level: 'info', component: 'analytics', event, ...fields }));
}

/** CloudWatch custom metric — visible on dashboard widget AeroLink/Booking. */
export async function recordBookingCreatedMetric(): Promise<void> {
  if (!analyticsEnabled()) return;
  const region = process.env.AWS_REGION || 'ap-south-1';
  const client = new CloudWatchClient({ region });
  await client.send(
    new PutMetricDataCommand({
      Namespace: METRIC_NAMESPACE,
      MetricData: [
        {
          MetricName: 'BookingsCreated',
          Value: 1,
          Unit: 'Count',
        },
      ],
    }),
  );
  logStructured('CloudWatchMetric', { metric: 'BookingsCreated', namespace: METRIC_NAMESPACE });
}

/** Index booking event in OpenSearch (domain in us-east-1). */
export async function indexBookingEvent(doc: Record<string, unknown>): Promise<void> {
  const host = process.env.OPENSEARCH_ENDPOINT?.replace(/^https?:\/\//, '');
  if (!analyticsEnabled() || !host) return;

  const region = process.env.OPENSEARCH_REGION || 'us-east-1';
  const index = process.env.OPENSEARCH_INDEX || 'aerolink-events';

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Client } = require('@opensearch-project/opensearch') as {
      Client: new (opts: object) => {
        index: (p: object) => Promise<unknown>;
        cluster: { health: () => Promise<{ body: unknown }> };
      };
    };
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { AwsSigv4Signer } = require('@opensearch-project/opensearch/aws') as {
      AwsSigv4Signer: (opts: object) => object;
    };
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { defaultProvider } = require('@aws-sdk/credential-provider-node') as {
      defaultProvider: () => () => Promise<unknown>;
    };

    const client = new Client({
      ...AwsSigv4Signer({
        region,
        service: 'es',
        getCredentials: () => defaultProvider()(),
      }),
      node: `https://${host}`,
    });

    await client.index({
      index,
      body: { ...doc, '@timestamp': new Date().toISOString() },
    });
    logStructured('OpenSearchIndex', { index, host });
  } catch (err) {
    console.warn(
      JSON.stringify({
        level: 'warn',
        component: 'analytics',
        event: 'OpenSearchIndexFailed',
        error: err instanceof Error ? err.message : String(err),
      }),
    );
  }
}

export async function recordBookingAnalytics(payload: {
  bookingId: string;
  flightId: string;
  passengerEmail: string;
}): Promise<void> {
  if (!analyticsEnabled()) return;
  await Promise.allSettled([
    recordBookingCreatedMetric(),
    indexBookingEvent({
      type: 'BookingCreated',
      ...payload,
      service: 'booking',
    }),
  ]);
}

export async function getOpenSearchHealth(): Promise<{ ok: boolean; detail?: unknown }> {
  const host = process.env.OPENSEARCH_ENDPOINT?.replace(/^https?:\/\//, '');
  if (!host) return { ok: false, detail: 'OPENSEARCH_ENDPOINT not set' };
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Client } = require('@opensearch-project/opensearch') as {
      Client: new (opts: object) => {
        cluster: { health: () => Promise<{ body: unknown }> };
      };
    };
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { AwsSigv4Signer } = require('@opensearch-project/opensearch/aws') as {
      AwsSigv4Signer: (opts: object) => object;
    };
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { defaultProvider } = require('@aws-sdk/credential-provider-node') as {
      defaultProvider: () => () => Promise<unknown>;
    };
    const region = process.env.OPENSEARCH_REGION || 'us-east-1';
    const client = new Client({
      ...AwsSigv4Signer({
        region,
        service: 'es',
        getCredentials: () => defaultProvider()(),
      }),
      node: `https://${host}`,
    });
    const health = await client.cluster.health();
    return { ok: true, detail: health.body };
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : String(err) };
  }
}

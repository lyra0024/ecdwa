"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handler = handler;
const client_eventbridge_1 = require("@aws-sdk/client-eventbridge");
const client = new client_eventbridge_1.EventBridgeClient({});
async function handler(event) {
    const body = event.body ? JSON.parse(event.body) : {};
    await client.send(new client_eventbridge_1.PutEventsCommand({
        Entries: [
            {
                Source: 'aerolink.payment.webhook',
                DetailType: 'PaymentSucceeded',
                Detail: JSON.stringify(body),
                EventBusName: process.env.EVENT_BUS_NAME || 'aerolink-events',
            },
        ],
    }));
    return {
        statusCode: 200,
        body: JSON.stringify({ received: true, mode: 'mock-payment-webhook' }),
    };
}

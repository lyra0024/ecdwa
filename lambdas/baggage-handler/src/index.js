"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handler = handler;
const client_sns_1 = require("@aws-sdk/client-sns");
const sns = new client_sns_1.SNSClient({});
async function handler(event) {
    const topicArn = process.env.BAGGAGE_SNS_TOPIC_ARN;
    if (!topicArn) {
        throw new Error('BAGGAGE_SNS_TOPIC_ARN not set');
    }
    await sns.send(new client_sns_1.PublishCommand({
        TopicArn: topicArn,
        Subject: 'BaggageStatusChanged',
        Message: JSON.stringify({
            type: 'BaggageStatusChanged',
            ...event.detail,
            processedAt: new Date().toISOString(),
        }),
    }));
    console.log('Baggage event published to SNS', event.detail);
    return { ok: true };
}

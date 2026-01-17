import { Worker, Job, Queue } from 'bullmq';
import dotenv from 'dotenv';
import axios from 'axios';
import { query } from './db';
import crypto from 'crypto';

dotenv.config();

const redisOptions = {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379'),
};

const webhookQueue = new Queue('webhook-delivery', {
    connection: redisOptions,
    defaultJobOptions: {
        attempts: 5,
        backoff: {
            type: 'exponential',
            delay: 1000
        }
    }
});

const sendWebhook = async (payment_id: string, url: string, payload: any) => {
    try {
        // Generate HMAC Signature
        const signature = crypto
            .createHmac('sha256', 'super-secret-key')
            .update(JSON.stringify(payload))
            .digest('hex');

        console.log(`Sending webhook to ${url} for Payment ${payment_id}`);
        console.log(`Generated Signature: ${signature}`);
        const response = await axios.post(url, payload, {
            headers: {
                'Content-Type': 'application/json',
                'X-Signature': signature
            },
            timeout: 5000
        });

        // Log Success
        await query(
            'INSERT INTO webhooks_log (payment_id, url, status_code, response_body, attempt_number) VALUES ($1, $2, $3, $4, $5)',
            [payment_id, url, response.status, JSON.stringify(response.data), 1]
        );
        console.log(`Webhook sent successfully: ${response.status}`);

    } catch (err: any) {
        console.error(`Webhook failed for Payment ${payment_id}: ${err.message}`);

        const status = err.response ? err.response.status : 500;
        const body = err.response ? JSON.stringify(err.response.data) : err.message;

        await query(
            'INSERT INTO webhooks_log (payment_id, url, status_code, response_body, attempt_number) VALUES ($1, $2, $3, $4, $5)',
            [payment_id, url, status, body, 1]
        );
        throw err;
    }
};

// Worker 1: Payment Processing
const paymentWorker = new Worker('payment-processing', async (job: Job) => {
    console.log(`Processing payment job ${job.id}`);
    const { payment_id, amount, currency, callback_url } = job.data;

    // Simulate Bank Latency
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Random Success/Failure
    const isSuccess = Math.random() > 0.1;
    const newStatus = isSuccess ? 'success' : 'failed'; // 'success' matches dashboard check (green)

    try {
        // Update DB
        await query('UPDATE payments SET status = $1, updated_at = NOW() WHERE payment_id = $2', [newStatus, payment_id]);
        console.log(`Payment ${payment_id} updated to ${newStatus}`);

        // Queue Webhook
        const webhookPayload = {
            event: 'payment_update',
            payment_id,
            status: newStatus,
            amount,
            currency,
            timestamp: new Date().toISOString()
        };

        await webhookQueue.add('send-webhook', {
            payment_id,
            callback_url,
            payload: webhookPayload
        });
        console.log(`Webhook job added for Payment ${payment_id}`);

        return { status: newStatus };
    } catch (err) {
        console.error(err);
        throw err;
    }

}, { connection: redisOptions });

// Worker 2: Webhook Delivery
const webhookWorker = new Worker('webhook-delivery', async (job: Job) => {
    const { payment_id, callback_url, payload } = job.data;
    await sendWebhook(payment_id, callback_url, payload);
}, { connection: redisOptions });

// Loggers
webhookWorker.on('failed', (job, err) => {
    console.log(`Webhook job ${job?.id} failed: ${err.message}`);
});
paymentWorker.on('completed', job => {
    console.log(`Payment job ${job.id} completed!`);
});
paymentWorker.on('failed', (job, err) => {
    console.log(`Payment job ${job?.id} failed with ${err.message}`);
});

console.log('Workers started...');

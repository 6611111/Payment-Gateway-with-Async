import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { Queue } from 'bullmq';
import { query } from './db';
import os from 'os';
import crypto from 'crypto';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const port = process.env.PORT || 8000;
const redisOptions = {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379'),
};

const paymentQueue = new Queue('payment-processing', { connection: redisOptions });

// Middleware to log requests
app.use((req, res, next) => {
    console.log(`${req.method} ${req.url}`);
    next();
});

// Idempotency Middleware
const idempotencyMiddleware = async (req: Request, res: Response, next: Function) => {
    const key = req.headers['idempotency-key'] as string;
    if (!key) return next();

    try {
        const existing = await query('SELECT response_body, status_code FROM idempotency_keys WHERE key = $1', [key]);
        if (existing.rows.length > 0) {
            console.log(`Idempotency hit for key: ${key}`);
            const { response_body, status_code } = existing.rows[0];
            return res.status(status_code).json(response_body);
        }
        (req as any).idempotencyKey = key;
        next();
    } catch (err) {
        console.error('Idempotency error:', err);
        next();
    }
};

const saveIdempotency = async (key: string, statusCode: number, body: any) => {
    if (!key) return;
    try {
        await query(
            'INSERT INTO idempotency_keys (key, response_body, status_code) VALUES ($1, $2, $3) ON CONFLICT (key) DO NOTHING',
            [key, body, statusCode]
        );
    } catch (err) {
        console.error('Failed to save idempotency key:', err);
    }
};

// Health Check
app.get('/health', (req, res) => {
    res.json({ status: 'ok', hostname: os.hostname() });
});

// 1. Create Payment (Async)
app.post('/api/payments', idempotencyMiddleware, async (req: Request, res: Response) => {
    const { amount, currency, order_id, customer, callback_url } = req.body;
    const idempotencyKey = (req as any).idempotencyKey;

    if (!amount || !currency || !order_id || !callback_url) {
        return res.status(400).json({ error: 'Missing required fields' });
    }

    try {
        // Generate payment_id with 'pay_' prefix as per spec example
        const payment_id = `pay_${crypto.randomUUID().split('-')[0]}${crypto.randomUUID().split('-')[1]}`;
        const created_at = new Date().toISOString();

        // 1. Insert into DB (Pending)
        await query(
            `INSERT INTO payments (payment_id, amount, currency, order_id, customer, callback_url, status, created_at) 
             VALUES ($1, $2, $3, $4, $5, $6, 'processing', $7)`,
            [payment_id, amount, currency, order_id, JSON.stringify(customer), callback_url, created_at]
        );

        // 2. Add to Job Queue
        const job = await paymentQueue.add('process-payment', {
            payment_id,
            amount,
            currency,
            order_id,
            customer,
            callback_url
        });

        const responseBody = {
            payment_id,
            status: 'processing',
            job_id: job.id,
            created_at
        };

        if (idempotencyKey) {
            await saveIdempotency(idempotencyKey, 202, responseBody);
        }

        res.status(202).json(responseBody);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// 2. Job Status
app.get('/api/jobs/:job_id', async (req, res) => {
    const { job_id } = req.params;
    try {
        const job = await paymentQueue.getJob(job_id);
        if (!job) {
            return res.status(404).json({ error: 'Job not found' });
        }

        const state = await job.getState();
        const payment_status = job.returnvalue ? job.returnvalue.status : 'processing';

        res.json({
            job_id,
            status: state, // completed, failed, etc.
            payment_status
        });
    } catch (err) {
        res.status(500).json({ error: 'Error fetching job status' });
    }
});

// 4. Refund Payment
app.post('/api/refunds', async (req, res) => {
    const { payment_id, amount, reason } = req.body;

    if (!payment_id || !amount) {
        return res.status(400).json({ error: 'Missing required fields' });
    }

    try {
        const refund_id = `ref_${crypto.randomUUID().split('-')[0]}`;

        await query(
            `INSERT INTO refunds (refund_id, payment_id, amount, reason, status)
             VALUES ($1, $2, $3, $4, 'processing')`,
            [refund_id, payment_id, amount, reason]
        );

        // Realistically, here we would process logic or add to a refund queue
        // For strict output compliance:
        res.json({
            refund_id,
            status: 'processing'
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// 5. Get Payment Details
app.get('/api/payments/:payment_id', async (req, res) => {
    const { payment_id } = req.params;
    try {
        const paymentRes = await query('SELECT * FROM payments WHERE payment_id = $1', [payment_id]);
        if (paymentRes.rows.length === 0) {
            return res.status(404).json({ error: 'Payment not found' });
        }
        const payment = paymentRes.rows[0];

        const refundsRes = await query('SELECT refund_id, amount, status FROM refunds WHERE payment_id = $1', [payment_id]);
        const refunds = refundsRes.rows.map(r => ({
            refund_id: r.refund_id,
            amount: parseFloat(r.amount), // ensure number
            status: r.status
        }));

        res.json({
            payment_id: payment.payment_id,
            order_id: payment.order_id,
            amount: parseFloat(payment.amount),
            currency: payment.currency,
            status: payment.status,
            refunds
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// List Payments (for Dashboard - keeping compatibility)
app.get('/api/payments', async (req, res) => {
    try {
        const result = await query('SELECT * FROM payments ORDER BY created_at DESC LIMIT 100');
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Webhook Logs (for Dashboard)
app.get('/api/webhooks/logs', async (req, res) => {
    try {
        const result = await query('SELECT * FROM webhooks_log ORDER BY created_at DESC LIMIT 50');
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Mock Merchant Webhook Endpoint (For Testing)
const webhookAttempts = new Map<string, number>();

app.post('/api/mock-merchant/webhook', (req, res) => {
    console.log('Mock Merchant received webhook:', req.body);

    // 1. Verify Signature
    const signature = req.get('X-Signature');
    if (!signature) {
        console.error('Missing X-Signature');
        console.error('Headers received:', JSON.stringify(req.headers, null, 2));
        return res.status(401).json({ error: 'Missing Signature' });
    }

    const payload = JSON.stringify(req.body);
    const expectedSignature = crypto
        .createHmac('sha256', 'super-secret-key')
        .update(payload)
        .digest('hex');

    if (signature !== expectedSignature) {
        console.error('Invalid Signature', { received: signature, expected: expectedSignature });
        return res.status(403).json({ error: 'Invalid Signature' });
    }

    // 2. Simulate Failure / Retry Logic
    // Use payment_id to track attempts
    const paymentId = req.body.payment_id;
    const attempts = webhookAttempts.get(paymentId) || 0;
    webhookAttempts.set(paymentId, attempts + 1);

    console.log(`Webhook attempt ${attempts + 1} for ${paymentId}`);

    // Fail first 2 attempts (Simulate 500)
    if (attempts < 2) {
        return res.status(500).json({ error: 'Simulated Internal Server Error' });
    }

    // Succeed on 3rd attempt
    return res.status(200).json({ status: 'received' });
});

app.listen(port, () => {
    console.log(`Server running on port ${port}`);
});

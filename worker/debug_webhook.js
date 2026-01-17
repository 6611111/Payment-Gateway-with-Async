const axios = require('axios');
const crypto = require('crypto');

const sendWebhook = async (payment_id, url, payload) => {
    try {
        // Generate HMAC Signature
        const signature = crypto
            .createHmac('sha256', 'super-secret-key')
            .update(JSON.stringify(payload))
            .digest('hex');

        console.log(`Sending webhook to ${url} for Payment ${payment_id}`);
        console.log(`Generated Signature: ${signature}`);

        // Log the config we are about to pass
        const config = {
            headers: {
                'Content-Type': 'application/json',
                'X-Signature': signature
            },
            timeout: 5000
        };
        console.log('Axios Config:', config);

        const response = await axios.post(url, payload, config);

        console.log(`Webhook sent successfully: ${response.status}`);

    } catch (err) {
        console.error(`Webhook failed for Payment ${payment_id}: ${err.message}`);
        if (err.response) {
            console.error('Status:', err.response.status);
            console.error('Data:', err.response.data);
        }
    }
};

const payload = {
    event: 'payment_update',
    payment_id: 'debug_direct_1',
    status: 'success',
    amount: 100,
    currency: 'USD',
    timestamp: new Date().toISOString()
};

sendWebhook('debug_direct_1', 'http://localhost:8000/api/mock-merchant/webhook', payload);

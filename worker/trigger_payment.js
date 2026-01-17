const axios = require('axios');

async function run() {
    try {
        const res = await axios.post('http://localhost:8000/api/payments', {
            amount: 100,
            currency: 'USD',
            order_id: 'debug_test_' + Date.now(),
            customer: { email: 'debug@example.com' },
            callback_url: 'http://api:8000/api/mock-merchant/webhook'
        });
        console.log('Payment created:', res.data);
    } catch (err) {
        console.error('Error:', err.message);
        if (err.response) console.error(err.response.data);
    }
}

run();

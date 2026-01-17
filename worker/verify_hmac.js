const axios = require('axios');
const crypto = require('crypto');

async function testHMAC() {
    const url = 'http://localhost:8000/api/mock-merchant/webhook';
    const payload = { test: 'data_' + Date.now() }; // Unique payload

    console.log('--- HMAC Verification Test ---');

    // 1. Missing Signature
    try {
        await axios.post(url, payload);
        console.log('Missing Signature: FAIL (Unexpected 200/500)');
    } catch (err) {
        if (err.response && err.response.status === 401) {
            console.log('Missing Signature: PASS (Received 401)');
        } else {
            console.log(`Missing Signature: FAIL (Received ${err.response ? err.response.status : err.message})`);
        }
    }

    // 2. Invalid Signature
    try {
        await axios.post(url, payload, { headers: { 'X-Signature': 'invalid_signature_hex' } });
        console.log('Invalid Signature: FAIL (Unexpected 200/500)');
    } catch (err) {
        if (err.response && err.response.status === 403) {
            console.log('Invalid Signature: PASS (Received 403)');
        } else {
            console.log(`Invalid Signature: FAIL (Received ${err.response ? err.response.status : err.message})`);
        }
    }

    // 3. Valid Signature
    const signature = crypto.createHmac('sha256', 'super-secret-key').update(JSON.stringify(payload)).digest('hex');
    try {
        const res = await axios.post(url, payload, { headers: { 'X-Signature': signature } });
        console.log(`Valid Signature: PASS (Received ${res.status})`);
    } catch (err) {
        if (err.response && err.response.status === 500) {
            // 500 is allowed because of the simulated failure logic, but it proves it passed the 401/403 checks
            console.log('Valid Signature: PASS (Received 500 - Simulated Failure)');
        } else {
            console.log(`Valid Signature: FAIL (Received ${err.response ? err.response.status : err.message})`);
        }
    }
}

testHMAC();

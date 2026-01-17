# Payment Gateway with Async Processing

## Setup
1. Ensure Docker Desktop is running.
2. Run `docker-compose up -d --build`.
3. Dashboard is available at `http://localhost:3000`.
4. API is available at `http://localhost:8000`.

## Services
- **API**: Node.js/Express service handling payment requests and status checks.
- **Worker**: Service simulating bank processing and handling webhooks.
- **Dashboard**: React frontend for viewing transactions and webhooks.
- **Postgres**: Main database.
- **Redis**: Queue backend (BullMQ).

## API Documentation
- `POST /api/payments`: Create a payment (async).
  - Body: `{ amount, currency, order_id, customer, callback_url }`
  - Header: `Idempotency-Key: <unique-string>`
- `GET /api/jobs/:job_id`: Check job status.
- `GET /api/payments/:payment_id`: Get payment details.
- `POST /api/refunds`: Create a refund.

## Environment Variables

### Server
- `PORT`: API Port (default: 8000)
- `DATABASE_URL`: Postgres Connection String
- `REDIS_HOST`: Redis Host
- `REDIS_PORT`: Redis Port

### Worker
- `DATABASE_URL`: Postgres Connection String
- `REDIS_HOST`: Redis Host
- `REDIS_PORT`: Redis Port

### Dashboard
- `VITE_API_URL`: Backend API URL (default: http://localhost:8000)

## Webhook Integration
The gateway sends webhooks to the `callback_url` provided in the payment request.

- **Event**: `payment.success` or `payment.failed`
- **Security**: Verify `X-Signature` header using HMAC-SHA256 with the secret key `super-secret-key`.

Example Verification (Node.js):
```javascript
const signature = crypto
  .createHmac('sha256', 'super-secret-key')
  .update(JSON.stringify(req.body))
  .digest('hex');

if (req.headers['x-signature'] === signature) {
  // Verified
}
```

## SDK Integration
Include the SDK script:
```html
<script src="http://localhost:8080/sdk.js"></script>
```

Initialize and Pay:
```javascript
const gateway = new PartnrGateway({ 
    apiUrl: 'http://localhost:8000' 
});

gateway.createPayment({
    amount: 150000,
    currency: 'INR',
    orderId: 'ORDER_123',
    customer: {
        name: 'Anusha',
        email: 'anusha@example.com'
    },
    callbackUrl: 'https://merchant.com/webhook'
})
.then(data => console.log('Payment Initiated:', data))
.catch(err => console.error('Error:', err));
```

## Testing
Run `npm test` in respective directories.

(function (window) {
    class PartnrGateway {
        constructor(config) {
            this.merchantId = config.merchantId;
            this.apiUrl = config.apiUrl || 'http://localhost:8000';
        }

        async createPayment(options) {
            const idempotencyKey = crypto.randomUUID();
            try {
                // Input: { amount, currency, orderId, ... } -> Mapped to API body: { amount, currency, order_id, ... }
                const body = {
                    amount: options.amount,
                    currency: options.currency,
                    order_id: options.orderId,
                    customer: options.customer || {},
                    callback_url: options.callbackUrl // passed in options commonly
                };

                const response = await fetch(`${this.apiUrl}/api/payments`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Idempotency-Key': idempotencyKey
                    },
                    body: JSON.stringify(body)
                });

                const data = await response.json();
                console.log('Payment initiated:', data);
                // Output: { paymentId, status } (Mapped from API: payment_id -> paymentId)
                return {
                    paymentId: data.payment_id,
                    status: data.status,
                    jobId: data.job_id
                };
            } catch (err) {
                console.error('Payment failed:', err);
                throw err;
            }
        }
    }

    window.PartnrGateway = PartnrGateway;
})(window);

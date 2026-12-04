import express from 'express';
import { query, transaction } from '../db/index.js';
import { asyncRoute } from '../middleware/asyncRoute.js';
import { activateSubscriptionPayment } from '../services/subscriptionService.js';
import { verifyHmac } from '../utils/validation.js';

export function registerWebhookRoutes(app) {
  // Raw body middleware must be registered before express.json()
  app.post(
    '/api/webhooks/razorpay',
    express.raw({ type: 'application/json', limit: '1mb' }),
    asyncRoute(async (req, res) => {
      const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
      const signature = req.headers['x-razorpay-signature'];

      if (!secret) {
        return res.status(503).json({
          error: 'Webhook secret is not configured'
        });
      }

      if (!verifyHmac(req.body, signature, secret)) {
        return res.status(400).json({
          error: 'Invalid webhook signature'
        });
      }

      const event = JSON.parse(req.body.toString('utf8'));
      const payment = event.payload?.payment?.entity;

      if (
        event.event !== 'payment.captured' ||
        !payment?.order_id ||
        payment.status !== 'captured'
      ) {
        return res.json({ received: true, ignored: true });
      }

      // Subscription payment - shared activation logic
      const subscriptionResult = await transaction(client =>
        activateSubscriptionPayment(client, payment.order_id, payment)
      );

      if (subscriptionResult) {
        return res.json({
          received: true,
          type: 'subscription',
          alreadyProcessed: Boolean(subscriptionResult.alreadyProcessed)
        });
      }

      // Customer booking payment
      const bookingResult = await query(
        `SELECT id, booking_fee, payment_status
         FROM bookings
         WHERE razorpay_order_id = $1`,
        [payment.order_id]
      );

      if (bookingResult.rowCount) {
        const booking = bookingResult.rows[0];
        const expectedAmount = Math.round(Number(booking.booking_fee) * 100);

        if (
          Number(payment.amount) !== expectedAmount ||
          payment.currency !== 'INR'
        ) {
          throw new Error('Booking webhook amount mismatch');
        }

        await query(
          `UPDATE bookings
           SET payment_status = 'paid',
               payment_method = 'razorpay',
               razorpay_payment_id = $2,
               updated_at = NOW()
           WHERE id = $1
             AND payment_status <> 'paid'`,
          [booking.id, payment.id]
        );
      }

      res.json({ received: true });
    })
  );
}

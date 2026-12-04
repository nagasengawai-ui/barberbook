import crypto from 'node:crypto';
import { razorpay } from '../../config/razorpay.js';
import { query, transaction } from '../../db/index.js';
import { asyncRoute, httpError } from '../../middleware/asyncRoute.js';
import { authenticate, checkTenant, requireTenant } from '../../middleware/auth.js';
import { paymentLimiter } from '../../middleware/rateLimiters.js';
import { activateSubscriptionPayment, checkSubscription } from '../../services/subscriptionService.js';

export function registerSubscriptionRoutes(app) {
  app.get('/api/subscription', authenticate, requireTenant, asyncRoute(async (req, res) => {
    const subscription = await checkSubscription(req.auth.tenantId);
    res.json(subscription);
  }));

  app.post(
    '/api/subscription/create-order',
    authenticate,
    requireTenant,
    checkTenant,
    paymentLimiter,
    asyncRoute(async (req, res) => {
      if (!razorpay) {
        return res.status(503).json({
          error: 'Subscription payments are not configured'
        });
      }

      const planResult = await query(
        `SELECT id, name, price_paise, duration_days
         FROM plans
         WHERE id = $1 AND active = TRUE`,
        [req.body.planId]
      );

      if (!planResult.rowCount) {
        return res.status(404).json({ error: 'Plan not found' });
      }

      const plan = planResult.rows[0];

      if (!Number.isInteger(Number(plan.price_paise)) || Number(plan.price_paise) < 100) {
        return res.status(400).json({ error: 'Invalid subscription price' });
      }

      const order = await razorpay.orders.create({
        amount: Number(plan.price_paise),
        currency: 'INR',
        receipt: `bb_${crypto.randomUUID().replaceAll('-', '').slice(0, 20)}`,
        notes: {
          tenant_id: req.auth.tenantId,
          plan_id: plan.id,
          purpose: 'barberbook_subscription'
        }
      });

      await query(
        `INSERT INTO subscriptions
         (tenant_id, plan_id, status, razorpay_order_id)
         VALUES ($1, $2, 'pending', $3)`,
        [req.auth.tenantId, plan.id, order.id]
      );

      res.json({
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        keyId: process.env.RAZORPAY_KEY_ID
      });
    })
  );

  app.post(
    '/api/subscription/verify',
    authenticate,
    requireTenant,
    checkTenant,
    paymentLimiter,
    asyncRoute(async (req, res) => {
      if (!razorpay) {
        return res.status(503).json({
          error: 'Subscription payments are not configured'
        });
      }

      const {
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature
      } = req.body;

      if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
        return res.status(400).json({
          error: 'Payment verification details missing'
        });
      }

      const expected = crypto
        .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
        .update(`${razorpay_order_id}|${razorpay_payment_id}`)
        .digest('hex');

      const a = Buffer.from(expected);
      const b = Buffer.from(razorpay_signature);

      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return res.status(400).json({
          error: 'Invalid payment signature'
        });
      }

      const payment = await razorpay.payments.fetch(razorpay_payment_id);

      if (
        payment.order_id !== razorpay_order_id ||
        payment.status !== 'captured' ||
        payment.currency !== 'INR'
      ) {
        return res.status(400).json({
          error: 'Payment not captured or order mismatch'
        });
      }

      const activated = await transaction(async client => {
        const result = await activateSubscriptionPayment(
          client,
          razorpay_order_id,
          payment,
          req.auth.tenantId
        );

        if (!result) {
          throw httpError(404, 'Subscription order not found');
        }

        return result;
      });

      res.json({
        success: true,
        subscription: activated
      });
    })
  );
}

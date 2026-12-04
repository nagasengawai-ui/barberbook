import { query } from '../db/index.js';

export async function checkSubscription(tenantId) {
  const result = await query(
    `SELECT s.id, s.status, s.start_at, s.end_at, s.is_trial,
            p.name AS plan_name
     FROM subscriptions s
     JOIN plans p ON p.id = s.plan_id
     WHERE s.tenant_id = $1
     ORDER BY
       CASE
         WHEN s.status = 'active'
          AND s.start_at <= NOW()
          AND s.end_at > NOW()
         THEN 0
         ELSE 1
       END,
       s.created_at DESC
     LIMIT 1`,
    [tenantId]
  );

  if (!result.rowCount) {
    return { active: false, status: 'none' };
  }

  const sub = result.rows[0];
  const now = Date.now();
  const start = sub.start_at ? new Date(sub.start_at).getTime() : null;
  const end = sub.end_at ? new Date(sub.end_at).getTime() : null;

  const active =
    sub.status === 'active' &&
    start !== null &&
    end !== null &&
    start <= now &&
    end > now;

  return {
    active,
    status: sub.status,
    startAt: sub.start_at,
    endAt: sub.end_at,
    plan: sub.plan_name,
    isTrial: Boolean(sub.is_trial)
  };
}

export async function activateSubscriptionPayment(
  client,
  orderId,
  payment,
  tenantId = null
) {
  // Find tenant first without locking subscription row.
  const lookup = await client.query(
    `SELECT tenant_id
     FROM subscriptions
     WHERE razorpay_order_id = $1
       AND ($2::uuid IS NULL OR tenant_id = $2)
     LIMIT 1`,
    [orderId, tenantId]
  );

  if (!lookup.rowCount) return null;

  const shopId = lookup.rows[0].tenant_id;

  // Serialize all subscription activations for this shop.
  await client.query(
    `SELECT pg_advisory_xact_lock(hashtext($1)::bigint)`,
    [String(shopId)]
  );

  // Lock the target subscription after acquiring shop lock.
  const result = await client.query(
    `SELECT s.id, s.tenant_id, s.plan_id, s.status,
            s.start_at, s.end_at, s.razorpay_payment_id,
            p.price_paise, p.duration_days
     FROM subscriptions s
     JOIN plans p ON p.id = s.plan_id
     WHERE s.razorpay_order_id = $1
       AND s.tenant_id = $2
     FOR UPDATE`,
    [orderId, shopId]
  );

  if (!result.rowCount) return null;

  const sub = result.rows[0];

  if (
    Number(payment.amount) !== Number(sub.price_paise) ||
    payment.currency !== 'INR'
  ) {
    throw new Error('Subscription payment amount or currency mismatch');
  }

  // Same payment received again: do not extend subscription again.
  if (sub.razorpay_payment_id) {
    if (sub.razorpay_payment_id === payment.id) {
      return {
        id: sub.id,
        status: sub.status,
        start_at: sub.start_at,
        end_at: sub.end_at,
        alreadyProcessed: true
      };
    }

    throw new Error('Subscription already linked to another payment');
  }

  if (sub.status !== 'pending') {
    throw new Error('Subscription is not pending');
  }

  // Preserve the latest currently valid subscription expiry.
  const current = await client.query(
    `SELECT end_at
     FROM subscriptions
     WHERE tenant_id = $1
       AND status = 'active'
       AND end_at > NOW()
     ORDER BY end_at DESC
     LIMIT 1
     FOR UPDATE`,
    [shopId]
  );

  const now = new Date();
  const existingEnd = current.rowCount ? new Date(current.rows[0].end_at) : now;
  const start = existingEnd.getTime() > now.getTime() ? existingEnd : now;
  const durationDays = Number(sub.duration_days);

  if (!Number.isInteger(durationDays) || durationDays <= 0) {
    throw new Error('Invalid subscription plan duration');
  }

  const end = new Date(start.getTime() + durationDays * 86400000);

  const updated = await client.query(
    `UPDATE subscriptions
     SET status = 'active',
         start_at = $2,
         end_at = $3,
         is_trial = FALSE,
         razorpay_payment_id = $4
     WHERE id = $1
       AND status = 'pending'
       AND razorpay_payment_id IS NULL
     RETURNING id, status, start_at, end_at`,
    [sub.id, start, end, payment.id]
  );

  if (!updated.rowCount) {
    throw new Error('Subscription activation could not be completed');
  }

  return updated.rows[0];
}

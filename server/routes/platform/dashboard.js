import { query } from '../../db/index.js';
import { asyncRoute } from '../../middleware/asyncRoute.js';
import { authenticate, requirePlatformAdmin } from '../../middleware/auth.js';

export function registerPlatformDashboardRoutes(app) {
  const guard = [authenticate, requirePlatformAdmin];

  app.get('/api/platform/dashboard', ...guard, asyncRoute(async (req, res) => {
    const result = await query(`
      SELECT
        (SELECT COUNT(*)::int FROM tenants) AS total_shops,
        (SELECT COUNT(*)::int FROM tenants WHERE status = 'active') AS active_shops,
        (SELECT COUNT(*)::int FROM tenants WHERE status = 'suspended') AS suspended_shops,
        (SELECT COUNT(*)::int FROM subscriptions WHERE status = 'active' AND end_at > NOW()) AS active_subscriptions,
        (SELECT COUNT(*)::int FROM subscriptions WHERE status = 'pending') AS pending_subscriptions,
        (SELECT COALESCE(SUM(p.price_paise), 0)
         FROM subscriptions s
         JOIN plans p ON p.id = s.plan_id
         WHERE s.status = 'active' AND s.end_at > NOW()) AS active_plan_value_paise
    `);

    res.json({
      platform: 'Kasturag Tech',
      stats: result.rows[0]
    });
  }));

  app.get('/api/platform/shops', ...guard, asyncRoute(async (req, res) => {
    const search = String(req.query.search || '').trim().slice(0, 100);
    const status = String(req.query.status || '').trim();
    const allowedStatuses = ['active', 'pending', 'suspended'];

    if (status && !allowedStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid shop status filter' });
    }

    const result = await query(
      `SELECT
        t.id, t.name, t.slug, t.email, t.phone, t.status, t.created_at,
        u.name AS owner_name, u.email AS owner_email,
        latest.status AS subscription_status,
        latest.start_at AS subscription_start,
        latest.end_at AS subscription_end,
        p.name AS plan_name, p.price_paise AS plan_price_paise
       FROM tenants t
       LEFT JOIN LATERAL (
         SELECT s.plan_id, s.status, s.start_at, s.end_at
         FROM subscriptions s
         WHERE s.tenant_id = t.id
         ORDER BY s.created_at DESC
         LIMIT 1
       ) latest ON TRUE
       LEFT JOIN plans p ON p.id = latest.plan_id
       LEFT JOIN LATERAL (
         SELECT name, email
         FROM users
         WHERE tenant_id = t.id AND role = 'owner'
         ORDER BY created_at ASC
         LIMIT 1
       ) u ON TRUE
       WHERE
         ($1 = '' OR
          t.name ILIKE '%' || $1 || '%' OR
          t.slug ILIKE '%' || $1 || '%' OR
          t.email ILIKE '%' || $1 || '%' OR
          u.email ILIKE '%' || $1 || '%')
         AND ($2 = '' OR t.status = $2)
       ORDER BY t.created_at DESC
       LIMIT 200`,
      [search, status]
    );

    res.json({
      count: result.rowCount,
      shops: result.rows
    });
  }));

  app.patch('/api/platform/shops/:id/status', ...guard, asyncRoute(async (req, res) => {
    const { status } = req.body;

    if (!['active', 'suspended', 'pending'].includes(status)) {
      return res.status(400).json({ error: 'Invalid shop status' });
    }

    const result = await query(
      `UPDATE tenants
       SET status = $2, updated_at = NOW()
       WHERE id = $1
       RETURNING id, name, slug, status`,
      [req.params.id, status]
    );

    if (!result.rowCount) {
      return res.status(404).json({ error: 'Shop not found' });
    }

    res.json({
      success: true,
      message: `Shop status changed to ${status}`,
      shop: result.rows[0]
    });
  }));

  app.get('/api/platform/subscriptions', ...guard, asyncRoute(async (req, res) => {
    const result = await query(
      `SELECT
        s.id, s.tenant_id,
        t.name AS shop_name, t.slug AS shop_slug, t.email AS shop_email,
        s.plan_id, p.name AS plan_name, p.price_paise, p.duration_days,
        s.status, s.start_at, s.end_at,
        s.razorpay_order_id, s.razorpay_payment_id, s.created_at
       FROM subscriptions s
       JOIN tenants t ON t.id = s.tenant_id
       JOIN plans p ON p.id = s.plan_id
       ORDER BY s.created_at DESC
       LIMIT 300`
    );

    res.json({
      count: result.rowCount,
      subscriptions: result.rows
    });
  }));

  app.get('/api/platform/shops/:id', ...guard, asyncRoute(async (req, res) => {
    const shopResult = await query(
      `SELECT t.*,
        u.name AS owner_name,
        u.email AS owner_email,
        u.phone AS owner_phone
       FROM tenants t
       LEFT JOIN LATERAL (
         SELECT name, email, phone
         FROM users
         WHERE tenant_id = t.id AND role = 'owner'
         ORDER BY created_at ASC
         LIMIT 1
       ) u ON TRUE
       WHERE t.id = $1`,
      [req.params.id]
    );

    if (!shopResult.rowCount) {
      return res.status(404).json({ error: 'Shop not found' });
    }

    const [subscriptionResult, bookingResult] = await Promise.all([
      query(
        `SELECT s.*, p.name AS plan_name, p.price_paise
         FROM subscriptions s
         JOIN plans p ON p.id = s.plan_id
         WHERE s.tenant_id = $1
         ORDER BY s.created_at DESC`,
        [req.params.id]
      ),
      query(
        `SELECT
          COUNT(*)::int AS total_bookings,
          COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_bookings,
          COUNT(*) FILTER (WHERE status = 'pending')::int AS pending_bookings
         FROM bookings
         WHERE tenant_id = $1`,
        [req.params.id]
      )
    ]);

    res.json({
      shop: shopResult.rows[0],
      subscriptions: subscriptionResult.rows,
      bookingStats: bookingResult.rows[0]
    });
  }));

  app.get('/api/platform/analytics', ...guard, asyncRoute(async (req, res) => {
    const summary = await query(`
      SELECT
        COUNT(*)::int AS total_paid_subscriptions,
        COALESCE(SUM(p.price_paise), 0) AS total_revenue_paise,
        COALESCE(
          SUM(p.price_paise) FILTER (
            WHERE s.created_at >= date_trunc('month', NOW())
          ), 0
        ) AS current_month_revenue_paise
      FROM subscriptions s
      JOIN plans p ON p.id = s.plan_id
      WHERE s.razorpay_payment_id IS NOT NULL
    `);

    const monthly = await query(`
      SELECT
        TO_CHAR(date_trunc('month', s.created_at), 'Mon YYYY') AS month,
        COALESCE(SUM(p.price_paise), 0) AS revenue_paise,
        COUNT(*)::int AS payments
      FROM subscriptions s
      JOIN plans p ON p.id = s.plan_id
      WHERE s.razorpay_payment_id IS NOT NULL
        AND s.created_at >= NOW() - INTERVAL '6 months'
      GROUP BY date_trunc('month', s.created_at)
      ORDER BY date_trunc('month', s.created_at)
    `);

    res.json({
      summary: summary.rows[0],
      monthly: monthly.rows
    });
  }));

  app.get('/api/platform/payments', ...guard, asyncRoute(async (req, res) => {
    const result = await query(`
      SELECT
        s.id,
        t.name AS shop_name,
        t.slug AS shop_slug,
        p.name AS plan_name,
        p.price_paise,
        s.razorpay_order_id,
        s.razorpay_payment_id,
        s.created_at AS paid_at,
        s.status
      FROM subscriptions s
      JOIN tenants t ON t.id = s.tenant_id
      JOIN plans p ON p.id = s.plan_id
      WHERE s.razorpay_payment_id IS NOT NULL
      ORDER BY s.created_at DESC
      LIMIT 200
    `);

    res.json({
      count: result.rowCount,
      payments: result.rows
    });
  }));
}

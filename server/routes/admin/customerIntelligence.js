import { query, transaction } from '../../db/index.js';

export function registerCustomerIntelligenceRoutes(app, middleware) {
  const {
    authenticate, requireTenant, checkTenant,
    requireOwner, requireActiveSubscription
  } = middleware;

  const access = [
    authenticate, requireTenant, checkTenant,
    requireOwner, requireActiveSubscription
  ];

  const asyncRoute = fn => (req, res, next) =>
    Promise.resolve(fn(req, res, next)).catch(next);

  const customerSQL = `
    SELECT
      b.phone,
      MAX(b.customer_name) AS customer_name,
      MAX(b.email) AS email,
      COUNT(*) FILTER (WHERE b.status = 'completed')::int AS total_visits,
      COUNT(*) FILTER (WHERE b.payment_status = 'paid')::int AS paid_visits,
      COALESCE(SUM(b.booking_fee) FILTER (WHERE b.payment_status = 'paid'), 0)::numeric AS lifetime_value,
      MAX(b.booking_date) FILTER (WHERE b.status = 'completed') AS last_visit,
      MIN(b.booking_date) AS first_visit,
      COALESCE(lt.points_balance, 0)::int AS loyalty_points,
      CASE
        WHEN COUNT(*) FILTER (WHERE b.status = 'completed') = 0 THEN 'New'
        WHEN MAX(b.booking_date) FILTER (WHERE b.status = 'completed') < CURRENT_DATE - INTERVAL '180 days' THEN 'Inactive'
        WHEN MAX(b.booking_date) FILTER (WHERE b.status = 'completed') < CURRENT_DATE - INTERVAL '60 days' THEN 'At Risk'
        WHEN COALESCE(SUM(b.booking_fee) FILTER (WHERE b.payment_status = 'paid'), 0) >= 10000
          OR COUNT(*) FILTER (WHERE b.status = 'completed') >= 10 THEN 'VIP'
        WHEN COUNT(*) FILTER (WHERE b.status = 'completed') >= 2 THEN 'Regular'
        ELSE 'New'
      END AS segment
    FROM bookings b
    LEFT JOIN (
      SELECT tenant_id, customer_phone, SUM(points)::int AS points_balance
      FROM loyalty_transactions
      GROUP BY tenant_id, customer_phone
    ) lt ON lt.tenant_id = b.tenant_id AND lt.customer_phone = b.phone
    WHERE b.tenant_id = $1 AND COALESCE(b.phone, '') <> ''
    GROUP BY b.phone, lt.points_balance
    UNION ALL
    SELECT cp.phone, cp.customer_name, cp.email,
      0::int AS total_visits, 0::int AS paid_visits,
      0::numeric AS lifetime_value, NULL::date AS last_visit,
      cp.created_at::date AS first_visit,
      COALESCE(lt.points_balance, 0)::int AS loyalty_points,
      'New'::text AS segment
    FROM customer_profiles cp
    LEFT JOIN (
      SELECT tenant_id, customer_phone, SUM(points)::int AS points_balance
      FROM loyalty_transactions GROUP BY tenant_id, customer_phone
    ) lt ON lt.tenant_id = cp.tenant_id AND lt.customer_phone = cp.phone
    WHERE cp.tenant_id = $1 AND NOT EXISTS (
      SELECT 1 FROM bookings b WHERE b.tenant_id = cp.tenant_id AND b.phone = cp.phone
    )
  `;

  app.post('/api/customer-intelligence/import', ...access, asyncRoute(async (req, res) => {
    const input = Array.isArray(req.body?.customers) ? req.body.customers : [];
    if (!input.length) return res.status(400).json({ error: 'No customer rows supplied.' });
    if (input.length > 500) return res.status(400).json({ error: 'Maximum 500 customers per import.' });
    const unique = new Map();
    for (const row of input) {
      const phone = String(row?.phone || '').trim().replace(/[^+0-9]/g, '').slice(0, 30);
      const name = String(row?.name || row?.customer_name || '').trim().slice(0, 180);
      const email = String(row?.email || '').trim().slice(0, 255);
      if (phone.replace(/\D/g, '').length < 7) continue;
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) continue;
      unique.set(phone, { phone, name, email });
    }
    const customers = [...unique.values()];
    if (!customers.length) return res.status(400).json({ error: 'No valid rows. A phone/mobile column with at least 7 digits is required.' });
    await transaction(async client => {
      for (const c of customers) {
        await client.query(
          "INSERT INTO customer_profiles (tenant_id, phone, customer_name, email) VALUES ($1,$2,$3,$4) ON CONFLICT (tenant_id, phone) DO UPDATE SET customer_name = COALESCE(NULLIF(EXCLUDED.customer_name,''), customer_profiles.customer_name), email = COALESCE(NULLIF(EXCLUDED.email,''), customer_profiles.email), updated_at = NOW()",
          [req.auth.tenantId, c.phone, c.name, c.email]
        );
      }
    });
    res.status(201).json({ imported: customers.length, skipped: input.length - customers.length });
  }));

  app.get('/api/customer-intelligence/overview', ...access, asyncRoute(async (req, res) => {
    const result = await query(`
      WITH customers AS (${customerSQL})
      SELECT
        COUNT(*)::int AS total_customers,
        COUNT(*) FILTER (WHERE segment = 'VIP')::int AS vip_customers,
        COUNT(*) FILTER (WHERE segment = 'Regular')::int AS regular_customers,
        COUNT(*) FILTER (WHERE segment = 'New')::int AS new_customers,
        COUNT(*) FILTER (WHERE segment = 'At Risk')::int AS at_risk_customers,
        COUNT(*) FILTER (WHERE segment = 'Inactive')::int AS inactive_customers,
        COALESCE(SUM(lifetime_value), 0)::numeric AS total_revenue,
        COALESCE(AVG(lifetime_value), 0)::numeric AS average_clv,
        COUNT(*) FILTER (WHERE total_visits >= 2)::int AS repeat_customers,
        COALESCE(SUM(loyalty_points), 0)::int AS outstanding_points
      FROM customers
    `, [req.auth.tenantId]);

    res.json({ overview: result.rows[0] || {} });
  }));

  app.get('/api/customer-intelligence/customers', ...access, asyncRoute(async (req, res) => {
    const search = String(req.query.q || '').trim();
    const segment = String(req.query.segment || '').trim();

    const result = await query(`
      WITH customers AS (${customerSQL})
      SELECT * FROM customers
      WHERE ($2 = '' OR customer_name ILIKE '%' || $2 || '%'
        OR phone ILIKE '%' || $2 || '%' OR COALESCE(email, '') ILIKE '%' || $2 || '%')
        AND ($3 = '' OR segment = $3)
      ORDER BY lifetime_value DESC, last_visit DESC NULLS LAST
      LIMIT 500
    `, [req.auth.tenantId, search, segment]);

    res.json({ customers: result.rows });
  }));

  app.get('/api/customer-intelligence/:phone/points', ...access, asyncRoute(async (req, res) => {
    const phone = String(req.params.phone || '').trim();

    if (!phone) {
      return res.status(400).json({ error: 'Customer phone is required.' });
    }

    const [balanceResult, historyResult] = await Promise.all([
      query(`
        SELECT COALESCE(SUM(points), 0)::int AS balance
        FROM loyalty_transactions
        WHERE tenant_id = $1 AND customer_phone = $2
      `, [req.auth.tenantId, phone]),
      query(`
        SELECT id, points, description, booking_id, created_at
        FROM loyalty_transactions
        WHERE tenant_id = $1 AND customer_phone = $2
        ORDER BY created_at DESC
        LIMIT 100
      `, [req.auth.tenantId, phone])
    ]);

    res.json({
      balance: balanceResult.rows[0]?.balance ?? 0,
      transactions: historyResult.rows
    });
  }));
  app.post('/api/customer-intelligence/:phone/points', ...access, asyncRoute(async (req, res) => {
    const phone = String(req.params.phone || '').trim();
    const points = Number(req.body.points);
    const description = String(req.body.description || '').trim();

    if (!phone || !Number.isSafeInteger(points) || points === 0 || Math.abs(points) > 100000) {
      return res.status(400).json({ error: 'Enter valid non-zero points (maximum 100,000).' });
    }
    if (!description) {
      return res.status(400).json({ error: 'A transaction description is required.' });
    }

    const result = await transaction(async client => {
      await client.query(
        'SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))',
        [String(req.auth.tenantId), phone]
      );

      const balanceResult = await client.query(`
        SELECT COALESCE(SUM(points), 0)::int AS balance
        FROM loyalty_transactions
        WHERE tenant_id = $1 AND customer_phone = $2
      `, [req.auth.tenantId, phone]);

      const balance = balanceResult.rows[0].balance;
      if (balance + points < 0) {
        const error = new Error('Insufficient loyalty points balance.');
        error.status = 400;
        throw error;
      }

      const inserted = await client.query(`
        INSERT INTO loyalty_transactions
          (tenant_id, customer_phone, points, description)
        VALUES ($1, $2, $3, $4)
        RETURNING id, points, description, created_at
      `, [req.auth.tenantId, phone, points, description]);

      return {
        transaction: inserted.rows[0],
        balance: balance + points
      };
    });

    res.status(201).json(result);
  }));
}
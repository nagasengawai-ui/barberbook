export function registerPlatformAdminRoutes(app, { authenticate, requirePlatformAdmin, query }) {
  let schemaPromise;

  async function ensureSchema() {
    if (!schemaPromise) {
      schemaPromise = (async () => {
        await query(`
          CREATE TABLE IF NOT EXISTS platform_support_tickets (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            subject varchar(180) NOT NULL,
            message text NOT NULL,
            tenant_id uuid NULL REFERENCES tenants(id) ON DELETE SET NULL,
            contact_email varchar(255),
            priority varchar(20) NOT NULL DEFAULT 'normal',
            status varchar(20) NOT NULL DEFAULT 'open',
            admin_note text,
            created_at timestamptz NOT NULL DEFAULT NOW(),
            updated_at timestamptz NOT NULL DEFAULT NOW()
          )
        `);
        await query(`
          CREATE INDEX IF NOT EXISTS idx_platform_support_status_created
          ON platform_support_tickets(status, created_at DESC)
        `);
        await query(`
          CREATE TABLE IF NOT EXISTS platform_settings (
            setting_key varchar(100) PRIMARY KEY,
            setting_value jsonb NOT NULL DEFAULT '{}'::jsonb,
            updated_at timestamptz NOT NULL DEFAULT NOW(),
            updated_by uuid NULL
          )
        `);
      })().catch(error => {
        schemaPromise = null;
        throw error;
      });
    }
    return schemaPromise;
  }

  async function audit(req, action, details = {}) {
    await query(`
      INSERT INTO audit_logs (tenant_id, user_id, action, details, created_at)
      VALUES (NULL, $1, $2, $3::jsonb, NOW())
    `, [req.auth?.sub || null, action, JSON.stringify(details)]);
  }

  const guard = [authenticate, requirePlatformAdmin];

  app.get('/api/platform/overview', ...guard, async (req, res, next) => {
    try {
      await ensureSchema();

      const result = await query(`
        SELECT
          (SELECT COUNT(*)::int FROM tenants) AS total_tenants,
          (SELECT COUNT(*)::int FROM tenants WHERE status='active') AS active_tenants,
          (SELECT COUNT(*)::int FROM tenants WHERE status='suspended') AS suspended_tenants,
          (SELECT COUNT(*)::int FROM users WHERE tenant_id IS NOT NULL) AS tenant_users,
          (SELECT COUNT(*)::int FROM bookings) AS total_bookings,
          (SELECT COUNT(*)::int FROM subscriptions WHERE status='active' AND end_at > NOW()) AS active_subscriptions,
          (SELECT COUNT(*)::int FROM platform_support_tickets WHERE status IN ('open','in_progress')) AS open_tickets,
          (SELECT COALESCE(SUM(p.price_paise),0)
             FROM subscriptions s JOIN plans p ON p.id=s.plan_id
            WHERE s.razorpay_payment_id IS NOT NULL) AS recorded_revenue_paise
      `);
      res.json({ overview: result.rows[0] });
    } catch (error) { next(error); }
  });

  app.get('/api/platform/health', ...guard, async (req, res, next) => {
    try {
      const started = Date.now();
      const db = await query('SELECT NOW() AS database_time, current_database() AS database_name');
      const tables = await query(`
        SELECT COUNT(*)::int AS application_tables
        FROM information_schema.tables
        WHERE table_schema='public' AND table_type='BASE TABLE'
      `);
      res.json({
        status: 'healthy',
        api: 'online',
        database: 'connected',
        database_name: db.rows[0].database_name,
        database_time: db.rows[0].database_time,
        application_tables: tables.rows[0].application_tables,
        checked_at: new Date().toISOString(),
        response_ms: Date.now() - started
      });
    } catch (error) { next(error); }
  });

  app.get('/api/platform/support', ...guard, async (req, res, next) => {
    try {
      await ensureSchema();
      const status = String(req.query.status || '').trim();
      const result = await query(`
        SELECT st.*, t.name AS tenant_name, t.slug AS tenant_slug
        FROM platform_support_tickets st
        LEFT JOIN tenants t ON t.id=st.tenant_id
        WHERE ($1='' OR st.status=$1)
        ORDER BY
          CASE st.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END,
          st.created_at DESC
        LIMIT 300
      `, [status]);
      res.json({ tickets: result.rows });
    } catch (error) { next(error); }
  });

  app.post('/api/platform/support', ...guard, async (req, res, next) => {
    try {
      await ensureSchema();
      const subject = String(req.body?.subject || '').trim().slice(0, 180);
      const message = String(req.body?.message || '').trim().slice(0, 10000);
      const email = String(req.body?.contactEmail || '').trim().slice(0, 255) || null;
      const priority = ['low','normal','high','urgent'].includes(req.body?.priority) ? req.body.priority : 'normal';
      const tenantId = req.body?.tenantId || null;
      if (!subject || !message) return res.status(400).json({ error: 'Subject and message are required.' });

      const result = await query(`
        INSERT INTO platform_support_tickets(subject,message,contact_email,priority,tenant_id)
        VALUES($1,$2,$3,$4,$5)
        RETURNING *
      `, [subject,message,email,priority,tenantId]);

      await audit(req, 'support.ticket.created', { ticket_id: result.rows[0].id, priority });
      res.status(201).json({ success: true, ticket: result.rows[0] });
    } catch (error) { next(error); }
  });

  app.patch('/api/platform/support/:id', ...guard, async (req, res, next) => {
    try {
      await ensureSchema();
      const status = String(req.body?.status || '');
      if (!['open','in_progress','resolved','closed'].includes(status)) {
        return res.status(400).json({ error: 'Invalid ticket status.' });
      }
      const note = req.body?.adminNote === undefined ? null : String(req.body.adminNote).slice(0,5000);
      const result = await query(`
        UPDATE platform_support_tickets
        SET status=$2,
            admin_note=COALESCE($3,admin_note),
            updated_at=NOW()
        WHERE id=$1
        RETURNING *
      `, [req.params.id,status,note]);
      if (!result.rowCount) return res.status(404).json({ error: 'Ticket not found.' });
      await audit(req, 'support.ticket.updated', { ticket_id: req.params.id, status });
      res.json({ success: true, ticket: result.rows[0] });
    } catch (error) { next(error); }
  });

  app.get('/api/platform/audit', ...guard, async (req, res, next) => {
    try {
      const limit = Math.min(500, Math.max(1, Number.parseInt(req.query.limit,10) || 200));
      const result = await query(`
        SELECT a.id,a.user_id,a.action,a.details,a.created_at,u.name AS admin_name,u.email AS admin_email
        FROM audit_logs a
        LEFT JOIN users u ON u.id=a.user_id
        WHERE a.tenant_id IS NULL
        ORDER BY a.created_at DESC
        LIMIT $1
      `, [limit]);
      res.json({ logs: result.rows });
    } catch (error) { next(error); }
  });

  app.get('/api/platform/settings', ...guard, async (req, res, next) => {
    try {
      await ensureSchema();
      const result = await query(`
        SELECT setting_key,setting_value,updated_at
        FROM platform_settings ORDER BY setting_key
      `);
      res.json({ settings: result.rows });
    } catch (error) { next(error); }
  });

  app.put('/api/platform/settings', ...guard, async (req, res, next) => {
    try {
      await ensureSchema();
      const allowed = ['platform_name','support_email','support_phone','maintenance_mode','announcement'];
      const entries = req.body?.settings;
      if (!entries || typeof entries !== 'object' || Array.isArray(entries)) {
        return res.status(400).json({ error: 'Settings must be an object.' });
      }
      const saved = [];
      for (const [key,value] of Object.entries(entries)) {
        if (!allowed.includes(key)) continue;
        const result = await query(`
          INSERT INTO platform_settings(setting_key,setting_value,updated_at,updated_by)
          VALUES($1,$2::jsonb,NOW(),$3)
          ON CONFLICT(setting_key) DO UPDATE
          SET setting_value=EXCLUDED.setting_value,
              updated_at=NOW(),updated_by=EXCLUDED.updated_by
          RETURNING setting_key,setting_value,updated_at
        `, [key,JSON.stringify(value),req.auth?.sub || null]);
        saved.push(result.rows[0]);
      }
      await audit(req, 'platform.settings.updated', { keys: saved.map(x => x.setting_key) });
      res.json({ success: true, settings: saved });
    } catch (error) { next(error); }
  });
}
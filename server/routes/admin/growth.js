import { query } from '../../db/index.js';

const asyncRoute = fn => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

const clean = (value, max = 180) =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

const validTypes = [
  'booking_reminder',
  'booking_followup',
  'inactive_customer',
  'birthday',
  'winback'
];

export function registerGrowthRoutes(app, {
  authenticate,
  requireTenant,
  checkTenant,
  requireOwner
}) {
  const owner = [authenticate, requireTenant, checkTenant, requireOwner];

  app.get('/api/growth/overview', ...owner, asyncRoute(async (req, res) => {
    const tenantId = req.auth.tenantId;

    const [rules, campaigns, runs] = await Promise.all([
      query(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE enabled = TRUE)::int AS active
         FROM growth_automation_rules WHERE tenant_id = $1`,
        [tenantId]
      ),
      query(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE status = 'active')::int AS active
         FROM growth_campaigns WHERE tenant_id = $1`,
        [tenantId]
      ),
      query(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE status = 'sent')::int AS sent,
                COUNT(*) FILTER (WHERE status = 'failed')::int AS failed
         FROM growth_automation_runs WHERE tenant_id = $1`,
        [tenantId]
      )
    ]);

    res.json({
      rules: rules.rows[0],
      campaigns: campaigns.rows[0],
      executions: runs.rows[0]
    });
  }));

  app.get('/api/growth/rules', ...owner, asyncRoute(async (req, res) => {
    const result = await query(
      `SELECT id, name, trigger_type, enabled, config,
              created_at, updated_at
       FROM growth_automation_rules
       WHERE tenant_id = $1
       ORDER BY created_at DESC`,
      [req.auth.tenantId]
    );
    res.json({ rules: result.rows });
  }));

  app.post('/api/growth/rules', ...owner, asyncRoute(async (req, res) => {
    const name = clean(req.body.name);
    const triggerType = clean(req.body.trigger_type, 50);
    const config = req.body.config && typeof req.body.config === 'object'
      && !Array.isArray(req.body.config) ? req.body.config : {};

    if (!name || !validTypes.includes(triggerType)) {
      return res.status(400).json({ error: 'Valid name and trigger_type are required' });
    }

    const result = await query(
      `INSERT INTO growth_automation_rules
        (tenant_id, name, trigger_type, config, enabled)
       VALUES ($1, $2, $3, $4::jsonb, TRUE)
       RETURNING id, name, trigger_type, enabled, config, created_at`,
      [req.auth.tenantId, name, triggerType, JSON.stringify(config)]
    );

    res.status(201).json({ rule: result.rows[0] });
  }));

  app.patch('/api/growth/rules/:id', ...owner, asyncRoute(async (req, res) => {
    const fields = [];
    const values = [req.auth.tenantId, req.params.id];

    if (typeof req.body.enabled === 'boolean') {
      values.push(req.body.enabled);
      fields.push(`enabled = $${values.length}`);
    }

    if (typeof req.body.name === 'string') {
      const name = clean(req.body.name);
      if (!name) return res.status(400).json({ error: 'Name cannot be empty' });
      values.push(name);
      fields.push(`name = $${values.length}`);
    }

    if (req.body.config && typeof req.body.config === 'object' &&
        !Array.isArray(req.body.config)) {
      values.push(JSON.stringify(req.body.config));
      fields.push(`config = $${values.length}::jsonb`);
    }

    if (!fields.length) {
      return res.status(400).json({ error: 'No valid fields supplied' });
    }

    const result = await query(
      `UPDATE growth_automation_rules
       SET ${fields.join(', ')}, updated_at = NOW()
       WHERE tenant_id = $1 AND id = $2
       RETURNING id, name, trigger_type, enabled, config, updated_at`,
      values
    );

    if (!result.rowCount) return res.status(404).json({ error: 'Rule not found' });
    res.json({ rule: result.rows[0] });
  }));

  app.delete('/api/growth/rules/:id', ...owner, asyncRoute(async (req, res) => {
    const result = await query(
      `DELETE FROM growth_automation_rules
       WHERE tenant_id = $1 AND id = $2 RETURNING id`,
      [req.auth.tenantId, req.params.id]
    );

    if (!result.rowCount) return res.status(404).json({ error: 'Rule not found' });
    res.json({ success: true });
  }));

  app.get('/api/growth/campaigns', ...owner, asyncRoute(async (req, res) => {
    const result = await query(
      `SELECT id, name, channel, message, status, scheduled_at,
              created_at, updated_at
       FROM growth_campaigns
       WHERE tenant_id = $1
       ORDER BY created_at DESC`,
      [req.auth.tenantId]
    );
    res.json({ campaigns: result.rows });
  }));

  app.post('/api/growth/campaigns', ...owner, asyncRoute(async (req, res) => {
    const name = clean(req.body.name);
    const channel = clean(req.body.channel, 30);
    const message = clean(req.body.message, 5000);
    const allowedChannels = ['whatsapp', 'sms', 'email'];

    if (!name || !message || !allowedChannels.includes(channel)) {
      return res.status(400).json({
        error: 'Name, message and valid channel (whatsapp, sms, email) are required'
      });
    }

    const scheduledAt = req.body.scheduled_at || null;
    if (scheduledAt && Number.isNaN(Date.parse(scheduledAt))) {
      return res.status(400).json({ error: 'Invalid scheduled_at date' });
    }

    const result = await query(
      `INSERT INTO growth_campaigns
        (tenant_id, name, channel, message, status, scheduled_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, name, channel, message, status, scheduled_at, created_at`,
      [
        req.auth.tenantId,
        name,
        channel,
        message,
        scheduledAt ? 'scheduled' : 'draft',
        scheduledAt
      ]
    );

    res.status(201).json({ campaign: result.rows[0] });
  }));

  app.get('/api/growth/runs', ...owner, asyncRoute(async (req, res) => {
    const result = await query(
      `SELECT id, rule_id, campaign_id, status, recipient_count,
              success_count, failure_count, error_message, executed_at
       FROM growth_automation_runs
       WHERE tenant_id = $1
       ORDER BY executed_at DESC NULLS LAST
       LIMIT 100`,
      [req.auth.tenantId]
    );
    res.json({ runs: result.rows });
  }));
}
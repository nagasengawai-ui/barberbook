import { query, transaction } from '../../db/index.js';

export function registerLoyaltyRewardsRoutes(app, middleware) {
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

  const fail = (message, status = 400) => {
    const error = new Error(message);
    error.status = status;
    throw error;
  };

  app.get('/api/loyalty-rewards', ...access, asyncRoute(async (req, res) => {
    const result = await query(`
      SELECT id, name, description, points_cost, reward_type,
             reward_value, is_active, created_at, updated_at
      FROM loyalty_rewards
      WHERE tenant_id = $1
      ORDER BY is_active DESC, points_cost ASC, created_at DESC
    `, [req.auth.tenantId]);

    res.json({ rewards: result.rows });
  }));

  app.post('/api/loyalty-rewards', ...access, asyncRoute(async (req, res) => {
    const body = req.body || {};
    const name = String(body.name || '').trim();
    const description = String(body.description || '').trim();
    const pointsCost = Number(body.points_cost);
    const rewardType = String(body.reward_type || 'custom').trim();
    const rewardValue = body.reward_value == null || body.reward_value === ''
      ? null : Number(body.reward_value);

    if (!name || name.length > 120) {
      return res.status(400).json({ error: 'Reward name is required (maximum 120 characters).' });
    }
    if (!Number.isSafeInteger(pointsCost) || pointsCost < 1 || pointsCost > 1000000) {
      return res.status(400).json({ error: 'Points cost must be between 1 and 1,000,000.' });
    }
    if (!['discount', 'service', 'product', 'custom'].includes(rewardType)) {
      return res.status(400).json({ error: 'Invalid reward type.' });
    }
    if (rewardValue !== null && (!Number.isFinite(rewardValue) || rewardValue < 0)) {
      return res.status(400).json({ error: 'Reward value must be zero or greater.' });
    }

    const result = await query(`
      INSERT INTO loyalty_rewards
        (tenant_id, name, description, points_cost, reward_type, reward_value)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `, [
      req.auth.tenantId, name, description,
      pointsCost, rewardType, rewardValue
    ]);

    res.status(201).json({ reward: result.rows[0] });
  }));

  app.patch('/api/loyalty-rewards/:id', ...access, asyncRoute(async (req, res) => {
    const body = req.body || {};
    const name = body.name == null ? null : String(body.name).trim();
    const description = body.description == null ? null : String(body.description).trim();
    const pointsCost = body.points_cost == null ? null : Number(body.points_cost);
    const rewardType = body.reward_type == null ? null : String(body.reward_type);
    const rewardValue = body.reward_value === undefined
      ? undefined
      : (body.reward_value === '' || body.reward_value === null ? null : Number(body.reward_value));
    const isActive = body.is_active;

    if (name !== null && (!name || name.length > 120)) {
      return res.status(400).json({ error: 'Invalid reward name.' });
    }
    if (pointsCost !== null && (!Number.isSafeInteger(pointsCost) || pointsCost < 1 || pointsCost > 1000000)) {
      return res.status(400).json({ error: 'Invalid points cost.' });
    }
    if (rewardType !== null && !['discount', 'service', 'product', 'custom'].includes(rewardType)) {
      return res.status(400).json({ error: 'Invalid reward type.' });
    }
    if (rewardValue !== undefined && rewardValue !== null &&
        (!Number.isFinite(rewardValue) || rewardValue < 0)) {
      return res.status(400).json({ error: 'Invalid reward value.' });
    }
    if (isActive !== undefined && typeof isActive !== 'boolean') {
      return res.status(400).json({ error: 'is_active must be true or false.' });
    }

    const result = await query(`
      UPDATE loyalty_rewards
      SET name = COALESCE($3, name),
          description = COALESCE($4, description),
          points_cost = COALESCE($5, points_cost),
          reward_type = COALESCE($6, reward_type),
          reward_value = CASE WHEN $7 THEN $8 ELSE reward_value END,
          is_active = COALESCE($9, is_active),
          updated_at = NOW()
      WHERE tenant_id = $1 AND id = $2
      RETURNING *
    `, [
      req.auth.tenantId,
      req.params.id,
      name,
      description,
      pointsCost,
      rewardType,
      rewardValue !== undefined,
      rewardValue === undefined ? null : rewardValue,
      isActive === undefined ? null : isActive
    ]);

    if (!result.rowCount) return res.status(404).json({ error: 'Reward not found.' });
    res.json({ reward: result.rows[0] });
  }));

  app.get('/api/loyalty-rewards/redemptions', ...access, asyncRoute(async (req, res) => {
    const result = await query(`
      SELECT r.id, r.customer_phone, r.points_spent, r.status,
             r.created_at, rw.name AS reward_name
      FROM loyalty_redemptions r
      JOIN loyalty_rewards rw ON rw.id = r.reward_id
      WHERE r.tenant_id = $1
      ORDER BY r.created_at DESC
      LIMIT 300
    `, [req.auth.tenantId]);

    res.json({ redemptions: result.rows });
  }));

  app.post('/api/loyalty-rewards/:id/redeem', ...access, asyncRoute(async (req, res) => {
    const phone = String(req.body?.phone || '').trim();
    if (!phone || phone.length > 30) {
      return res.status(400).json({ error: 'Valid customer phone is required.' });
    }

    const result = await transaction(async client => {
      await client.query(
        'SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))',
        [String(req.auth.tenantId), phone]
      );

      const rewardResult = await client.query(`
        SELECT id, name, points_cost, is_active
        FROM loyalty_rewards
        WHERE tenant_id = $1 AND id = $2
        FOR UPDATE
      `, [req.auth.tenantId, req.params.id]);

      if (!rewardResult.rowCount) fail('Reward not found.', 404);
      const reward = rewardResult.rows[0];
      if (!reward.is_active) fail('This reward is currently inactive.');

      const balanceResult = await client.query(`
        SELECT COALESCE(SUM(points), 0)::int AS balance
        FROM loyalty_transactions
        WHERE tenant_id = $1 AND customer_phone = $2
      `, [req.auth.tenantId, phone]);

      const balance = Number(balanceResult.rows[0].balance);
      const cost = Number(reward.points_cost);

      if (balance < cost) {
        fail(`Insufficient points. Required: ${cost}; available: ${balance}.`);
      }

      const redemption = await client.query(`
        INSERT INTO loyalty_redemptions
          (tenant_id, reward_id, customer_phone, points_spent, status)
        VALUES ($1, $2, $3, $4, 'completed')
        RETURNING id, reward_id, customer_phone, points_spent, status, created_at
      `, [req.auth.tenantId, reward.id, phone, cost]);

      await client.query(`
        INSERT INTO loyalty_transactions
          (tenant_id, customer_phone, points, description)
        VALUES ($1, $2, $3, $4)
      `, [
        req.auth.tenantId,
        phone,
        -cost,
        `Reward redemption: ${reward.name}`
      ]);

      return {
        redemption: redemption.rows[0],
        reward_name: reward.name,
        balance: balance - cost
      };
    });

    res.status(201).json(result);
  }));
}
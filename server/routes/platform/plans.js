import { query } from '../../db/index.js';
import { asyncRoute } from '../../middleware/asyncRoute.js';
import { authenticate, requirePlatformAdmin } from '../../middleware/auth.js';

export function registerPlatformPlanRoutes(app) {
  const guard = [authenticate, requirePlatformAdmin];

  app.get('/api/platform/plans', ...guard, asyncRoute(async (req, res) => {
    const result = await query(`
      SELECT id, name, description, price_paise, duration_days,
             features, limits, trial_days, sort_order,
             is_public, billing_interval, active, created_at
      FROM plans
      ORDER BY sort_order ASC, price_paise ASC
    `);
    res.json({ plans: result.rows });
  }));

  app.post('/api/platform/plans', ...guard, asyncRoute(async (req, res) => {
    const {
      name, description = '', pricePaise, durationDays = 30,
      features = {}, limits = {}, trialDays = 0,
      sortOrder = 0, isPublic = true,
      billingInterval = 'monthly', active = true
    } = req.body || {};

    const cleanName = String(name || '').trim().slice(0, 80);
    const price = Number(pricePaise);
    const duration = Number(durationDays);
    const trial = Number(trialDays);
    const order = Number(sortOrder);

    if (!cleanName) {
      return res.status(400).json({ error: 'Plan name is required.' });
    }
    if (!Number.isSafeInteger(price) || price < 0) {
      return res.status(400).json({ error: 'Price must be a valid non-negative amount in paise.' });
    }
    if (!Number.isInteger(duration) || duration < 1 || duration > 3660) {
      return res.status(400).json({ error: 'Duration must be between 1 and 3660 days.' });
    }
    if (!Number.isInteger(trial) || trial < 0 || trial > 365) {
      return res.status(400).json({ error: 'Trial days must be between 0 and 365.' });
    }
    if (!Number.isInteger(order) || order < 0) {
      return res.status(400).json({ error: 'Sort order must be a non-negative integer.' });
    }
    if (!['monthly', 'yearly', 'one_time', 'custom'].includes(billingInterval)) {
      return res.status(400).json({ error: 'Invalid billing interval.' });
    }
    if (
      !features || typeof features !== 'object' || Array.isArray(features) ||
      !limits || typeof limits !== 'object' || Array.isArray(limits)
    ) {
      return res.status(400).json({ error: 'Features and limits must be JSON objects.' });
    }

    const result = await query(
      `INSERT INTO plans (
        name, description, price_paise, duration_days,
        features, limits, trial_days, sort_order,
        is_public, billing_interval, active
      )
      VALUES ($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7,$8,$9,$10,$11)
      RETURNING *`,
      [
        cleanName,
        String(description).slice(0, 2000),
        price,
        duration,
        JSON.stringify(features),
        JSON.stringify(limits),
        trial,
        order,
        Boolean(isPublic),
        billingInterval,
        Boolean(active)
      ]
    );

    res.status(201).json({ success: true, plan: result.rows[0] });
  }));

  app.patch('/api/platform/plans/:id', ...guard, asyncRoute(async (req, res) => {
    const {
      name, description, pricePaise, durationDays,
      features, limits, trialDays, sortOrder,
      isPublic, billingInterval, active
    } = req.body || {};

    const current = await query('SELECT * FROM plans WHERE id = $1', [req.params.id]);

    if (!current.rowCount) {
      return res.status(404).json({ error: 'Plan not found.' });
    }

    const old = current.rows[0];
    const next = {
      name: name === undefined ? old.name : String(name).trim().slice(0, 80),
      description: description === undefined ? old.description : String(description).slice(0, 2000),
      price: pricePaise === undefined ? old.price_paise : Number(pricePaise),
      duration: durationDays === undefined ? old.duration_days : Number(durationDays),
      features: features === undefined ? old.features : features,
      limits: limits === undefined ? old.limits : limits,
      trial: trialDays === undefined ? old.trial_days : Number(trialDays),
      order: sortOrder === undefined ? old.sort_order : Number(sortOrder),
      public: isPublic === undefined ? old.is_public : Boolean(isPublic),
      interval: billingInterval === undefined ? old.billing_interval : billingInterval,
      active: active === undefined ? old.active : Boolean(active)
    };

    if (
      !next.name ||
      !Number.isSafeInteger(next.price) || next.price < 0 ||
      !Number.isInteger(next.duration) || next.duration < 1 || next.duration > 3660 ||
      !Number.isInteger(next.trial) || next.trial < 0 || next.trial > 365 ||
      !Number.isInteger(next.order) || next.order < 0 ||
      !['monthly', 'yearly', 'one_time', 'custom'].includes(next.interval) ||
      !next.features || typeof next.features !== 'object' || Array.isArray(next.features) ||
      !next.limits || typeof next.limits !== 'object' || Array.isArray(next.limits)
    ) {
      return res.status(400).json({ error: 'Invalid plan details.' });
    }

    const result = await query(
      `UPDATE plans SET
        name=$2, description=$3, price_paise=$4,
        duration_days=$5, features=$6::jsonb, limits=$7::jsonb,
        trial_days=$8, sort_order=$9, is_public=$10,
        billing_interval=$11, active=$12
      WHERE id=$1
      RETURNING *`,
      [
        req.params.id, next.name, next.description, next.price,
        next.duration, JSON.stringify(next.features),
        JSON.stringify(next.limits), next.trial, next.order,
        next.public, next.interval, next.active
      ]
    );

    res.json({ success: true, plan: result.rows[0] });
  }));
}

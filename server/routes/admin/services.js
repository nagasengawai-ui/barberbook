import { query } from '../../db/index.js';
import { asyncRoute } from '../../middleware/asyncRoute.js';
import { tenantMemberGuard, tenantOwnerGuard } from '../../middleware/auth.js';
import { validPrice } from '../../utils/validation.js';

export function registerAdminServiceRoutes(app) {
  app.post('/api/admin/services', ...tenantOwnerGuard, asyncRoute(async (req, res) => {
    const { name, description, price, duration, category } = req.body;
    const amount = Number(price);
    const minutes = Number(duration || 30);

    if (
      typeof name !== 'string' ||
      !name.trim() ||
      !validPrice(amount) ||
      !Number.isInteger(minutes) ||
      minutes < 5 ||
      minutes > 600
    ) {
      return res.status(400).json({ error: 'Invalid service details' });
    }

    const result = await query(
      `INSERT INTO services
       (tenant_id, name, description, price, duration, category)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        req.auth.tenantId,
        name.trim(),
        description || null,
        amount,
        minutes,
        category || null
      ]
    );

    res.status(201).json(result.rows[0]);
  }));

  app.put('/api/admin/services/:id', ...tenantOwnerGuard, asyncRoute(async (req, res) => {
    const { name, description, price, duration, category, active } = req.body;

    if (name !== undefined && (typeof name !== 'string' || !name.trim())) {
      return res.status(400).json({ error: 'Invalid service name' });
    }

    if (price !== undefined && !validPrice(price)) {
      return res.status(400).json({ error: 'Invalid service price' });
    }

    if (
      duration !== undefined &&
      (!Number.isInteger(Number(duration)) ||
        Number(duration) < 5 ||
        Number(duration) > 600)
    ) {
      return res.status(400).json({ error: 'Invalid service duration' });
    }

    if (active !== undefined && typeof active !== 'boolean') {
      return res.status(400).json({ error: 'Invalid active status' });
    }

    const result = await query(
      `UPDATE services SET
        name = COALESCE($3, name),
        description = COALESCE($4, description),
        price = COALESCE($5, price),
        duration = COALESCE($6, duration),
        category = COALESCE($7, category),
        active = COALESCE($8, active),
        updated_at = NOW()
       WHERE tenant_id = $1 AND id = $2
       RETURNING *`,
      [
        req.auth.tenantId,
        req.params.id,
        name === undefined ? null : name.trim(),
        description === undefined ? null : description,
        price === undefined ? null : Number(price),
        duration === undefined ? null : Number(duration),
        category === undefined ? null : category,
        active === undefined ? null : active
      ]
    );

    if (!result.rowCount) {
      return res.status(404).json({ error: 'Service not found' });
    }

    res.json(result.rows[0]);
  }));

  app.delete('/api/admin/services/:id', ...tenantOwnerGuard, asyncRoute(async (req, res) => {
    const result = await query(
      `UPDATE services
       SET active = FALSE, updated_at = NOW()
       WHERE tenant_id = $1 AND id = $2
       RETURNING id`,
      [req.auth.tenantId, req.params.id]
    );

    if (!result.rowCount) {
      return res.status(404).json({ error: 'Service not found' });
    }

    res.json({ success: true });
  }));

  app.get('/api/admin/services', ...tenantMemberGuard, asyncRoute(async (req, res) => {
    const result = await query(
      `SELECT * FROM services
       WHERE tenant_id = $1
       ORDER BY created_at DESC`,
      [req.auth.tenantId]
    );

    res.json(result.rows);
  }));

  app.post('/api/admin/addons', ...tenantOwnerGuard, asyncRoute(async (req, res) => {
    const { name, description, price } = req.body;
    const amount = Number(price);

    if (typeof name !== 'string' || !name.trim() || !validPrice(amount)) {
      return res.status(400).json({ error: 'Invalid add-on details' });
    }

    const result = await query(
      `INSERT INTO addons
       (tenant_id, name, description, price)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [req.auth.tenantId, name.trim(), description || null, amount]
    );

    res.status(201).json(result.rows[0]);
  }));

  app.get('/api/admin/addons', ...tenantMemberGuard, asyncRoute(async (req, res) => {
    const result = await query(
      `SELECT * FROM addons
       WHERE tenant_id = $1
       ORDER BY created_at DESC`,
      [req.auth.tenantId]
    );

    res.json(result.rows);
  }));

  app.put('/api/admin/addons/:id', ...tenantOwnerGuard, asyncRoute(async (req, res) => {
    const { name, description, price, active } = req.body;

    if (name !== undefined && (typeof name !== 'string' || !name.trim())) {
      return res.status(400).json({ error: 'Invalid add-on name' });
    }

    if (price !== undefined && !validPrice(price)) {
      return res.status(400).json({ error: 'Invalid add-on price' });
    }

    if (active !== undefined && typeof active !== 'boolean') {
      return res.status(400).json({ error: 'Invalid active status' });
    }

    const result = await query(
      `UPDATE addons SET
        name = COALESCE($3, name),
        description = COALESCE($4, description),
        price = COALESCE($5, price),
        active = COALESCE($6, active),
        updated_at = NOW()
       WHERE tenant_id = $1 AND id = $2
       RETURNING *`,
      [
        req.auth.tenantId,
        req.params.id,
        name === undefined ? null : name.trim(),
        description === undefined ? null : description,
        price === undefined ? null : Number(price),
        active === undefined ? null : active
      ]
    );

    if (!result.rowCount) {
      return res.status(404).json({ error: 'Add-on not found' });
    }

    res.json(result.rows[0]);
  }));

  app.delete('/api/admin/addons/:id', ...tenantOwnerGuard, asyncRoute(async (req, res) => {
    const result = await query(
      `UPDATE addons
       SET active = FALSE, updated_at = NOW()
       WHERE tenant_id = $1 AND id = $2
       RETURNING id`,
      [req.auth.tenantId, req.params.id]
    );

    if (!result.rowCount) {
      return res.status(404).json({ error: 'Add-on not found' });
    }

    res.json({ success: true });
  }));
}

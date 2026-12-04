import { query } from '../../db/index.js';

const TYPES = new Set([
  'patient','consultation','prescription',
  'fitness_member','workout_plan','class_session',
  'student','course_batch','assessment',
  'professional_client','project','deliverable',
  'repair_job','job_part','warranty',
  'pet_profile','intake_form','virtual_meeting','custom'
]);

const clean = (v, n = 180) =>
  typeof v === 'string' ? v.trim().slice(0, n) : '';

const validateTitle = value => {
  if (typeof value !== 'string') return { error: 'Title is required' };
  const normalized = value.trim();
  if (!normalized) return { error: 'Title is required' };
  if (normalized.length > 180) return { error: 'Title must not exceed 180 characters' };
  return { value: normalized };
};

const validateStatus = value => {
  if (typeof value !== 'string') return { error: 'Status must be text' };
  const normalized = value.trim();
  if (!/^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/.test(normalized)) {
    return { error: 'Status must be a valid 1-40 character identifier' };
  }
  return { value: normalized };
};

const validatePayload = value => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { error: 'Payload must be an object' };
  }

  let serialized;
  try {
    serialized = JSON.stringify(value);
  } catch {
    return { error: 'Payload must be valid JSON' };
  }

  if (Buffer.byteLength(serialized, 'utf8') > 65536) {
    return { error: 'Payload must not exceed 64 KB' };
  }

  return { value, serialized };
};

const fail = (res, e) =>
  res.status(e.status || 500).json({
    error: e.status ? e.message : 'Workspace request failed'
  });

export function registerBusinessWorkspaceRoutes(
  app,
  {
    authenticate,
    requireTenant,
    checkTenant,
    requireOwner,
    requireActiveSubscription
  }
) {
  const guard = [
    authenticate,
    requireTenant,
    checkTenant,
    requireOwner,
    requireActiveSubscription
  ];

  // GET RECORDS
  app.get('/api/admin/workspace/records', ...guard, async (req, res) => {
    try {
      const type = clean(req.query.type, 50);

      if (type && !TYPES.has(type)) {
        return res.status(400).json({ error: 'Unsupported record type' });
      }

      const values = [req.tenant.id];
      let where = 'tenant_id = $1';

      if (type) {
        values.push(type);
        where += ' AND record_type = $2';
      }

      const result = await query(
        `SELECT id, record_type, title, status, payload,
                created_at, updated_at
         FROM business_workspace_records
         WHERE ${where}
         ORDER BY updated_at DESC
         LIMIT 500`,
        values
      );

      res.json({ records: result.rows });
    } catch (e) {
      fail(res, e);
    }
  });

  // CREATE RECORD
  app.post('/api/admin/workspace/records', ...guard, async (req, res) => {
    try {
            const type = typeof req.body?.type === 'string' ? req.body.type.trim() : '';
      const titleCheck = validateTitle(req.body?.title);
      const statusCheck = validateStatus(
        req.body?.status === undefined ? 'open' : req.body.status
      );
      const payloadCheck = validatePayload(req.body?.payload ?? {});

      if (!TYPES.has(type)) {
        return res.status(400).json({ error: 'Unsupported record type' });
      }
      if (titleCheck.error) {
        return res.status(400).json({ error: titleCheck.error });
      }
      if (statusCheck.error) {
        return res.status(400).json({ error: statusCheck.error });
      }
      if (payloadCheck.error) {
        return res.status(400).json({ error: payloadCheck.error });
      }

      const title = titleCheck.value;
      const status = statusCheck.value;
      const payload = payloadCheck.value;


      const result = await query(
        `INSERT INTO business_workspace_records
          (tenant_id, record_type, title, status, payload, created_by)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6)
         RETURNING id, record_type, title, status, payload,
                   created_at, updated_at`,
        [
          req.tenant.id,
          type,
          title,
          status,
          JSON.stringify(payload),
          req.auth?.sub || null
        ]
      );

      res.status(201).json({ record: result.rows[0] });
    } catch (e) {
      fail(res, e);
    }
  });

  // UPDATE RECORD
  app.patch('/api/admin/workspace/records/:id', ...guard, async (req, res) => {
    try {
            let title = null;
      let status = null;
      let payload = undefined;

      if (req.body?.title !== undefined) {
        const checked = validateTitle(req.body.title);
        if (checked.error) {
          return res.status(400).json({ error: checked.error });
        }
        title = checked.value;
      }

      if (req.body?.status !== undefined) {
        const checked = validateStatus(req.body.status);
        if (checked.error) {
          return res.status(400).json({ error: checked.error });
        }
        status = checked.value;
      }

      if (req.body?.payload !== undefined) {
        const checked = validatePayload(req.body.payload);
        if (checked.error) {
          return res.status(400).json({ error: checked.error });
        }
        payload = checked.value;
      }


      const result = await query(
        `UPDATE business_workspace_records
         SET title = COALESCE($3, title),
             status = COALESCE($4, status),
             payload = CASE
               WHEN $5::jsonb IS NULL THEN payload
               ELSE $5::jsonb
             END,
             updated_at = NOW()
         WHERE tenant_id = $1 AND id = $2
         RETURNING id, record_type, title, status, payload,
                   created_at, updated_at`,
        [
          req.tenant.id,
          req.params.id,
          title,
          status,
          payload === undefined ? null : JSON.stringify(payload)
        ]
      );

      if (!result.rowCount) {
        return res.status(404).json({ error: 'Record not found' });
      }

      res.json({ record: result.rows[0] });
    } catch (e) {
      fail(res, e);
    }
  });

  // DELETE RECORD
  app.delete('/api/admin/workspace/records/:id', ...guard, async (req, res) => {
    try {
      const result = await query(
        `DELETE FROM business_workspace_records
         WHERE tenant_id = $1 AND id = $2
         RETURNING id`,
        [req.tenant.id, req.params.id]
      );

      if (!result.rowCount) {
        return res.status(404).json({ error: 'Record not found' });
      }

      res.json({ deleted: true, id: result.rows[0].id });
    } catch (e) {
      fail(res, e);
    }
  });

  // SUMMARY
  app.get('/api/admin/workspace/summary', ...guard, async (req, res) => {
    try {
      const result = await query(
        `SELECT
           record_type,
           COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE status = 'open')::int AS open,
           COUNT(*) FILTER (WHERE status = 'completed')::int AS completed
         FROM business_workspace_records
         WHERE tenant_id = $1
         GROUP BY record_type
         ORDER BY record_type`,
        [req.tenant.id]
      );

      res.json({ summary: result.rows });
    } catch (e) {
      fail(res, e);
    }
  });
}

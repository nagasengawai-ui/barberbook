import { query, transaction } from '../../db/index.js';

const BUSINESS_PRESETS = {
  barber: {
    label: 'Barber Shop',
    industry: 'personal_care',
    staffLabel: 'Barbers',
    serviceLabel: 'Services',
    resourceLabel: 'Chairs'
  },
  salon: {
    label: 'Salon',
    industry: 'personal_care',
    staffLabel: 'Stylists',
    serviceLabel: 'Services',
    resourceLabel: 'Chairs'
  },
  beauty: {
    label: 'Beauty Studio',
    industry: 'personal_care',
    staffLabel: 'Professionals',
    serviceLabel: 'Treatments',
    resourceLabel: 'Rooms'
  },
  spa: {
    label: 'Spa & Wellness',
    industry: 'wellness',
    staffLabel: 'Therapists',
    serviceLabel: 'Treatments',
    resourceLabel: 'Rooms'
  },
  clinic: {
    label: 'Clinic',
    industry: 'healthcare',
    staffLabel: 'Doctors',
    serviceLabel: 'Consultations',
    resourceLabel: 'Consultation Rooms'
  },
  dental: {
    label: 'Dental Clinic',
    industry: 'healthcare',
    staffLabel: 'Dentists',
    serviceLabel: 'Procedures',
    resourceLabel: 'Dental Chairs'
  },
  physiotherapy: {
    label: 'Physiotherapy',
    industry: 'healthcare',
    staffLabel: 'Physiotherapists',
    serviceLabel: 'Sessions',
    resourceLabel: 'Treatment Rooms'
  },
  consulting: {
    label: 'Consulting Business',
    industry: 'professional_services',
    staffLabel: 'Consultants',
    serviceLabel: 'Appointments',
    resourceLabel: 'Meeting Rooms'
  },
  lawyer: {
    label: 'Lawyer / Advocate',
    industry: 'professional_services',
    staffLabel: 'Professionals',
    serviceLabel: 'Consultations',
    resourceLabel: 'Meeting Rooms'
  },
  accountant: {
    label: 'CA / Accountant',
    industry: 'professional_services',
    staffLabel: 'Professionals',
    serviceLabel: 'Consultations',
    resourceLabel: 'Meeting Rooms'
  },
  architect: {
    label: 'Architect',
    industry: 'professional_services',
    staffLabel: 'Architects',
    serviceLabel: 'Consultations',
    resourceLabel: 'Meeting Rooms'
  },
  other_professional: {
    label: 'Other Professional',
    industry: 'professional_services',
    staffLabel: 'Professionals',
    serviceLabel: 'Appointments',
    resourceLabel: 'Meeting Rooms'
  },
  education: {
    label: 'Classes & Coaching',
    industry: 'education',
    staffLabel: 'Teachers',
    serviceLabel: 'Classes',
    resourceLabel: 'Classrooms'
  },
  fitness: {
    label: 'Gym & Fitness',
    industry: 'fitness',
    staffLabel: 'Trainers',
    serviceLabel: 'Sessions',
    resourceLabel: 'Training Areas'
  },
  repair: {
    label: 'Repair & Maintenance',
    industry: 'automotive',
    staffLabel: 'Technicians',
    serviceLabel: 'Jobs',
    resourceLabel: 'Work Bays'
  },
  home_services: {
    label: 'Home Services',
    industry: 'home_services',
    staffLabel: 'Technicians',
    serviceLabel: 'Services',
    resourceLabel: 'Equipment'
  },
  nail_studio: {
    label: 'Nail Studio',
    industry: 'personal_care',
    staffLabel: 'Nail Artists',
    serviceLabel: 'Nail Services',
    resourceLabel: 'Stations'
  },
  yoga: {
    label: 'Yoga Studio',
    industry: 'fitness',
    staffLabel: 'Yoga Instructors',
    serviceLabel: 'Yoga Classes',
    resourceLabel: 'Practice Areas'
  },
  tutor: {
    label: 'Private Tutor',
    industry: 'education',
    staffLabel: 'Tutors',
    serviceLabel: 'Lessons',
    resourceLabel: 'Classrooms'
  },
  academy: {
    label: 'Training Academy',
    industry: 'education',
    staffLabel: 'Trainers',
    serviceLabel: 'Courses',
    resourceLabel: 'Classrooms'
  },
  photographer: {
    label: 'Photography Studio',
    industry: 'professional_services',
    staffLabel: 'Photographers',
    serviceLabel: 'Photo Sessions',
    resourceLabel: 'Studios'
  },
  pet_care: {
    label: 'Pet Care',
    industry: 'other_services',
    staffLabel: 'Pet Care Professionals',
    serviceLabel: 'Pet Services',
    resourceLabel: 'Care Areas'
  },
  other_services: {
    label: 'Other Services',
    industry: 'other_services',
    staffLabel: 'Team Members',
    serviceLabel: 'Services',
    resourceLabel: 'Resources'
  }
};

export function getBusinessPreset(businessType) {
  return BUSINESS_PRESETS[businessType] || null;
}

const validId = value =>
  typeof value === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

const cleanString = (value, max = 160) =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

const sendError = (res, error) => {
  console.error('Universal business API:', error.message);
  res.status(error.status || 500).json({
    error: error.status ? error.message : 'Something went wrong',
    ...(error.code ? { code: error.code } : {})
  });
};

export function registerUniversalRoutes(app, {
  authenticate,
  requireTenant,
  checkTenant,
  requireOwner,
  requireActiveSubscription
}) {
  const ownerMiddleware = [
    authenticate,
    requireTenant,
    checkTenant,
    requireOwner,
    requireActiveSubscription
  ];

  const enforcePlanLimit = async (client, tenantId, key, table, where, label) => {
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext($1))",
      ["plan-limit:" + tenantId + ":" + key]
    );

    const plan = await client.query(`
      SELECT p.limits
      FROM subscriptions s
      JOIN plans p ON p.id = s.plan_id
      WHERE s.tenant_id = $1
        AND s.status = 'active'
        AND s.start_at <= NOW()
        AND s.end_at > NOW()
      ORDER BY s.end_at DESC, s.created_at DESC
      LIMIT 1
    `, [tenantId]);

    const rawLimit = plan.rows[0]?.limits?.[key];
    const limit = rawLimit === undefined || rawLimit === null
      ? null
      : Number(rawLimit);

    if (limit !== null && (!Number.isInteger(limit) || limit < -1)) {
      const error = new Error("Invalid " + key + " limit in subscription plan");
      error.status = 500;
      throw error;
    }

    const count = await client.query(
      "SELECT COUNT(*)::int AS total FROM " + table +
      " WHERE tenant_id = $1 " + where,
      [tenantId]
    );

    const current = count.rows[0].total;

    if (limit !== null && limit !== -1 && current >= limit) {
      const error = new Error("Your plan allows a maximum of " + limit + " " + label);
      error.status = 403;
      error.code = "PLAN_LIMIT_REACHED";
      throw error;
    }
  };
  // Available business categories
  app.get('/api/admin/business/presets', ...ownerMiddleware, (req, res) => {
    res.json({
      presets: Object.entries(BUSINESS_PRESETS).map(([key, value]) => ({
        id: key,
        ...value
      }))
    });
  });

  // Get or create business profile
  app.get('/api/admin/business/profile', ...ownerMiddleware, async (req, res) => {
    try {
      const tenantId = req.auth.tenantId;

      const result = await query(
        `SELECT *
         FROM business_profiles
         WHERE tenant_id = $1`,
        [tenantId]
      );

      if (result.rowCount) {
        return res.json({ profile: result.rows[0] });
      }

      const created = await query(
        `INSERT INTO business_profiles
          (tenant_id, business_type, industry)
         VALUES ($1, 'barber', 'personal_care')
         RETURNING *`,
        [tenantId]
      );

      res.json({ profile: created.rows[0] });
    } catch (error) {
      sendError(res, error);
    }
  });

  // Update business profile
  app.put('/api/admin/business/profile', ...ownerMiddleware, async (req, res) => {
    try {
      const tenantId = req.auth.tenantId;
      const {
        businessType,
        displayName,
        description,
        timezone,
        currency,
        bookingMode,
        bookingSettings,
        customFields
      } = req.body || {};

      if (!BUSINESS_PRESETS[businessType]) {
        return res.status(400).json({ error: 'Invalid business type' });
      }

      if (
        bookingMode !== undefined &&
        !['instant', 'approval'].includes(bookingMode)
      ) {
        return res.status(400).json({ error: 'Invalid booking mode' });
      }

      if (
        timezone !== undefined &&
        (typeof timezone !== 'string' || timezone.length > 80)
      ) {
        return res.status(400).json({ error: 'Invalid timezone' });
      }

      if (
        currency !== undefined &&
        !/^[A-Z]{3}$/.test(currency)
      ) {
        return res.status(400).json({ error: 'Invalid currency' });
      }

      if (
        bookingSettings !== undefined &&
        (!bookingSettings || typeof bookingSettings !== 'object' ||
          Array.isArray(bookingSettings))
      ) {
        return res.status(400).json({ error: 'Invalid booking settings' });
      }

      if (
        customFields !== undefined &&
        (!Array.isArray(customFields) || customFields.length > 50)
      ) {
        return res.status(400).json({ error: 'Invalid custom fields' });
      }

      const preset = BUSINESS_PRESETS[businessType];

      const result = await query(
        `INSERT INTO business_profiles (
          tenant_id, business_type, industry, display_name,
          description, timezone, currency, booking_mode,
          booking_settings, custom_fields, updated_at
        )
        VALUES (
          $1,$2,$3,$4,$5,
          COALESCE($6, 'Asia/Kolkata'),
          COALESCE($7, 'INR'),
          COALESCE($8, 'instant'),
          COALESCE($9::jsonb, '{}'::jsonb),
          COALESCE($10::jsonb, '[]'::jsonb),
          NOW()
        )
        ON CONFLICT (tenant_id)
        DO UPDATE SET
          business_type = EXCLUDED.business_type,
          industry = EXCLUDED.industry,
          display_name = EXCLUDED.display_name,
          description = EXCLUDED.description,
          timezone = EXCLUDED.timezone,
          currency = EXCLUDED.currency,
          booking_mode = EXCLUDED.booking_mode,
          booking_settings = EXCLUDED.booking_settings,
          custom_fields = EXCLUDED.custom_fields,
          updated_at = NOW()
        RETURNING *`,
        [
          tenantId,
          businessType,
          preset.industry,
          cleanString(displayName, 180) || preset.label,
          cleanString(description, 2000) || null,
          timezone || null,
          currency || null,
          bookingMode || null,
          bookingSettings === undefined ? null : JSON.stringify(bookingSettings),
          customFields === undefined ? null : JSON.stringify(customFields)
        ]
      );

      res.json({ message: 'Business profile saved', profile: result.rows[0] });
    } catch (error) {
      sendError(res, error);
    }
  });

  // List branches
  app.get('/api/admin/business/branches', ...ownerMiddleware, async (req, res) => {
    try {
      const result = await query(
        `SELECT *
         FROM business_branches
         WHERE tenant_id = $1
         ORDER BY is_default DESC, created_at ASC`,
        [req.auth.tenantId]
      );

      res.json({ branches: result.rows });
    } catch (error) {
      sendError(res, error);
    }
  });

  // Create branch
  app.post('/api/admin/business/branches', ...ownerMiddleware, async (req, res) => {
    try {
      const tenantId = req.auth.tenantId;
      const body = req.body || {};
      const name = cleanString(body.name);

      if (!name) {
        return res.status(400).json({ error: 'Branch name is required' });
      }

      const result = await transaction(async client => {
        const count = await client.query(
          `SELECT COUNT(*)::int AS total
           FROM business_branches
           WHERE tenant_id = $1`,
          [tenantId]
        );

        await enforcePlanLimit(client, tenantId, 'branches', 'business_branches', '', 'branches');


        const isFirst = count.rows[0].total === 0;

        return client.query(
          `INSERT INTO business_branches (
            tenant_id, name, code, phone, email, address,
            city, state, postal_code, country, timezone,
            is_default, settings
          )
          VALUES (
            $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb
          )
          RETURNING *`,
          [
            tenantId,
            name,
            cleanString(body.code, 30) || null,
            cleanString(body.phone, 30) || null,
            cleanString(body.email, 180) || null,
            cleanString(body.address, 1000) || null,
            cleanString(body.city, 100) || null,
            cleanString(body.state, 100) || null,
            cleanString(body.postalCode, 20) || null,
            cleanString(body.country, 2).toUpperCase() || 'IN',
            cleanString(body.timezone, 80) || 'Asia/Kolkata',
            body.isDefault === true || isFirst,
            JSON.stringify({})
          ]
        );
      });

      res.status(201).json({
        message: 'Branch created',
        branch: result.rows[0]
      });
    } catch (error) {
      sendError(res, error);
    }
  });

  // Update branch
  app.patch('/api/admin/business/branches/:id', ...ownerMiddleware, async (req, res) => {
    try {
      const tenantId = req.auth.tenantId;
      const id = req.params.id;
      const body = req.body || {};

      if (!validId(id)) {
        return res.status(400).json({ error: 'Invalid branch ID' });
      }

      const existing = await query(
        `SELECT * FROM business_branches
         WHERE tenant_id = $1 AND id = $2`,
        [tenantId, id]
      );

      if (!existing.rowCount) {
        return res.status(404).json({ error: 'Branch not found' });
      }

      const current = existing.rows[0];

      const result = await query(
        `UPDATE business_branches SET
          name = $3,
          phone = $4,
          email = $5,
          address = $6,
          city = $7,
          state = $8,
          postal_code = $9,
          timezone = $10,
          active = $11,
          updated_at = NOW()
         WHERE tenant_id = $1 AND id = $2
         RETURNING *`,
        [
          tenantId,
          id,
          body.name === undefined ? current.name : cleanString(body.name),
          body.phone === undefined ? current.phone : cleanString(body.phone, 30),
          body.email === undefined ? current.email : cleanString(body.email, 180),
          body.address === undefined ? current.address : cleanString(body.address, 1000),
          body.city === undefined ? current.city : cleanString(body.city, 100),
          body.state === undefined ? current.state : cleanString(body.state, 100),
          body.postalCode === undefined ? current.postal_code : cleanString(body.postalCode, 20),
          body.timezone === undefined ? current.timezone : cleanString(body.timezone, 80),
          body.active === undefined ? current.active : body.active === true
        ]
      );

      res.json({ branch: result.rows[0] });
    } catch (error) {
      sendError(res, error);
    }
  });

  // List resources
  app.get('/api/admin/business/resources', ...ownerMiddleware, async (req, res) => {
    try {
      const result = await query(
        `SELECT r.*, b.name AS branch_name
         FROM business_resources r
         LEFT JOIN business_branches b
           ON b.id = r.branch_id AND b.tenant_id = r.tenant_id
         WHERE r.tenant_id = $1
         ORDER BY r.created_at DESC`,
        [req.auth.tenantId]
      );

      res.json({ resources: result.rows });
    } catch (error) {
      sendError(res, error);
    }
  });

  // Create resource
  app.post('/api/admin/business/resources', ...ownerMiddleware, async (req, res) => {
    try {
      const tenantId = req.auth.tenantId;
      const body = req.body || {};
      const name = cleanString(body.name);
      const resourceType = cleanString(body.resourceType, 60) || 'room';
      const capacity = Number(body.capacity || 1);

      if (!name || !Number.isInteger(capacity) || capacity < 1 || capacity > 10000) {
        return res.status(400).json({ error: 'Valid name and capacity are required' });
      }

      if (body.branchId && !validId(body.branchId)) {
        return res.status(400).json({ error: 'Invalid branch ID' });
      }

      if (body.branchId) {
        const branch = await query(
          `SELECT id FROM business_branches
           WHERE id = $1 AND tenant_id = $2 AND active = TRUE`,
          [body.branchId, tenantId]
        );

        if (!branch.rowCount) {
          return res.status(400).json({ error: 'Branch not found or inactive' });
        }
      }

      const result = await transaction(async client => {
        await enforcePlanLimit(client, tenantId, 'resources', 'business_resources', 'AND active = TRUE', 'resources');
        return client.query(
        `INSERT INTO business_resources (
          tenant_id, branch_id, name, resource_type,
          description, capacity, availability, metadata
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb)
        RETURNING *`,
        [
          tenantId,
          body.branchId || null,
          name,
          resourceType,
          cleanString(body.description, 1000) || null,
          capacity,
          JSON.stringify({}),
          JSON.stringify(body.metadata && typeof body.metadata === 'object' && !Array.isArray(body.metadata) ? body.metadata : {})
        ]
      );
      });

      res.status(201).json({
        message: 'Resource created',
        resource: result.rows[0]
      });
    } catch (error) {
      sendError(res, error);
    }
  });

  // Update resource
  app.patch('/api/admin/business/resources/:id', ...ownerMiddleware, async (req, res) => {
    try {
      const tenantId = req.auth.tenantId;
      const id = req.params.id;
      const body = req.body || {};

      if (!validId(id)) {
        return res.status(400).json({ error: 'Invalid resource ID' });
      }

      const currentResult = await query(
        `SELECT * FROM business_resources
         WHERE id = $1 AND tenant_id = $2`,
        [id, tenantId]
      );

      if (!currentResult.rowCount) {
        return res.status(404).json({ error: 'Resource not found' });
      }

      const current = currentResult.rows[0];
      const branchId = body.branchId === undefined ? current.branch_id : body.branchId;

      if (branchId && !validId(branchId)) {
        return res.status(400).json({ error: 'Invalid branch ID' });
      }

      if (branchId) {
        const branch = await query(
          `SELECT id FROM business_branches
           WHERE id = $1 AND tenant_id = $2`,
          [branchId, tenantId]
        );

        if (!branch.rowCount) {
          return res.status(400).json({ error: 'Branch does not belong to this business' });
        }
      }

      const result = await query(
        `UPDATE business_resources SET
          branch_id = $3,
          name = $4,
          resource_type = $5,
          description = $6,
          capacity = $7,
          active = $8,
          updated_at = NOW()
         WHERE id = $1 AND tenant_id = $2
         RETURNING *`,
        [
          id,
          tenantId,
          branchId,
          body.name === undefined ? current.name : cleanString(body.name),
          body.resourceType === undefined ? current.resource_type : cleanString(body.resourceType, 60),
          body.description === undefined ? current.description : cleanString(body.description, 1000),
          body.capacity === undefined ? current.capacity : Number(body.capacity),
          body.active === undefined ? current.active : body.active === true
        ]
      );

      res.json({ resource: result.rows[0] });
    } catch (error) {
      sendError(res, error);
    }
  });
}

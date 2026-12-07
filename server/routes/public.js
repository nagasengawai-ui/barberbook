import { query } from '../db/index.js';
import { asyncRoute } from '../middleware/asyncRoute.js';
import { publicLimiter } from '../middleware/rateLimiters.js';
import { checkSubscription } from '../services/subscriptionService.js';
import { isUuid } from '../utils/validation.js';

export function registerPublicRoutes(app) {
  app.get('/api/public/:slug', publicLimiter, asyncRoute(async (req, res) => {
    const shopResult = await query(
      `SELECT id, name, slug, phone, address, logo_url
       FROM tenants
       WHERE slug = $1 AND status = 'active'`,
      [req.params.slug]
    );

    if (!shopResult.rowCount) {
      return res.status(404).json({ error: 'Shop not found' });
    }

    const shop = shopResult.rows[0];
    const subscription = await checkSubscription(shop.id);

    if (!subscription.active) {
      return res.status(403).json({
        error: 'Shop booking is currently unavailable'
      });
    }

    const [settingsResult, servicesResult, addonsResult] = await Promise.all([
      query(
        'SELECT settings FROM shop_settings WHERE tenant_id = $1',
        [shop.id]
      ),
      query(
        `SELECT id, name, description, price, duration, duration_minutes, buffer_minutes, category
         FROM services
         WHERE tenant_id = $1 AND active = TRUE
         ORDER BY name`,
        [shop.id]
      ),
      query(
        `SELECT id, name, description, price
         FROM addons
         WHERE tenant_id = $1 AND active = TRUE
         ORDER BY name`,
        [shop.id]
      )
    ]);

    const [branchesResult, staffResult, resourcesResult, businessProfileResult] = await Promise.all([
      query(
        `SELECT id, name, address, city, is_default
         FROM business_branches
         WHERE tenant_id = $1 AND active = TRUE
         ORDER BY is_default DESC, name ASC`,
        [shop.id]
      ),
      query(
        `SELECT
           s.id,
           s.name,
           s.role,
           COALESCE(
             array_agg(ss.service_id) FILTER (WHERE ss.service_id IS NOT NULL),
             ARRAY[]::uuid[]
           ) AS service_ids
         FROM staff s
         LEFT JOIN staff_services ss
           ON ss.staff_id = s.id AND ss.tenant_id = s.tenant_id
         WHERE s.tenant_id = $1 AND s.active = TRUE
         GROUP BY s.id
         ORDER BY s.name ASC`,
        [shop.id]
      ),
      query(
        `SELECT
           r.id,
           r.name,
           r.resource_type,
           r.capacity,
           r.branch_id,
           COALESCE(
             array_agg(sr.service_id) FILTER (WHERE sr.service_id IS NOT NULL),
             ARRAY[]::uuid[]
           ) AS service_ids
         FROM business_resources r
         LEFT JOIN service_resources sr
           ON sr.resource_id = r.id AND sr.tenant_id = r.tenant_id
         WHERE r.tenant_id = $1 AND r.active = TRUE
         GROUP BY r.id
         ORDER BY r.name ASC`,
        [shop.id]
      ),
      query(
        `SELECT bp.business_type, bp.industry, bp.display_name, bp.description, bp.currency,
                pub.cover_url, pub.website_url, pub.business_email, pub.whatsapp_number,
                pub.established_year, pub.locality, pub.city, pub.state, pub.country,
                pub.postal_code, pub.maps_url, pub.instagram_url, pub.facebook_url,
                pub.youtube_url, pub.linkedin_url, pub.x_url, pub.business_hours,
                pub.gallery, pub.profile_visibility
         FROM business_profiles bp
         LEFT JOIN business_public_profiles pub ON pub.tenant_id = bp.tenant_id
         WHERE bp.tenant_id = $1`,
        [shop.id]
      )
    ]);

    const storedSettings = settingsResult.rows[0]?.settings || {};
    const publicSettings = Object.fromEntries(
      [
        'shopName',
        'logoImage',
        'tagline',
        'address',
        'phone',
        'whatsapp',
        'openingHours',
        'paymentMode',
        'bookingFee',
        'upiId',
        'upiQrUrl'
      ]
        .filter(key => Object.hasOwn(storedSettings, key))
        .map(key => [key, storedSettings[key]])
    );
    res.json({
      shop,
      businessProfile: businessProfileResult.rows[0] || null,
      settings: publicSettings,
      services: servicesResult.rows,
      addons: addonsResult.rows,
      branches: branchesResult.rows,
      staff: staffResult.rows,
      resources: resourcesResult.rows
    });
  }));

  app.get(
    '/api/public/:slug/availability',
    publicLimiter,
    asyncRoute(async (req, res) => {
      const { slug } = req.params;
      const { date, serviceId, branchId, staffId, resourceId } = req.query;

      for (const [field, value] of Object.entries({ branchId, staffId, resourceId })) {
        if (value && !isUuid(String(value))) {
          return res.status(400).json({ error: `Invalid ${field}` });
        }
      }

      if (
        typeof date !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        new Date(`${date}T00:00:00.000Z`).toISOString().slice(0, 10) !== date
      ) {
        return res.status(400).json({
          error: 'A valid date in YYYY-MM-DD format is required'
        });
      }

      const tenantResult = await query(
        `SELECT id FROM tenants
         WHERE slug = $1 AND status = 'active'`,
        [slug]
      );

      if (!tenantResult.rowCount) {
        return res.status(404).json({ error: 'Shop not found' });
      }

      const tenantId = tenantResult.rows[0].id;
      const subscription = await checkSubscription(tenantId);

      if (!subscription.active) {
        return res.status(403).json({
          error: 'Shop subscription inactive'
        });
      }

      const settingsResult = await query(
        `SELECT settings FROM shop_settings WHERE tenant_id = $1`,
        [tenantId]
      );

      const settings = settingsResult.rows[0]?.settings || {};
      const maxPerSlot = Math.min(20, Math.max(1, Number(settings.maxBookingsPerSlot || 3)));

      let durationMinutes = 30;
      let bufferMinutes = 0;

      if (serviceId) {
        const serviceResult = await query(
          `SELECT duration_minutes, buffer_minutes
           FROM services
           WHERE tenant_id = $1
             AND id = $2
             AND active = TRUE`,
          [tenantId, serviceId]
        );

        if (!serviceResult.rowCount) {
          return res.status(400).json({
            error: 'Selected service is unavailable'
          });
        }

        durationMinutes = Math.max(
          1,
          Math.min(1440, Number(serviceResult.rows[0].duration_minutes || 30))
        );

        bufferMinutes = Math.max(
          0,
          Math.min(240, Number(serviceResult.rows[0].buffer_minutes || 0))
        );
      }

      if (branchId) {
        const branchCheck = await query(
          `SELECT id FROM business_branches
           WHERE id = $1 AND tenant_id = $2 AND active = TRUE`,
          [branchId, tenantId]
        );
        if (!branchCheck.rowCount) {
          return res.status(400).json({ error: 'Selected branch is unavailable' });
        }
      }

      if (staffId) {
        const staffCheck = await query(
          `SELECT id FROM staff
           WHERE id = $1 AND tenant_id = $2 AND active = TRUE`,
          [staffId, tenantId]
        );
        if (!staffCheck.rowCount) {
          return res.status(400).json({ error: 'Selected staff member is unavailable' });
        }

        if (serviceId) {
          const staffRules = await query(
            `SELECT
               EXISTS(
                 SELECT 1 FROM staff_services
                 WHERE tenant_id = $1 AND service_id = $2
               ) AS has_rules,
               EXISTS(
                 SELECT 1 FROM staff_services
                 WHERE tenant_id = $1 AND service_id = $2 AND staff_id = $3
               ) AS allowed`,
            [tenantId, serviceId, staffId]
          );
          if (staffRules.rows[0].has_rules && !staffRules.rows[0].allowed) {
            return res.status(400).json({ error: 'Staff member cannot perform this service' });
          }
        }
      }

      let selectedResourceCapacity = 1;
      if (resourceId) {
        const resourceCheck = await query(
          `SELECT id, capacity
           FROM business_resources
           WHERE id = $1 AND tenant_id = $2 AND active = TRUE
             AND (branch_id IS NULL OR branch_id IS NOT DISTINCT FROM $3::uuid)`,
          [resourceId, tenantId, branchId || null]
        );
        if (!resourceCheck.rowCount) {
          return res.status(400).json({ error: 'Selected resource is unavailable for this branch' });
        }
        selectedResourceCapacity = Math.max(1, Number(resourceCheck.rows[0].capacity || 1));

        if (serviceId) {
          const resourceRules = await query(
            `SELECT
               EXISTS(
                 SELECT 1 FROM service_resources
                 WHERE tenant_id = $1 AND service_id = $2
               ) AS has_rules,
               EXISTS(
                 SELECT 1 FROM service_resources
                 WHERE tenant_id = $1 AND service_id = $2 AND resource_id = $3
               ) AS allowed`,
            [tenantId, serviceId, resourceId]
          );
          if (resourceRules.rows[0].has_rules && !resourceRules.rows[0].allowed) {
            return res.status(400).json({ error: 'Resource is not configured for this service' });
          }
        }
      }

      const bookingsResult = await query(
        `SELECT
           EXTRACT(HOUR FROM booking_time)::int * 60
             + EXTRACT(MINUTE FROM booking_time)::int AS start_minutes,
           COALESCE(
             EXTRACT(HOUR FROM appointment_end_time)::int * 60
               + EXTRACT(MINUTE FROM appointment_end_time)::int,
             EXTRACT(HOUR FROM booking_time)::int * 60
               + EXTRACT(MINUTE FROM booking_time)::int + 30
           ) AS end_minutes,
           COALESCE(buffer_minutes, 0)::int AS buffer_minutes,
           branch_id,
           staff_id,
           resource_id
         FROM bookings
         WHERE tenant_id = $1
           AND booking_date = $2
           AND status NOT IN ('cancelled', 'rejected')`,
        [tenantId, date]
      );

      const existingBookings = bookingsResult.rows.map(row => ({
        start: Number(row.start_minutes),
        end: Number(row.end_minutes) + Number(row.buffer_minutes || 0),
        branchId: row.branch_id,
        staffId: row.staff_id,
        resourceId: row.resource_id
      }));

      const slots = [];

      // Preserve the existing public slot grid: 09:00 to 20:30.
      for (let minutes = 9 * 60; minutes <= 20 * 60 + 30; minutes += 30) {
        const candidateStart = minutes;
        const candidateEnd = minutes + durationMinutes + bufferMinutes;

        const overlapping = existingBookings.filter(existing =>
          existing.start < candidateEnd &&
          existing.end > candidateStart
        );

        const branchBookings = branchId
          ? overlapping.filter(existing => existing.branchId === branchId)
          : overlapping;

        const booked = branchBookings.length;
        const staffConflict = Boolean(staffId) &&
          overlapping.some(existing => existing.staffId === staffId);

        const resourceBooked = resourceId
          ? overlapping.filter(existing => existing.resourceId === resourceId).length
          : 0;

        const remaining = Math.max(0, maxPerSlot - booked);
        const resourceAvailable = !resourceId ||
          resourceBooked < selectedResourceCapacity;

        slots.push({
          time:
            String(Math.floor(minutes / 60)).padStart(2, '0') +
            ':' +
            String(minutes % 60).padStart(2, '0'),
          booked,
          capacity: maxPerSlot,
          remaining,
          available: remaining > 0 && !staffConflict && resourceAvailable
        });
      }

      res.json({
        date,
        durationMinutes,
        bufferMinutes,
        capacityPerSlot: maxPerSlot,
        selected: {
          branchId: branchId || null,
          staffId: staffId || null,
          resourceId: resourceId || null
        },
        slots
      });
    })
  );
  // Public marketplace business directory
  app.get(
    '/api/marketplace/businesses',
    publicLimiter,
    asyncRoute(async (req, res) => {
      const {
        q = '',
        category = '',
        city = '',
        state = '',
        country = '',
        page: pageInput = '1',
        limit: limitInput = '12',
        sort = 'newest'
      } = req.query;

      const page = Math.max(1, Number.parseInt(pageInput, 10) || 1);
      const limit = Math.min(50, Math.max(1, Number.parseInt(limitInput, 10) || 12));
      const offset = (page - 1) * limit;

      const values = [];
      const filters = [];

      const addValue = (value) => {
        values.push(value);
        return `$${values.length}`;
      };

      if (String(q).trim()) {
        const p = addValue(`%${String(q).trim()}%`);
        filters.push(`(
          t.name ILIKE ${p}
          OR COALESCE(bp.display_name, '') ILIKE ${p}
          OR COALESCE(bp.description, '') ILIKE ${p}
          OR COALESCE(bp.business_type, '') ILIKE ${p}
          OR COALESCE(bp.industry, '') ILIKE ${p}
          OR COALESCE(t.address, '') ILIKE ${p}
          OR COALESCE(branch.city, '') ILIKE ${p}
        )`);
      }

      if (String(category).trim()) {
        const p = addValue(String(category).trim());
        filters.push(`(
          LOWER(COALESCE(bp.business_type, '')) = LOWER(${p})
          OR LOWER(COALESCE(bp.industry, '')) = LOWER(${p})
        )`);
      }

      if (String(city).trim()) {
        const p = addValue(`%${String(city).trim()}%`);
        filters.push(`COALESCE(branch.city, '') ILIKE ${p}`);
      }

      if (String(state).trim()) {
        const p = addValue(`%${String(state).trim()}%`);
        filters.push(`COALESCE(branch.state, '') ILIKE ${p}`);
      }

      if (String(country).trim()) {
        const p = addValue(String(country).trim());
        filters.push(`LOWER(COALESCE(branch.country, 'IN')) = LOWER(${p})`);
      }

      const whereClause = [
        "t.status = 'active'",
        ...filters
      ].join(' AND ');

      const fromClause = `
        FROM tenants t
        LEFT JOIN business_profiles bp
          ON bp.tenant_id = t.id
        LEFT JOIN business_public_profiles pub
          ON pub.tenant_id = t.id
        LEFT JOIN LATERAL (
          SELECT city, state, country, address
          FROM business_branches
          WHERE tenant_id = t.id AND active = TRUE
          ORDER BY is_default DESC, name ASC
          LIMIT 1
        ) branch ON TRUE
        LEFT JOIN LATERAL (
          SELECT
            u.name AS owner_name,
            opd.avatar_url AS owner_avatar_url,
            opd.designation AS owner_designation
          FROM users u
          LEFT JOIN owner_profile_details opd
            ON opd.user_id = u.id
            AND opd.tenant_id = u.tenant_id
          WHERE u.tenant_id = t.id
            AND u.role = 'owner'
            AND u.active = TRUE
          ORDER BY u.created_at ASC
          LIMIT 1
        ) owner ON TRUE
        LEFT JOIN LATERAL (
          SELECT
            ROUND(AVG(r.rating)::numeric, 1) AS average_rating,
            COUNT(*)::int AS review_count
          FROM customer_reviews r
          WHERE r.tenant_id = t.id
            AND r.status = 'approved'
        ) review_summary ON TRUE
        WHERE ${whereClause}
      `;

      const orderBy = sort === 'name'
        ? 'LOWER(COALESCE(bp.display_name, t.name)) ASC'
        : 't.created_at DESC';

      const countResult = await query(
        `SELECT COUNT(*)::int AS total ${fromClause}`,
        values
      );

      const listValues = [...values, limit, offset];

      const businessesResult = await query(
        `
          SELECT
            t.id,
            t.name,
            t.slug,
            t.phone,
            COALESCE(branch.address, t.address) AS address,
            t.logo_url,

            pub.cover_url,
            t.created_at,
            owner.owner_name,
            owner.owner_avatar_url,
            owner.owner_designation,
            review_summary.average_rating,
            review_summary.review_count,
            COALESCE(NULLIF(bp.display_name, ''), t.name) AS display_name,
            bp.business_type,
            bp.industry,
            bp.description,
            branch.city,
            branch.state,
            COALESCE(branch.country, 'IN') AS country,
            (
              SELECT COUNT(*)::int
              FROM services s
              WHERE s.tenant_id = t.id AND s.active = TRUE
            ) AS service_count,
            (
              SELECT MIN(s.price)
              FROM services s
              WHERE s.tenant_id = t.id AND s.active = TRUE
            ) AS starting_price
          ${fromClause}
          ORDER BY ${orderBy}
          LIMIT $${listValues.length - 1}
          OFFSET $${listValues.length}
        `,
        listValues
      );

      const total = Number(countResult.rows[0]?.total || 0);

      res.json({
        businesses: businessesResult.rows,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
          hasNextPage: offset + businessesResult.rows.length < total,
          hasPreviousPage: page > 1
        }
      });
    })
  );
}

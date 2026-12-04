import { query, getClient } from '../../db/index.js';
import { enqueueBookingNotifications } from '../../services/bookingNotificationEngine.js';

export function registerAdvancedRoutes(app, middleware) {
  const {
    authenticate,
    requireTenant,
    checkTenant,
    requireOwner,
    requireActiveSubscription
  } = middleware;

  const access = [
    authenticate,
    requireTenant,
    checkTenant,
    requireOwner,
    requireActiveSubscription
  ];

  const asyncRoute = fn => (req, res, next) =>
    Promise.resolve(fn(req, res, next)).catch(next);

  // CUSTOMER CRM LIST
  app.get('/api/admin/customers', ...access, asyncRoute(async (req, res) => {
    const search = String(req.query.q || '').trim();
    const result = await query(`
      SELECT
        b.phone,
        MAX(b.customer_name) AS customer_name,
        MAX(b.email) AS email,
        COUNT(*)::int AS total_bookings,
        COUNT(*) FILTER (WHERE b.status = 'completed')::int AS completed_bookings,
        COALESCE(SUM(b.total) FILTER (WHERE b.payment_status = 'paid'), 0) AS total_spent,
        MAX(b.booking_date) FILTER (WHERE b.status = 'completed') AS last_visit,
        cp.notes,
        cp.tags
      FROM bookings b
      LEFT JOIN customer_profiles cp
        ON cp.tenant_id = b.tenant_id AND cp.phone = b.phone
      WHERE b.tenant_id = $1
        AND (
          $2 = ''
          OR b.customer_name ILIKE '%' || $2 || '%'
          OR b.phone ILIKE '%' || $2 || '%'
          OR COALESCE(b.email, '') ILIKE '%' || $2 || '%'
        )
      GROUP BY b.phone, cp.notes, cp.tags
      ORDER BY MAX(b.booking_date) DESC NULLS LAST
      LIMIT 300
    `, [req.auth.tenantId, search]);

    res.json({ customers: result.rows });
  }));

  // CUSTOMER PROFILE + BOOKING HISTORY + NOTES
  app.get('/api/admin/customers/:phone', ...access, asyncRoute(async (req, res) => {
    const tenantId = req.auth.tenantId;
    const phone = req.params.phone;

    const [profile, bookings, notes] = await Promise.all([
      query(
        `SELECT * FROM customer_profiles WHERE tenant_id=$1 AND phone=$2`,
        [tenantId, phone]
      ),
      query(
        `SELECT id, booking_date, booking_time, service_name, barber,
                total, payment_status, status
         FROM bookings
         WHERE tenant_id=$1 AND phone=$2
         ORDER BY booking_date DESC, booking_time DESC
         LIMIT 100`,
        [tenantId, phone]
      ),
      query(
        `SELECT id, note, created_at FROM customer_notes
         WHERE tenant_id=$1 AND phone=$2
         ORDER BY created_at DESC LIMIT 100`,
        [tenantId, phone]
      )
    ]);

    res.json({
      profile: profile.rows[0] || null,
      bookings: bookings.rows,
      notes: notes.rows
    });
  }));

  // UPDATE CUSTOMER PROFILE
  app.put('/api/admin/customers/:phone', ...access, asyncRoute(async (req, res) => {
    const phone = String(req.params.phone || '').trim();
    const customerName = String(req.body.customerName || '').trim();
    const email = String(req.body.email || '').trim();
    const notes = String(req.body.notes || '').trim();

    if (!phone) return res.status(400).json({ error: 'Phone is required.' });

    const result = await query(`
      INSERT INTO customer_profiles
        (tenant_id, phone, customer_name, email, notes, updated_at)
      VALUES ($1,$2,$3,$4,$5,NOW())
      ON CONFLICT (tenant_id, phone)
      DO UPDATE SET
        customer_name=EXCLUDED.customer_name,
        email=EXCLUDED.email,
        notes=EXCLUDED.notes,
        updated_at=NOW()
      RETURNING *
    `, [req.auth.tenantId, phone, customerName || null, email || null, notes]);

    res.json({ profile: result.rows[0] });
  }));

  // ADD CUSTOMER NOTE
  app.post('/api/admin/customers/:phone/notes', ...access, asyncRoute(async (req, res) => {
    const phone = String(req.params.phone || '').trim();
    const note = String(req.body.note || '').trim();

    if (!phone || !note) {
      return res.status(400).json({ error: 'Phone and note are required.' });
    }

    const result = await query(`
      INSERT INTO customer_notes (tenant_id, phone, note)
      VALUES ($1,$2,$3)
      RETURNING *
    `, [req.auth.tenantId, phone, note]);

    res.status(201).json({ note: result.rows[0] });
  }));

  // APPOINTMENT CALENDAR
  app.get('/api/admin/calendar', ...access, asyncRoute(async (req, res) => {
    const from = req.query.from || new Date().toISOString().slice(0, 10);
    const to = req.query.to || from;

    if (from > to) {
      return res.status(400).json({ error: 'Invalid date range.' });
    }

    const result = await query(`
      SELECT id, token, booking_date, booking_time, customer_name,
             phone, email, service_name, barber, total,
             payment_method, payment_status, status
      FROM bookings
      WHERE tenant_id=$1
        AND booking_date BETWEEN $2::date AND $3::date
      ORDER BY booking_date, booking_time
      LIMIT 1000
    `, [req.auth.tenantId, from, to]);

    res.json({ appointments: result.rows });
  }));

  // RESCHEDULE APPOINTMENT
  app.patch('/api/admin/bookings/:id/reschedule', ...access, asyncRoute(async (req, res) => {
    const { bookingDate, bookingTime, barber } = req.body;

    if (!bookingDate || !bookingTime) {
      return res.status(400).json({ error: 'Date and time are required.' });
    }

    const result = await query(`
      UPDATE bookings
      SET booking_date=$3::date,
          booking_time=$4::time,
          barber=$5,
          updated_at=NOW()
      WHERE id=$1 AND tenant_id=$2
        AND status NOT IN ('cancelled','rejected','completed')
      RETURNING *
    `, [
      req.params.id,
      req.auth.tenantId,
      bookingDate,
      bookingTime,
      barber || null
    ]);

    if (!result.rowCount) {
      return res.status(404).json({ error: 'Appointment not found or cannot be rescheduled.' });
    }

    enqueueBookingNotifications(result.rows[0].id, 'booking_rescheduled')
      .catch(error =>
        console.error('[Booking reschedule notification]', error.message)
      );

    res.json({ booking: result.rows[0] });
  }));

  // WALK-IN BOOKING
  app.post('/api/admin/walk-ins', ...access, asyncRoute(async (req, res) => {
    const tenantId = req.auth.tenantId;
    const {
      customerName,
      phone,
      email,
      serviceId,
      bookingDate,
      bookingTime,
      barber
    } = req.body;

    if (!customerName || !phone || !serviceId || !bookingDate || !bookingTime) {
      return res.status(400).json({ error: 'Complete all required fields.' });
    }

    const serviceResult = await query(`
      SELECT id, name, price
      FROM services
      WHERE id=$1 AND tenant_id=$2 AND active=true
    `, [serviceId, tenantId]);

    if (!serviceResult.rowCount) {
      return res.status(400).json({ error: 'Selected service is unavailable.' });
    }

    const service = serviceResult.rows[0];
    const client = await getClient();

    try {
      await client.query('BEGIN');

      // Lock token generation per shop and date.
      await client.query(
        'SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))',
        [String(tenantId), String(bookingDate)]
      );

      const tokenResult = await client.query(`
        SELECT COALESCE(MAX(token), 0) + 1 AS next_token
        FROM bookings
        WHERE tenant_id=$1 AND booking_date=$2::date
      `, [tenantId, bookingDate]);

      const token = Number(tokenResult.rows[0].next_token);

      const inserted = await client.query(`
        INSERT INTO bookings (
          tenant_id, token, booking_date, booking_time,
          customer_name, phone, email, service_id, service_name,
          barber, total, booking_fee, payment_method,
          payment_status, status, addons_json
        )
        VALUES (
          $1,$2,$3::date,$4::time,$5,$6,$7,$8,$9,$10,
          $11,0,'pay_at_shop','pending','confirmed','[]'::jsonb
        )
        RETURNING *
      `, [
        tenantId,
        token,
        bookingDate,
        bookingTime,
        String(customerName).trim(),
        String(phone).trim(),
        email || null,
        service.id,
        service.name,
        barber || null,
        service.price
      ]);

      await client.query('COMMIT');
      res.status(201).json({ booking: inserted.rows[0] });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }));
}


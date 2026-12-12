import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { JWT_SECRET } from '../config/env.js';
import { razorpay } from '../config/razorpay.js';
import { query, transaction } from '../db/index.js';
import { asyncRoute, httpError } from '../middleware/asyncRoute.js';
import { optionalAuthenticateCustomer } from '../middleware/customerAuth.js';
import { paymentLimiter, publicLimiter } from '../middleware/rateLimiters.js';
import { enqueueBookingNotifications } from '../services/bookingNotificationEngine.js';
import { checkSubscription } from '../services/subscriptionService.js';
import { isUuid, validDateTime, validEmail, validPhone, validPrice } from '../utils/validation.js';

export function registerBookingRoutes(app) {
  app.post('/api/bookings', publicLimiter, optionalAuthenticateCustomer, asyncRoute(async (req, res) => {
    const {
      slug,
      serviceId,
      addonIds = [],
      customerName,
      phone,
      email,
      date,
      time,
      barber,
      paymentMethod,
      branchId,
      staffId,
      resourceId,
      customAnswers = {},
      transactionalWhatsappConsent,
      followupWhatsappConsent
    } = req.body;

    if (
      typeof slug !== 'string' ||
      !slug ||
      !serviceId ||
      typeof customerName !== 'string' ||
      !customerName.trim() ||
      !validPhone(phone) ||
      !validDateTime(date, time) ||
      (email && !validEmail(email)) ||
      !Array.isArray(addonIds) ||
      addonIds.length > 30 ||
      (branchId && !isUuid(branchId)) ||
      (staffId && !isUuid(staffId)) ||
      (resourceId && !isUuid(resourceId)) ||
      (!customAnswers || typeof customAnswers !== 'object' || Array.isArray(customAnswers))
    ) {
      return res.status(400).json({
        error: 'Invalid booking details',
        invalidFields: [
          ...(typeof slug !== 'string' || !slug ? ['slug'] : []),
          ...(!serviceId ? ['serviceId'] : []),
          ...(typeof customerName !== 'string' || !customerName.trim() ? ['customerName'] : []),
          ...(!validPhone(phone) ? ['phone'] : []),
          ...(!validDateTime(date, time) ? ['date/time'] : []),
          ...(email && !validEmail(email) ? ['email'] : []),
          ...(!Array.isArray(addonIds) || addonIds.length > 30 ? ['addonIds'] : []),
          ...(branchId && !isUuid(branchId) ? ['branchId'] : []),
          ...(staffId && !isUuid(staffId) ? ['staffId'] : []),
          ...(resourceId && !isUuid(resourceId) ? ['resourceId'] : []),
          ...(!customAnswers || typeof customAnswers !== 'object' || Array.isArray(customAnswers) ? ['customAnswers'] : [])
        ]
      });
    }

    const normalizedPhone = phone.trim();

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

    const bookingTrackingToken = crypto.randomBytes(32).toString('hex');
    const bookingTrackingTokenHash = crypto
      .createHash('sha256')
      .update(bookingTrackingToken)
      .digest('hex');

    const result = await transaction(async client => {
      const serviceResult = await client.query(
        `SELECT id, name, price, duration_minutes, buffer_minutes
         FROM services
         WHERE tenant_id = $1
           AND id = $2
           AND active = TRUE`,
        [tenantId, serviceId]
      );

      if (!serviceResult.rowCount) {
        throw httpError(400, 'Selected service unavailable');
      }

      const service = serviceResult.rows[0];
      const durationMinutes = Math.max(1, Math.min(1440, Number(service.duration_minutes || 30)));
      const bufferMinutes = Math.max(0, Math.min(240, Number(service.buffer_minutes || 0)));

      const [startHour, startMinute] = String(time).split(':').map(Number);
      const startTotalMinutes = startHour * 60 + startMinute;
      const endTotalMinutes = startTotalMinutes + durationMinutes;

      if (
        !Number.isInteger(startHour) ||
        !Number.isInteger(startMinute) ||
        endTotalMinutes > 1439
      ) {
        throw httpError(400, 'Appointment duration exceeds business day');
      }

      const appointmentEndTime =
        String(Math.floor(endTotalMinutes / 60)).padStart(2, '0') +
        ':' +
        String(endTotalMinutes % 60).padStart(2, '0');

      if (branchId) {
        const branchCheck = await client.query(
          `SELECT id FROM business_branches
           WHERE id = $1 AND tenant_id = $2 AND active = TRUE`,
          [branchId, tenantId]
        );

        if (!branchCheck.rowCount) {
          throw httpError(400, 'Selected branch is unavailable');
        }
      }

      if (staffId) {
        const staffCheck = await client.query(
          `SELECT id FROM staff
           WHERE id = $1 AND tenant_id = $2 AND active = TRUE`,
          [staffId, tenantId]
        );

        if (!staffCheck.rowCount) {
          throw httpError(400, 'Selected staff member is unavailable');
        }

        const mappingCheck = await client.query(
          `SELECT
             EXISTS (
               SELECT 1 FROM staff_services
               WHERE tenant_id = $1 AND service_id = $2
             ) AS has_service_rules,
             EXISTS (
               SELECT 1 FROM staff_services
               WHERE tenant_id = $1 AND service_id = $2 AND staff_id = $3
             ) AS staff_allowed`,
          [tenantId, service.id, staffId]
        );

        if (
          mappingCheck.rows[0].has_service_rules &&
          !mappingCheck.rows[0].staff_allowed
        ) {
          throw httpError(400, 'This staff member cannot perform this service');
        }
      }

      if (resourceId) {
        const resourceCheck = await client.query(
          `SELECT id, capacity, branch_id
           FROM business_resources
           WHERE id = $1
             AND tenant_id = $2
             AND active = TRUE
             AND (branch_id IS NULL OR branch_id IS NOT DISTINCT FROM $3::uuid)`,
          [resourceId, tenantId, branchId || null]
        );

        if (!resourceCheck.rowCount) {
          throw httpError(400, 'Selected resource is unavailable');
        }

        const resourceRules = await client.query(
          `SELECT
             EXISTS (
               SELECT 1 FROM service_resources
               WHERE tenant_id = $1 AND service_id = $2
             ) AS has_resource_rules,
             EXISTS (
               SELECT 1 FROM service_resources
               WHERE tenant_id = $1
                 AND service_id = $2
                 AND resource_id = $3
             ) AS resource_allowed`,
          [tenantId, service.id, resourceId]
        );

        if (
          resourceRules.rows[0].has_resource_rules &&
          !resourceRules.rows[0].resource_allowed
        ) {
          throw httpError(400, 'This resource is not assigned to the service');
        }
      }

      const uniqueAddonIds = [...new Set(addonIds)];

      if (uniqueAddonIds.length !== addonIds.length) {
        throw httpError(400, 'Duplicate add-ons are not allowed');
      }

      let addons = [];

      if (uniqueAddonIds.length) {
        const addonResult = await client.query(
          `SELECT id, name, price
           FROM addons
           WHERE tenant_id = $1
             AND id = ANY($2::uuid[])
             AND active = TRUE`,
          [tenantId, uniqueAddonIds]
        );

        if (addonResult.rowCount !== uniqueAddonIds.length) {
          throw httpError(400, 'One or more add-ons are unavailable');
        }

        addons = addonResult.rows;
      }

      const settingsResult = await client.query(
        `SELECT settings FROM shop_settings WHERE tenant_id = $1`,
        [tenantId]
      );

      const settings = settingsResult.rows[0]?.settings || {};
      const bookingFee = Number(settings.bookingFee ?? 50);

      if (!validPrice(bookingFee)) {
        throw new Error('Invalid shop booking fee configuration');
      }

      const paymentMode = settings.paymentMode || 'both';
      const selectedPaymentMethod = String(paymentMethod || '').trim();

      const allowedMethods = {
        razorpay: ['razorpay'],
        upi: ['upi'],
        shop: ['pay_at_shop'],
        both: ['razorpay', 'upi', 'pay_at_shop']
      };

      if (!allowedMethods[paymentMode]) {
        throw new Error('Invalid shop payment configuration');
      }

      const finalPaymentMethod =
        selectedPaymentMethod ||
        (paymentMode === 'both' ? '' : allowedMethods[paymentMode][0]);

      if (!allowedMethods[paymentMode].includes(finalPaymentMethod)) {
        throw httpError(
          400,
          paymentMode === 'both'
            ? 'Please select a valid payment method'
            : 'Selected payment method is not enabled by this shop'
        );
      }

      if (
        finalPaymentMethod === 'upi' &&
        !/^[A-Za-z0-9._-]{2,100}@[A-Za-z0-9.-]{2,50}$/.test(
          String(settings.upiId || '').trim()
        )
      ) {
        throw httpError(400, 'This shop has not configured a valid UPI ID');
      }

      const maxPerSlot = Math.min(20, Math.max(1, Number(settings.maxBookingsPerSlot || 3)));

      // Serialize all bookings for this tenant and date.
      await client.query(
        `SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`,
        [`${tenantId}:${date}:booking-capacity`]
      );

      const capacityOverlap = await client.query(
        `SELECT COUNT(*)::int AS count
         FROM bookings b
         WHERE b.tenant_id = $1
           AND b.booking_date = $2
           AND b.status NOT IN ('cancelled', 'rejected')
           AND ($2::date + b.booking_time) <
               ($2::date + $4::time + ($5 * interval '1 minute'))
           AND (
             $2::date + COALESCE(
               b.appointment_end_time,
               b.booking_time + interval '30 minutes'
             ) + (COALESCE(b.buffer_minutes, 0) * interval '1 minute')
           ) > ($2::date + $3::time)`,
        [tenantId, date, time, appointmentEndTime, bufferMinutes]
      );

      if (capacityOverlap.rows[0].count >= maxPerSlot) {
        throw httpError(409, 'This time slot is full');
      }

      const overlapParams = [
        tenantId,
        date,
        time,
        appointmentEndTime,
        bufferMinutes,
        staffId || null,
        resourceId || null
      ];

      if (staffId) {
        await client.query(
          `SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`,
          [`${tenantId}:${date}:staff:${staffId}`]
        );

        const staffOverlap = await client.query(
          `SELECT COUNT(*)::int AS count
           FROM bookings
           WHERE tenant_id = $1
             AND booking_date = $2
             AND staff_id = $6
             AND status NOT IN ('cancelled', 'rejected')
             AND ($2::date + booking_time) <
                 ($2::date + $4::time + ($5 * interval '1 minute'))
             AND (
               $2::date + COALESCE(
                 appointment_end_time,
                 booking_time + interval '30 minutes'
               ) + (COALESCE(buffer_minutes, 0) * interval '1 minute')
             ) > ($2::date + $3::time)`,
          overlapParams
        );

        if (staffOverlap.rows[0].count > 0) {
          throw httpError(409, 'Staff member already has an overlapping appointment');
        }
      }

      if (resourceId) {
        await client.query(
          `SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`,
          [`${tenantId}:${date}:resource:${resourceId}`]
        );

        const resourceOverlap = await client.query(
          `SELECT COUNT(*)::int AS count,
                  MAX(br.capacity)::int AS capacity
           FROM bookings b
           JOIN business_resources br
             ON br.id = $7
            AND br.tenant_id = b.tenant_id
           WHERE b.tenant_id = $1
             AND b.booking_date = $2
             AND b.resource_id = $7
             AND b.status NOT IN ('cancelled', 'rejected')
             AND ($2::date + b.booking_time) <
                 ($2::date + $4::time + ($5 * interval '1 minute'))
             AND (
               $2::date + COALESCE(
                 b.appointment_end_time,
                 b.booking_time + interval '30 minutes'
               ) + (COALESCE(b.buffer_minutes, 0) * interval '1 minute')
             ) > ($2::date + $3::time)`,
          overlapParams
        );

        if (
          resourceOverlap.rows[0].count >=
          Number(resourceOverlap.rows[0].capacity || 1)
        ) {
          throw httpError(409, 'Selected resource is already booked');
        }
      }

      const total = Number(service.price) +
        addons.reduce((sum, addon) => sum + Number(addon.price), 0);

      const inserted = await client.query(
        `INSERT INTO bookings (
          tenant_id, booking_date, booking_time,
          customer_name, phone, email,
          service_id, service_name, barber,
          total, booking_fee, payment_method,
          payment_status, status, addons_json,
          branch_id, resource_id, staff_id,
          appointment_end_time, buffer_minutes,
          booking_source, custom_answers, customer_id,
          booking_tracking_token_hash
        ) VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,
          $12,'pending','pending',$13::jsonb,
          $14,$15,$16,$17,$18,'public',$19::jsonb,$20,$21
        )
        RETURNING id, booking_date, booking_time,
          customer_name, service_name, total, booking_fee, status`,
        [
          tenantId,
          date,
          time,
          customerName.trim(),
          normalizedPhone,
          email || null,
          service.id,
          service.name,
          barber || null,
          total,
          bookingFee,
          finalPaymentMethod,
          JSON.stringify(addons),
          branchId || null,
          resourceId || null,
          staffId || null,
          appointmentEndTime,
          bufferMinutes,
          JSON.stringify(customAnswers),
          req.customer?.id || null,
          bookingTrackingTokenHash
        ]
      );

      const consentEvents = [];

      if (transactionalWhatsappConsent === true) {
        consentEvents.push({
          purpose: 'transactional',
          consentText: 'I agree to receive booking confirmation, appointment reminders, cancellation and rescheduling updates on WhatsApp.'
        });
      }

      if (followupWhatsappConsent === true) {
        consentEvents.push({
          purpose: 'post_visit_followup',
          consentText: 'I agree to receive thank-you messages, feedback/review requests and rebooking reminders on WhatsApp.'
        });
      }

      for (const consentEvent of consentEvents) {
        await client.query(
          `INSERT INTO booking_whatsapp_consent_events (
            tenant_id,
            booking_id,
            customer_phone,
            channel,
            purpose,
            consent_given,
            consent_source,
            consent_text,
            consent_version,
            consent_at
          )
          VALUES ($1, $2, $3, 'whatsapp', $4, TRUE, 'booking_form', $5, $6, NOW())`,
          [
            tenantId,
            inserted.rows[0].id,
            normalizedPhone,
            consentEvent.purpose,
            consentEvent.consentText,
            '2026-12-09-v1'
          ]
        );
      }

      return { ...inserted.rows[0], payment_method: finalPaymentMethod };
    });

    enqueueBookingNotifications(result.id, 'booking_confirmation')
      .catch(error => console.error('[Booking confirmation queue]', error.message));

    const bookingAccessToken = result.payment_method === 'upi'
      ? jwt.sign(
          {
            sub: result.id,
            bookingId: result.id,
            tenantId,
            tokenType: 'booking_upi'
          },
          JWT_SECRET,
          {
            algorithm: 'HS256',
            issuer: 'barberbook',
            audience: 'barberbook-booking-upi',
            expiresIn: '7d'
          }
        )
      : null;

    res.status(201).json({
      message: 'Booking created successfully',
      booking: result,
      bookingTrackingToken,
      ...(bookingAccessToken ? { bookingAccessToken } : {})
    });
  }));

  app.post(
    '/api/bookings/:id/submit-upi-reference',
    publicLimiter,
    asyncRoute(async (req, res) => {
      const authHeader = req.headers.authorization || '';
      const accessToken = authHeader.startsWith('Bearer ')
        ? authHeader.slice(7)
        : null;

      if (!accessToken) {
        return res.status(401).json({
          error: 'Booking payment authorization required'
        });
      }

      let tokenPayload;

      try {
        tokenPayload = jwt.verify(accessToken, JWT_SECRET, {
          algorithms: ['HS256'],
          issuer: 'barberbook',
          audience: 'barberbook-booking-upi'
        });
      } catch {
        return res.status(401).json({
          error: 'Invalid or expired booking payment authorization'
        });
      }

      if (
        tokenPayload.tokenType !== 'booking_upi' ||
        tokenPayload.bookingId !== req.params.id ||
        tokenPayload.sub !== req.params.id ||
        !tokenPayload.tenantId
      ) {
        return res.status(403).json({
          error: 'This payment authorization does not match the booking'
        });
      }

      const reference = String(req.body?.transactionId || '').trim();

      if (!/^[A-Za-z0-9-]{6,40}$/.test(reference)) {
        return res.status(400).json({
          error: 'Enter a valid UPI transaction reference number'
        });
      }

      const result = await query(
        `SELECT b.id, b.tenant_id, b.payment_method, b.payment_status,
                t.status AS tenant_status,
                ss.settings
         FROM bookings b
         JOIN tenants t ON t.id = b.tenant_id
         LEFT JOIN shop_settings ss ON ss.tenant_id = b.tenant_id
         WHERE b.id = $1`,
        [req.params.id]
      );

      if (!result.rowCount) {
        return res.status(404).json({ error: 'Booking not found' });
      }

      const booking = result.rows[0];

      if (booking.tenant_id !== tokenPayload.tenantId) {
        return res.status(403).json({
          error: 'Booking payment authorization mismatch'
        });
      }

      const settings = booking.settings || {};
      const mode = settings.paymentMode || 'upi';

      if (booking.tenant_status !== 'active') {
        return res.status(403).json({ error: 'Shop is inactive' });
      }

      if (!['upi', 'both'].includes(mode)) {
        return res.status(403).json({
          error: 'Direct UPI is not enabled by this shop'
        });
      }

      if (booking.payment_method !== 'upi') {
        return res.status(403).json({
          error: 'This booking was not created with Direct UPI'
        });
      }

      if (booking.payment_status === 'paid') {
        return res.status(409).json({
          error: 'This booking is already paid'
        });
      }

      const subscription = await checkSubscription(booking.tenant_id);

      if (!subscription.active) {
        return res.status(403).json({
          error: 'Shop subscription inactive'
        });
      }

      const updateResult = await query(
        `UPDATE bookings
         SET transaction_id = $2,
             payment_method = 'upi',
             payment_status = 'verification_pending',
             payment_verified_at = NULL,
             updated_at = NOW()
         WHERE id = $1
           AND payment_method = 'upi'
           AND payment_status = 'pending'`,
        [booking.id, reference]
      );

      if (!updateResult.rowCount) {
        return res.status(409).json({
          error: 'Booking payment could not be updated. Please retry.'
        });
      }

      res.json({
        success: true,
        message: 'UPI reference submitted. Awaiting shop verification.'
      });
    })
  );

  app.post(
    '/api/bookings/:id/create-order',
    paymentLimiter,
    asyncRoute(async (req, res) => {
      if (!razorpay) {
        return res.status(503).json({
          error: 'Razorpay payments are not configured'
        });
      }

      const result = await query(
        `SELECT b.id, b.tenant_id, b.booking_fee,
                b.payment_method, b.payment_status, b.razorpay_order_id,
                t.status AS tenant_status,
                COALESCE(ss.settings->>'paymentMode', 'both') AS payment_mode
         FROM bookings b
         JOIN tenants t ON t.id = b.tenant_id
         LEFT JOIN shop_settings ss ON ss.tenant_id = b.tenant_id
         WHERE b.id = $1`,
        [req.params.id]
      );

      if (!result.rowCount) {
        return res.status(404).json({ error: 'Booking not found' });
      }

      const booking = result.rows[0];

      if (booking.tenant_status !== 'active') {
        return res.status(403).json({ error: 'Shop is inactive' });
      }

      if (!['razorpay', 'both', 'upi'].includes(booking.payment_mode)) {
        return res.status(403).json({
          error: 'Razorpay is not enabled by this shop'
        });
      }

      if (booking.payment_method !== 'razorpay') {
        return res.status(403).json({
          error: 'This booking was not created with Razorpay'
        });
      }

      const subscription = await checkSubscription(booking.tenant_id);

      if (!subscription.active) {
        return res.status(403).json({
          error: 'Shop subscription inactive'
        });
      }

      if (booking.payment_status === 'paid') {
        return res.status(409).json({
          error: 'Booking fee already paid'
        });
      }

      const amount = Math.round(Number(booking.booking_fee) * 100);

      if (!Number.isInteger(amount) || amount < 100) {
        return res.status(400).json({
          error: 'Booking fee must be at least â‚¹1 for online payment'
        });
      }

      if (booking.razorpay_order_id) {
        try {
          const oldOrder = await razorpay.orders.fetch(booking.razorpay_order_id);

          if (oldOrder.status === 'created' && Number(oldOrder.amount) === amount) {
            return res.json({
              orderId: oldOrder.id,
              amount: oldOrder.amount,
              currency: oldOrder.currency,
              keyId: process.env.RAZORPAY_KEY_ID
            });
          }
        } catch {
          // Create a fresh order if the old order cannot be fetched.
        }
      }

      const order = await razorpay.orders.create({
        amount,
        currency: 'INR',
        receipt: `bb_${crypto.randomUUID().replaceAll('-', '').slice(0, 20)}`,
        notes: {
          purpose: 'barberbook_booking',
          booking_id: booking.id,
          tenant_id: booking.tenant_id
        }
      });

      await query(
        `UPDATE bookings
         SET razorpay_order_id = $2,
             payment_method = 'razorpay',
             updated_at = NOW()
         WHERE id = $1`,
        [booking.id, order.id]
      );

      res.json({
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        keyId: process.env.RAZORPAY_KEY_ID
      });
    })
  );

  app.post(
    '/api/bookings/:id/verify-payment',
    paymentLimiter,
    asyncRoute(async (req, res) => {
      if (!razorpay) {
        return res.status(503).json({
          error: 'Razorpay payments are not configured'
        });
      }

      const {
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature
      } = req.body;

      if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
        return res.status(400).json({
          error: 'Payment verification details missing'
        });
      }

      const expected = crypto
        .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
        .update(`${razorpay_order_id}|${razorpay_payment_id}`)
        .digest('hex');

      const a = Buffer.from(expected);
      const b = Buffer.from(razorpay_signature);

      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return res.status(400).json({
          error: 'Invalid payment signature'
        });
      }

      const payment = await razorpay.payments.fetch(razorpay_payment_id);

      if (
        payment.order_id !== razorpay_order_id ||
        payment.status !== 'captured' ||
        payment.currency !== 'INR'
      ) {
        return res.status(400).json({
          error: 'Payment not captured or order mismatch'
        });
      }

      const updated = await transaction(async client => {
        const bookingResult = await client.query(
          `SELECT id, booking_fee, payment_status,
                  razorpay_order_id
           FROM bookings
           WHERE id = $1
           FOR UPDATE`,
          [req.params.id]
        );

        if (!bookingResult.rowCount) {
          throw httpError(404, 'Booking not found');
        }

        const booking = bookingResult.rows[0];

        if (booking.razorpay_order_id !== razorpay_order_id) {
          throw httpError(400, 'Order does not belong to this booking');
        }

        const expectedAmount = Math.round(Number(booking.booking_fee) * 100);

        if (Number(payment.amount) !== expectedAmount) {
          throw httpError(400, 'Payment amount does not match booking fee');
        }

        if (booking.payment_status === 'paid') {
          return booking;
        }

        const result = await client.query(
          `UPDATE bookings
           SET payment_status = 'paid',
               payment_method = 'razorpay',
               razorpay_payment_id = $2,
               updated_at = NOW()
           WHERE id = $1
           RETURNING id, booking_fee, payment_status, status`,
          [booking.id, razorpay_payment_id]
        );

        return result.rows[0];
      });

      res.json({
        success: true,
        booking: updated
      });
    })
  );


  const readBookingTrackingToken = req => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';

    if (!/^[a-f0-9]{64}$/i.test(token)) return null;

    return crypto.createHash('sha256').update(token).digest('hex');
  };

  const findBookingByTrackingToken = async (tokenHash, bookingId = null) => {
    if (!tokenHash) return null;

    const values = bookingId ? [tokenHash, bookingId] : [tokenHash];
    const idFilter = bookingId ? 'AND b.id = $2' : '';

    const result = await query(
      `SELECT
         b.id, b.booking_date, b.booking_time,
         b.service_name, b.barber, b.status,
         b.payment_status, b.booking_fee,
         b.appointment_end_time, b.created_at, b.updated_at,
         t.name AS shop_name,
         COALESCE(assigned.name, b.barber) AS assigned_staff_name
       FROM bookings b
       JOIN tenants t ON t.id = b.tenant_id
       LEFT JOIN staff assigned
         ON assigned.id = b.staff_id
        AND assigned.tenant_id = b.tenant_id
       WHERE b.booking_tracking_token_hash = $1
         ${idFilter}
       LIMIT 1`,
      values
    );

    return result.rows[0] || null;
  };

  app.get('/api/public/bookings/track', publicLimiter, asyncRoute(async (req, res) => {
    res.set('Referrer-Policy', 'no-referrer');

    const tokenHash = readBookingTrackingToken(req);
    const booking = await findBookingByTrackingToken(tokenHash);

    if (!booking) {
      return res.status(404).json({ error: 'Booking tracking link is invalid or unavailable' });
    }

    res.json({ booking });
  }));

  app.get('/api/public/bookings/receipt', publicLimiter, asyncRoute(async (req, res) => {
    res.set('Referrer-Policy', 'no-referrer');

    const tokenHash = readBookingTrackingToken(req);

    if (!tokenHash) {
      return res.status(404).json({ error: 'Receipt link is invalid or unavailable' });
    }

    const result = await query(
      `SELECT
         b.id, b.booking_date, b.booking_time,
         b.customer_name, b.phone, b.service_name,
         b.booking_fee, b.payment_status, b.status, b.created_at,
         t.name AS shop_name
       FROM bookings b
       JOIN tenants t ON t.id = b.tenant_id
       WHERE b.booking_tracking_token_hash = $1
       LIMIT 1`,
      [tokenHash]
    );

    if (!result.rowCount) {
      return res.status(404).json({ error: 'Receipt link is invalid or unavailable' });
    }

    res.json({ booking: result.rows[0] });
  }));

  // UUID alone is no longer sufficient to access a public booking receipt.
  app.get('/api/bookings/:id', publicLimiter, asyncRoute(async (req, res) => {
    const tokenHash = readBookingTrackingToken(req);
    const booking = await findBookingByTrackingToken(tokenHash, req.params.id);

    if (!booking) {
      return res.status(404).json({
        error: 'Booking not found or tracking authorization is invalid'
      });
    }

    const result = await query(
      `SELECT id, booking_date, booking_time,
              customer_name, phone, service_name, booking_fee,
              payment_status, status, created_at
       FROM bookings
       WHERE id = $1 AND booking_tracking_token_hash = $2`,
      [req.params.id, tokenHash]
    );

    if (!result.rowCount) {
      return res.status(404).json({ error: 'Booking not found' });
    }

    res.set('Referrer-Policy', 'no-referrer');
    res.json(result.rows[0]);
  }));
}



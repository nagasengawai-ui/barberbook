import { query } from '../../db/index.js';
import { asyncRoute } from '../../middleware/asyncRoute.js';
import { tenantMemberGuard, tenantOwnerGuard } from '../../middleware/auth.js';
import { enqueueBookingNotifications } from '../../services/bookingNotificationEngine.js';

export function registerAdminBookingRoutes(app) {
  app.get('/api/admin/bookings', ...tenantMemberGuard, asyncRoute(async (req, res) => {
    const result = await query(
      `SELECT id, token, booking_date, booking_time,
              customer_name, phone, email, service_name,
              barber, total, booking_fee, payment_method,
              payment_status, transaction_id, payment_verified_at, status, created_at
       FROM bookings
       WHERE tenant_id = $1
       ORDER BY booking_date DESC, booking_time DESC
       LIMIT 500`,
      [req.auth.tenantId]
    );

    res.json(result.rows);
  }));

  app.patch('/api/admin/bookings/:id/status', ...tenantOwnerGuard, asyncRoute(async (req, res) => {
    const allowedStatuses = [
      'pending',
      'confirmed',
      'completed',
      'cancelled',
      'rejected'
    ];

    const { status } = req.body;

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid booking status' });
    }

    const previous = await query(
      `SELECT status FROM bookings
       WHERE tenant_id = $1 AND id = $2`,
      [req.auth.tenantId, req.params.id]
    );

    if (!previous.rowCount) {
      return res.status(404).json({ error: 'Booking not found' });
    }

    const previousStatus = previous.rows[0].status;

    const result = await query(
      `UPDATE bookings
       SET status = $3,
           completed_at = CASE
             WHEN $4::text = 'completed' AND status <> 'completed' THEN NOW()
             WHEN $4::text = 'completed' THEN COALESCE(completed_at, NOW())
             ELSE NULL
           END,
           updated_at = NOW()
       WHERE tenant_id = $1 AND id = $2
       RETURNING id, booking_date, booking_time,
                 customer_name, service_name,
                 booking_fee, payment_status, status, completed_at`,
      [req.auth.tenantId, req.params.id, status, status]
    );

    if (!result.rowCount) {
      return res.status(404).json({ error: 'Booking not found' });
    }

    if (previousStatus === 'completed' && status !== 'completed') {
      await query(
        `UPDATE booking_notification_queue
         SET status = 'cancelled',
             last_error = 'Booking reopened after completion',
             updated_at = NOW()
         WHERE tenant_id = $1 AND booking_id = $2
           AND event_type IN (
             'followup_thank_you','followup_review','followup_rebooking'
           )
           AND status IN ('pending','failed')`,
        [req.auth.tenantId, req.params.id]
      );
    }

    if (previousStatus !== status) {
      const notificationEvent =
        status === 'confirmed'
          ? 'booking_confirmation'
          : ['cancelled', 'rejected'].includes(status)
            ? 'booking_cancelled'
            : null;

      if (notificationEvent) {
        enqueueBookingNotifications(result.rows[0].id, notificationEvent)
          .catch(error => console.error('[Booking status notification]', error.message));
      }
    }

    res.json({
      success: true,
      booking: result.rows[0]
    });
  }));

  app.patch(
    '/api/admin/bookings/:id/payment-verification',
    ...tenantOwnerGuard,
    asyncRoute(async (req, res) => {
      const { action } = req.body || {};

      if (!['approve', 'reject'].includes(action)) {
        return res.status(400).json({
          error: 'Action must be approve or reject'
        });
      }

      const result = await query(
        `UPDATE bookings
         SET payment_status = $3::text,
             payment_verified_at = CASE
               WHEN $3::text = 'paid' THEN NOW()
               ELSE NULL
             END,
             updated_at = NOW()
         WHERE tenant_id = $1
           AND id = $2
           AND payment_method = 'upi'
           AND payment_status = 'verification_pending'
         RETURNING id, payment_status, transaction_id,
                   payment_verified_at`,
        [
          req.auth.tenantId,
          req.params.id,
          action === 'approve' ? 'paid' : 'rejected'
        ]
      );

      if (!result.rowCount) {
        return res.status(409).json({
          error: 'Booking not found or payment is not awaiting verification'
        });
      }

      res.json({
        success: true,
        booking: result.rows[0]
      });
    })
  );
}


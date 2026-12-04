import { query } from '../../db/index.js';
import { asyncRoute } from '../../middleware/asyncRoute.js';
import { tenantMemberGuard } from '../../middleware/auth.js';

export function registerAdminDashboardRoutes(app) {
  app.get('/api/admin/dashboard', ...tenantMemberGuard, asyncRoute(async (req, res) => {
    const tenantId = req.auth.tenantId;

    const [statsResult, trendResult, servicesResult, recentResult] =
      await Promise.all([
        query(
          `SELECT
            COUNT(*)::int AS total_bookings,
            COUNT(*) FILTER (WHERE booking_date = CURRENT_DATE)::int AS today_bookings,
            COUNT(*) FILTER (WHERE status = 'pending')::int AS pending_bookings,
            COUNT(*) FILTER (WHERE status = 'confirmed')::int AS confirmed_bookings,
            COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_bookings,
            COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled_bookings,
            COUNT(*) FILTER (WHERE status = 'rejected')::int AS rejected_bookings,
            COUNT(DISTINCT NULLIF(TRIM(phone), ''))::int AS total_customers,
            COUNT(DISTINCT NULLIF(TRIM(phone), '')) FILTER (
              WHERE booking_date = CURRENT_DATE
            )::int AS today_customers,
            COUNT(*) FILTER (
              WHERE payment_status IN ('pending', 'verification_pending')
            )::int AS pending_payments,
            COALESCE(SUM(booking_fee) FILTER (WHERE payment_status = 'paid'), 0) AS collected_booking_fees,
            COALESCE(SUM(booking_fee) FILTER (
              WHERE payment_status = 'paid' AND booking_date = CURRENT_DATE
            ), 0) AS today_collected_booking_fees,
            COALESCE(SUM(total) FILTER (
              WHERE status NOT IN ('cancelled', 'rejected')
            ), 0) AS total_booked_value,
            COALESCE(SUM(total) FILTER (
              WHERE booking_date = CURRENT_DATE AND status NOT IN ('cancelled', 'rejected')
            ), 0) AS today_booked_value
           FROM bookings
           WHERE tenant_id = $1`,
          [tenantId]
        ),

        query(
          `SELECT
            TO_CHAR(days.day, 'YYYY-MM-DD') AS date,
            TO_CHAR(days.day, 'Dy') AS day_name,
            COUNT(b.id)::int AS bookings,
            COALESCE(SUM(b.booking_fee) FILTER (WHERE b.payment_status = 'paid'), 0) AS collected_fees
           FROM generate_series(
             CURRENT_DATE - INTERVAL '6 days',
             CURRENT_DATE,
             INTERVAL '1 day'
           ) AS days(day)
           LEFT JOIN bookings b
             ON b.booking_date = days.day::date
             AND b.tenant_id = $1
           GROUP BY days.day
           ORDER BY days.day`,
          [tenantId]
        ),

        query(
          `SELECT
            service_name,
            COUNT(*)::int AS booking_count,
            COALESCE(SUM(total), 0) AS booked_value
           FROM bookings
           WHERE tenant_id = $1
             AND status NOT IN ('cancelled', 'rejected')
           GROUP BY service_name
           ORDER BY booking_count DESC, booked_value DESC
           LIMIT 5`,
          [tenantId]
        ),

        query(
          `SELECT
            id, token, booking_date, booking_time,
            customer_name, phone, service_name,
            barber, total, booking_fee,
            payment_status, status
           FROM bookings
           WHERE tenant_id = $1
           ORDER BY created_at DESC
           LIMIT 10`,
          [tenantId]
        )
      ]);

    res.json({
      shop: req.tenant,
      stats: statsResult.rows[0],
      bookingTrend: trendResult.rows,
      topServices: servicesResult.rows,
      recentBookings: recentResult.rows,
      subscription: req.subscription
    });
  }));
}

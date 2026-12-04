import { query, getClient } from '../../db/index.js';

export function registerHRRoutes(app, middleware) {
  const {
    authenticate, requireTenant, checkTenant,
    requireOwner, requireActiveSubscription
  } = middleware;

  const access = [
    authenticate, requireTenant, checkTenant,
    requireOwner, requireActiveSubscription
  ];

  const tenant = req => req.auth.tenantId;

  const asyncRoute = fn => (req, res, next) =>
    Promise.resolve(fn(req, res, next)).catch(next);

  const bad = (message, status = 400) => {
    const error = new Error(message);
    error.status = status;
    throw error;
  };

  const validDate = value =>
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

  const positiveAmount = value => {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) bad('Invalid amount');
    return n;
  };

  // HR dashboard: staff, attendance, leave and payroll summaries
  app.get('/api/admin/hr/dashboard', ...access, asyncRoute(async (req, res) => {
    const id = tenant(req);

    const [staff, attendance, leaves, payroll] = await Promise.all([
      query(`SELECT COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE active=true)::int AS active
        FROM staff WHERE tenant_id=$1`, [id]),

      query(`SELECT
        COUNT(*) FILTER (WHERE status='present')::int AS present,
        COUNT(*) FILTER (WHERE status='absent')::int AS absent,
        COUNT(*) FILTER (WHERE status='leave')::int AS on_leave
        FROM staff_attendance
        WHERE tenant_id=$1 AND attendance_date=CURRENT_DATE`, [id]),

      query(`SELECT COUNT(*)::int AS pending
        FROM staff_leave_requests
        WHERE tenant_id=$1 AND status='pending'`, [id]),

      query(`SELECT
        COALESCE(SUM(total_amount) FILTER (WHERE status='pending'),0) AS pending_amount,
        COALESCE(SUM(total_amount) FILTER (WHERE status='paid'),0) AS paid_amount
        FROM staff_payroll WHERE tenant_id=$1`, [id])
    ]);

    res.json({
      staff: staff.rows[0],
      attendance: attendance.rows[0],
      leaves: leaves.rows[0],
      payroll: payroll.rows[0]
    });
  }));

  // Check-in
  app.post('/api/admin/hr/attendance/check-in', ...access, asyncRoute(async (req, res) => {
    const staffId = req.body.staffId;
    if (!staffId) bad('Select a staff member');

    const r = await query(`
      INSERT INTO staff_attendance
        (tenant_id,staff_id,attendance_date,check_in,status,notes)
      SELECT $1,s.id,CURRENT_DATE,NOW(),'present',$3
      FROM staff s
      WHERE s.id=$2 AND s.tenant_id=$1 AND s.active=true
      ON CONFLICT (tenant_id,staff_id,attendance_date)
      DO UPDATE SET
        check_in=COALESCE(staff_attendance.check_in,NOW()),
        status='present',
        notes=CASE WHEN $3='' THEN staff_attendance.notes ELSE $3 END
      RETURNING *
    `, [tenant(req), staffId, req.body.notes || '']);

    if (!r.rowCount) bad('Active staff member not found', 404);
    res.json({ attendance: r.rows[0] });
  }));

  // Check-out
  app.post('/api/admin/hr/attendance/check-out', ...access, asyncRoute(async (req, res) => {
    if (!req.body.staffId) bad('Select a staff member');

    const r = await query(`
      UPDATE staff_attendance a
      SET check_out=NOW()
      FROM staff s
      WHERE a.tenant_id=$1
        AND a.staff_id=$2
        AND a.attendance_date=CURRENT_DATE
        AND a.tenant_id=s.tenant_id
        AND a.staff_id=s.id
        AND a.check_in IS NOT NULL
        AND a.check_out IS NULL
      RETURNING a.*
    `, [tenant(req), req.body.staffId]);

    if (!r.rowCount) bad('No open check-in found for today', 404);
    res.json({ attendance: r.rows[0] });
  }));

  // Weekly shifts
  app.get('/api/admin/hr/shifts', ...access, asyncRoute(async (req, res) => {
    const r = await query(`
      SELECT sh.*, s.name AS staff_name
      FROM staff_shifts sh
      JOIN staff s ON s.id=sh.staff_id AND s.tenant_id=sh.tenant_id
      WHERE sh.tenant_id=$1
      ORDER BY s.name, sh.weekday
    `, [tenant(req)]);
    res.json({ shifts: r.rows });
  }));

  app.post('/api/admin/hr/shifts', ...access, asyncRoute(async (req, res) => {
    const weekday = Number(req.body.weekday);
    const breakMinutes = Number(req.body.breakMinutes || 0);

    if (!req.body.staffId) bad('Select staff');
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) bad('Invalid weekday');
    if (!req.body.startTime || !req.body.endTime) bad('Start and end time are required');
    if (!Number.isInteger(breakMinutes) || breakMinutes < 0 || breakMinutes > 600) bad('Invalid break duration');

    const r = await query(`
      INSERT INTO staff_shifts
        (tenant_id,staff_id,weekday,start_time,end_time,break_minutes)
      SELECT $1,s.id,$3,$4::time,$5::time,$6
      FROM staff s WHERE s.id=$2 AND s.tenant_id=$1 AND s.active=true
      ON CONFLICT (tenant_id,staff_id,weekday)
      DO UPDATE SET
        start_time=EXCLUDED.start_time,
        end_time=EXCLUDED.end_time,
        break_minutes=EXCLUDED.break_minutes,
        active=true
      RETURNING *
    `, [tenant(req), req.body.staffId, weekday,
        req.body.startTime, req.body.endTime, breakMinutes]);

    if (!r.rowCount) bad('Active staff member not found', 404);
    res.status(201).json({ shift: r.rows[0] });
  }));

  app.delete('/api/admin/hr/shifts/:id', ...access, asyncRoute(async (req, res) => {
    const r = await query(`
      DELETE FROM staff_shifts WHERE id=$1 AND tenant_id=$2 RETURNING id
    `, [req.params.id, tenant(req)]);
    if (!r.rowCount) bad('Shift not found', 404);
    res.json({ success: true });
  }));

  // Leave requests
  app.get('/api/admin/hr/leaves', ...access, asyncRoute(async (req, res) => {
    const r = await query(`
      SELECT l.*,s.name AS staff_name
      FROM staff_leave_requests l
      JOIN staff s ON s.id=l.staff_id AND s.tenant_id=l.tenant_id
      WHERE l.tenant_id=$1
      ORDER BY l.created_at DESC LIMIT 300
    `, [tenant(req)]);
    res.json({ leaves: r.rows });
  }));

  app.post('/api/admin/hr/leaves', ...access, asyncRoute(async (req, res) => {
    if (!req.body.staffId) bad('Select staff');
    if (!validDate(req.body.startDate) || !validDate(req.body.endDate)) bad('Valid leave dates are required');
    if (req.body.endDate < req.body.startDate) bad('End date cannot be before start date');

    const r = await query(`
      INSERT INTO staff_leave_requests
        (tenant_id,staff_id,leave_type,start_date,end_date,reason)
      SELECT $1,s.id,$3,$4::date,$5::date,$6
      FROM staff s WHERE s.id=$2 AND s.tenant_id=$1
      RETURNING *
    `, [tenant(req), req.body.staffId,
        req.body.leaveType || 'casual',
        req.body.startDate, req.body.endDate,
        req.body.reason || '']);

    if (!r.rowCount) bad('Staff member not found', 404);
    res.status(201).json({ leave: r.rows[0] });
  }));

  app.patch('/api/admin/hr/leaves/:id', ...access, asyncRoute(async (req, res) => {
    const status = req.body.status;
    if (!['approved','rejected'].includes(status)) bad('Choose approved or rejected');

    const r = await query(`
      UPDATE staff_leave_requests
      SET status=$3, reviewed_at=NOW()
      WHERE id=$1 AND tenant_id=$2 AND status='pending'
      RETURNING *
    `, [req.params.id, tenant(req), status]);

    if (!r.rowCount) bad('Pending leave request not found', 404);
    res.json({ leave: r.rows[0] });
  }));

  // Commission preview from completed bookings
  app.get('/api/admin/hr/commissions', ...access, asyncRoute(async (req, res) => {
    const from = req.query.from;
    const to = req.query.to;
    if (!validDate(from) || !validDate(to) || from > to) bad('Valid date range is required');

    const r = await query(`
      SELECT s.id AS staff_id,s.name,s.commission_percent,
        COUNT(b.id)::int AS completed_bookings,
        COALESCE(SUM(b.total),0) AS eligible_revenue,
        ROUND((COALESCE(SUM(b.total),0) * s.commission_percent / 100)::numeric,2) AS commission
      FROM staff s
      LEFT JOIN bookings b
        ON b.tenant_id=s.tenant_id
        AND LOWER(TRIM(b.barber))=LOWER(TRIM(s.name))
        AND b.status='completed'
        AND b.booking_date BETWEEN $2::date AND $3::date
      WHERE s.tenant_id=$1 AND s.active=true
      GROUP BY s.id,s.name,s.commission_percent
      ORDER BY commission DESC
    `, [tenant(req), from, to]);

    res.json({ commissions: r.rows });
  }));

  // Payroll history
  app.get('/api/admin/hr/payroll', ...access, asyncRoute(async (req, res) => {
    const r = await query(`
      SELECT p.*,s.name AS staff_name
      FROM staff_payroll p
      JOIN staff s ON s.id=p.staff_id AND s.tenant_id=p.tenant_id
      WHERE p.tenant_id=$1
      ORDER BY p.period_start DESC,p.created_at DESC
      LIMIT 300
    `, [tenant(req)]);
    res.json({ payroll: r.rows });
  }));

  // Generate payroll for a period; duplicate period is prevented by DB constraint
  app.post('/api/admin/hr/payroll/generate', ...access, asyncRoute(async (req, res) => {
    const { startDate, endDate } = req.body;
    if (!validDate(startDate) || !validDate(endDate) || startDate > endDate) {
      bad('Valid payroll start and end dates are required');
    }

    const bonus = positiveAmount(req.body.bonus || 0);
    const deductions = positiveAmount(req.body.deductions || 0);

    const client = await getClient();
    try {
      await client.query('BEGIN');

      const result = await client.query(`
        INSERT INTO staff_payroll
          (tenant_id,staff_id,period_start,period_end,base_salary,
           commission_amount,bonus,deductions,total_amount,completed_bookings)
        SELECT
          s.tenant_id,s.id,$2::date,$3::date,s.salary,
          ROUND((COALESCE(SUM(b.total),0)*s.commission_percent/100)::numeric,2),
          $4,$5,
          GREATEST(0,s.salary +
            ROUND((COALESCE(SUM(b.total),0)*s.commission_percent/100)::numeric,2)
            + $4 - $5),
          COUNT(b.id)::int
        FROM staff s
        LEFT JOIN bookings b
          ON b.tenant_id=s.tenant_id
          AND LOWER(TRIM(b.barber))=LOWER(TRIM(s.name))
          AND b.status='completed'
          AND b.booking_date BETWEEN $2::date AND $3::date
        WHERE s.tenant_id=$1 AND s.active=true
        GROUP BY s.id,s.tenant_id,s.salary,s.commission_percent
        ON CONFLICT (tenant_id,staff_id,period_start,period_end) DO NOTHING
        RETURNING *
      `, [tenant(req), startDate, endDate, bonus, deductions]);

      await client.query('COMMIT');
      res.status(201).json({
        created: result.rowCount,
        message: result.rowCount
          ? 'Payroll generated successfully'
          : 'Payroll already exists for this period'
      });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }));

  // Mark payroll as paid
  app.patch('/api/admin/hr/payroll/:id/pay', ...access, asyncRoute(async (req, res) => {
    const r = await query(`
      UPDATE staff_payroll
      SET status='paid',paid_at=NOW()
      WHERE id=$1 AND tenant_id=$2 AND status='pending'
      RETURNING *
    `, [req.params.id, tenant(req)]);

    if (!r.rowCount) bad('Pending payroll record not found', 404);
    res.json({ payroll: r.rows[0] });
  }));
}

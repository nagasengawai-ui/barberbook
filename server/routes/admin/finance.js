import { query, getClient } from '../../db/index.js';

const asyncRoute = fn => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

const tenant = req => req.auth.tenantId;
const actor = req => req.auth?.email || req.auth?.userId || 'owner';

function validAmount(value, label = 'Amount') {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) {
    const e = new Error(`${label} must be greater than zero`);
    e.status = 400;
    throw e;
  }
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function dateRange(req) {
  const from = req.query.from || new Date().toISOString().slice(0, 10);
  const to = req.query.to || from;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) {
    const e = new Error('Invalid date range');
    e.status = 400;
    throw e;
  }
  return [from, to];
}

export function registerFinanceRoutes(app, middleware) {
  const access = [
    middleware.authenticate,
    middleware.requireTenant,
    middleware.checkTenant,
    middleware.requireOwner,
    middleware.requireActiveSubscription
  ];

  // Finance dashboard
  app.get('/api/admin/finance/summary', ...access, asyncRoute(async (req, res) => {
    const [from, to] = dateRange(req);
    const id = tenant(req);

    const [sales, refunds, methods, expenses, outstanding, register] = await Promise.all([
      query(`SELECT COUNT(*)::int AS invoices,
        COALESCE(SUM(total),0) AS gross_sales,
        COALESCE(SUM(amount_paid),0) AS gross_collected,
        COALESCE(SUM(amount_refunded),0) AS refunded
        FROM pos_invoices
        WHERE tenant_id=$1 AND created_at >= $2::date
        AND created_at < ($3::date + INTERVAL '1 day')`, [id, from, to]),

      query(`SELECT COALESCE(SUM(amount),0) AS total,
        COUNT(*)::int AS count
        FROM pos_refunds
        WHERE tenant_id=$1 AND status='processed'
        AND created_at >= $2::date
        AND created_at < ($3::date + INTERVAL '1 day')`, [id, from, to]),

      query(`SELECT payment_method,
        COUNT(*)::int AS transactions,
        COALESCE(SUM(amount),0) AS amount
        FROM pos_payments
        WHERE tenant_id=$1
        AND created_at >= $2::date
        AND created_at < ($3::date + INTERVAL '1 day')
        GROUP BY payment_method ORDER BY amount DESC`, [id, from, to]),

      query(`SELECT COALESCE(SUM(amount),0) AS total
        FROM shop_expenses
        WHERE tenant_id=$1 AND expense_date BETWEEN $2::date AND $3::date`,
        [id, from, to]),

      query(`SELECT COUNT(*)::int AS invoices,
        COALESCE(SUM(balance),0) AS amount
        FROM pos_invoices
        WHERE tenant_id=$1 AND balance > 0`, [id]),

      query(`SELECT * FROM cash_registers
        WHERE tenant_id=$1 AND status='open'
        ORDER BY opened_at DESC LIMIT 1`, [id])
    ]);

    const s = sales.rows[0];
    const refundTotal = Number(refunds.rows[0].total || 0);
    res.json({
      period: { from, to },
      sales: {
        ...s,
        net_collected: Number(s.gross_collected) - refundTotal
      },
      refunds: refunds.rows[0],
      paymentMethods: methods.rows,
      expenses: expenses.rows[0],
      outstanding: outstanding.rows[0],
      register: register.rows[0] || null
    });
  }));

  // Refund an invoice: never deletes or rewrites original payment records.
  app.post('/api/admin/pos/invoices/:id/refunds', ...access, asyncRoute(async (req, res) => {
    const amount = validAmount(req.body.amount, 'Refund amount');
    const method = String(req.body.paymentMethod || '').toLowerCase();
    const reason = String(req.body.reason || '').trim();

    if (!['cash', 'upi', 'card', 'other'].includes(method)) {
      return res.status(400).json({ error: 'Invalid refund method' });
    }
    if (reason.length < 3) {
      return res.status(400).json({ error: 'Refund reason is required' });
    }

    const client = await getClient();
    try {
      await client.query('BEGIN');
      const found = await client.query(
        `SELECT * FROM pos_invoices WHERE id=$1 AND tenant_id=$2 FOR UPDATE`,
        [req.params.id, tenant(req)]
      );
      if (!found.rowCount) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Invoice not found' });
      }

      const invoice = found.rows[0];
      const refundable = Number(invoice.amount_paid) - Number(invoice.amount_refunded || 0);
      if (amount > refundable + 0.001) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: `Refund exceeds refundable amount (${refundable.toFixed(2)})` });
      }

      const refund = await client.query(
        `INSERT INTO pos_refunds
         (tenant_id,invoice_id,amount,payment_method,reason,reference,created_by,register_id)
         VALUES (
           $1,$2,$3,$4,$5,$6,$7,
           CASE WHEN $4='cash' THEN (
             SELECT id FROM cash_registers
             WHERE tenant_id=$1 AND status='open'
             ORDER BY opened_at DESC LIMIT 1
           ) ELSE NULL END
         ) RETURNING *`,
        [tenant(req), invoice.id, amount, method, reason,
         req.body.reference || null, actor(req)]
      );

      const totalRefunded = Number(invoice.amount_refunded || 0) + amount;
      const stillDue = Number(invoice.balance) > 0.001;
      const status = stillDue
        ? (invoice.payment_status === 'pending' ? 'pending' : 'partial')
        : (totalRefunded >= Number(invoice.amount_paid) - 0.001
            ? 'refunded' : 'partial_refund');

      const updated = await client.query(
        `UPDATE pos_invoices SET amount_refunded=$3,payment_status=$4
         WHERE id=$1 AND tenant_id=$2 RETURNING *`,
        [invoice.id, tenant(req), totalRefunded, status]
      );

      await client.query('COMMIT');
      res.status(201).json({ refund: refund.rows[0], invoice: updated.rows[0] });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }));

  // Split payment collection on an existing invoice.
  app.post('/api/admin/pos/invoices/:id/split-payments', ...access, asyncRoute(async (req, res) => {
    const payments = req.body.payments;
    if (!Array.isArray(payments) || payments.length < 2 || payments.length > 5) {
      return res.status(400).json({ error: 'Provide 2 to 5 payment entries' });
    }

    const normalized = payments.map(p => {
      const method = String(p.paymentMethod || '').toLowerCase();
      if (!['cash', 'upi', 'card', 'other'].includes(method)) {
        const e = new Error('Invalid payment method'); e.status = 400; throw e;
      }
      return {
        amount: validAmount(p.amount),
        method,
        reference: p.reference || null
      };
    });
    const total = normalized.reduce((sum, p) => sum + p.amount, 0);

    const client = await getClient();
    try {
      await client.query('BEGIN');
      const found = await client.query(
        `SELECT * FROM pos_invoices WHERE id=$1 AND tenant_id=$2 FOR UPDATE`,
        [req.params.id, tenant(req)]
      );
      if (!found.rowCount) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Invoice not found' });
      }
      const invoice = found.rows[0];
      if (total > Number(invoice.balance) + 0.001) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Payment exceeds invoice balance' });
      }

      for (const p of normalized) {
        await client.query(
          `INSERT INTO pos_payments
           (tenant_id,invoice_id,amount,payment_method,reference,register_id)
           VALUES (
             $1,$2,$3,$4,$5,
             CASE WHEN $4='cash' THEN (
               SELECT id FROM cash_registers
               WHERE tenant_id=$1 AND status='open'
               ORDER BY opened_at DESC LIMIT 1 FOR UPDATE
             ) ELSE NULL END
           )`,
          [tenant(req), invoice.id, p.amount, p.method, p.reference]
        );
      }

      const paid = Number(invoice.amount_paid) + total;
      const balance = Math.max(0, Number(invoice.total) - paid);
      const updated = await client.query(
        `UPDATE pos_invoices SET amount_paid=$3,balance=$4,
         payment_status=$5 WHERE id=$1 AND tenant_id=$2 RETURNING *`,
        [invoice.id, tenant(req), paid, balance, balance <= 0 ? 'paid' : 'partial']
      );
      await client.query('COMMIT');
      res.status(201).json({ invoice: updated.rows[0], payments: normalized });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }));

  // Current cash register
  app.get('/api/admin/finance/register', ...access, asyncRoute(async (req, res) => {
    const r = await query(
      `SELECT * FROM cash_registers
       WHERE tenant_id=$1 AND status='open'
       ORDER BY opened_at DESC LIMIT 1`, [tenant(req)]
    );
    res.json({ register: r.rows[0] || null });
  }));

  // Open register
  app.post('/api/admin/finance/register/open', ...access, asyncRoute(async (req, res) => {
    const opening = Number(req.body.openingCash ?? 0);
    if (!Number.isFinite(opening) || opening < 0) {
      return res.status(400).json({ error: 'Opening cash cannot be negative' });
    }
    const r = await query(
      `INSERT INTO cash_registers
       (tenant_id,opening_cash,opening_notes,opened_by)
       VALUES ($1,$2,$3,$4) RETURNING *`,
      [tenant(req), opening, req.body.notes || null, actor(req)]
    );
    res.status(201).json({ register: r.rows[0] });
  }));

  // Cash in / cash out
  app.post('/api/admin/finance/register/movements', ...access, asyncRoute(async (req, res) => {
    const amount = validAmount(req.body.amount);
    const type = req.body.type;
    const reason = String(req.body.reason || '').trim();
    if (!['cash_in', 'cash_out'].includes(type) || reason.length < 3) {
      return res.status(400).json({ error: 'Valid movement type and reason are required' });
    }

    const client = await getClient();
    try {
      await client.query('BEGIN');
      const r = await client.query(
        `SELECT * FROM cash_registers
         WHERE tenant_id=$1 AND status='open' FOR UPDATE`,
        [tenant(req)]
      );
      if (!r.rowCount) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'Open a cash register first' });
      }
      const movement = await client.query(
        `INSERT INTO cash_register_movements
         (tenant_id,register_id,movement_type,amount,reason,reference,created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [tenant(req), r.rows[0].id, type, amount, reason,
         req.body.reference || null, actor(req)]
      );
      await client.query('COMMIT');
      res.status(201).json({ movement: movement.rows[0] });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }));

  // Register expected cash calculation
  app.get('/api/admin/finance/register/summary', ...access, asyncRoute(async (req, res) => {
    const r = await query(
      `SELECT * FROM cash_registers
       WHERE tenant_id=$1 AND status='open' LIMIT 1`, [tenant(req)]
    );
    if (!r.rowCount) return res.json({ register: null });

    const reg = r.rows[0];
    const [payments, movements, refunds] = await Promise.all([
      query(`SELECT COALESCE(SUM(amount),0) AS amount FROM pos_payments
        WHERE tenant_id=$1 AND register_id=$2 AND payment_method='cash'`,
        [tenant(req), reg.id]),
      query(`SELECT
        COALESCE(SUM(amount) FILTER (WHERE movement_type='cash_in'),0) AS cash_in,
        COALESCE(SUM(amount) FILTER (WHERE movement_type='cash_out'),0) AS cash_out
        FROM cash_register_movements WHERE tenant_id=$1 AND register_id=$2`,
        [tenant(req), reg.id]),
      query(`SELECT COALESCE(SUM(amount),0) AS amount FROM pos_refunds
        WHERE tenant_id=$1 AND register_id=$2 AND payment_method='cash'`,
        [tenant(req), reg.id])
    ]);

    const cashIn = Number(movements.rows[0].cash_in);
    const cashOut = Number(movements.rows[0].cash_out);
    const cashRefunds = Number(refunds.rows[0].amount);
    const expected = Number(reg.opening_cash) +
      Number(payments.rows[0].amount) + cashIn - cashOut - cashRefunds;

    res.json({
      register: reg,
      cashSales: Number(payments.rows[0].amount),
      cashIn, cashOut, cashRefunds,
      expectedCash: expected
    });
  }));

  // Close register and record counted cash
  app.post('/api/admin/finance/register/close', ...access, asyncRoute(async (req, res) => {
    const counted = Number(req.body.countedCash);
    if (!Number.isFinite(counted) || counted < 0) {
      return res.status(400).json({ error: 'Enter a valid counted cash amount' });
    }

    const client = await getClient();
    try {
      await client.query('BEGIN');
      const r = await client.query(
        `SELECT * FROM cash_registers
         WHERE tenant_id=$1 AND status='open' FOR UPDATE`, [tenant(req)]
      );
      if (!r.rowCount) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'No open register found' });
      }
      const reg = r.rows[0];

      const [payments, movements, refunds] = await Promise.all([
        client.query(`SELECT COALESCE(SUM(amount),0) AS amount FROM pos_payments
          WHERE tenant_id=$1 AND register_id=$2 AND payment_method='cash'`,
          [tenant(req), reg.id]),
        client.query(`SELECT
          COALESCE(SUM(amount) FILTER (WHERE movement_type='cash_in'),0) AS cash_in,
          COALESCE(SUM(amount) FILTER (WHERE movement_type='cash_out'),0) AS cash_out
          FROM cash_register_movements WHERE tenant_id=$1 AND register_id=$2`,
          [tenant(req), reg.id]),
        client.query(`SELECT COALESCE(SUM(amount),0) AS amount FROM pos_refunds
          WHERE tenant_id=$1 AND register_id=$2 AND payment_method='cash'`,
          [tenant(req), reg.id])
      ]);

      const expected = Number(reg.opening_cash) +
        Number(payments.rows[0].amount) +
        Number(movements.rows[0].cash_in) -
        Number(movements.rows[0].cash_out) -
        Number(refunds.rows[0].amount);
      const difference = counted - expected;

      const updated = await client.query(
        `UPDATE cash_registers SET expected_cash=$3,counted_cash=$4,
         difference=$5,closing_notes=$6,status='closed',
         closed_by=$7,closed_at=NOW()
         WHERE id=$1 AND tenant_id=$2 RETURNING *`,
        [reg.id, tenant(req), expected, counted, difference,
         req.body.notes || null, actor(req)]
      );
      await client.query('COMMIT');
      res.json({ register: updated.rows[0] });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }));

  // Refund history
  app.get('/api/admin/finance/refunds', ...access, asyncRoute(async (req, res) => {
    const [from, to] = dateRange(req);
    const r = await query(
      `SELECT r.*,i.invoice_number,i.customer_name
       FROM pos_refunds r
       JOIN pos_invoices i ON i.id=r.invoice_id AND i.tenant_id=r.tenant_id
       WHERE r.tenant_id=$1
       AND r.created_at >= $2::date
       AND r.created_at < ($3::date + INTERVAL '1 day')
       ORDER BY r.created_at DESC LIMIT 300`,
      [tenant(req), from, to]
    );
    res.json({ refunds: r.rows });
  }));

  // Closed register history
  app.get('/api/admin/finance/registers', ...access, asyncRoute(async (req, res) => {
    const r = await query(
      `SELECT * FROM cash_registers WHERE tenant_id=$1
       ORDER BY opened_at DESC LIMIT 100`, [tenant(req)]
    );
    res.json({ registers: r.rows });
  }));
}



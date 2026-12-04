import { query, getClient } from '../../db/index.js';
import { randomUUID } from 'node:crypto';

export function registerBatch2Routes(app, middleware) {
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

  const tenant = req => req.auth.tenantId;
  const amount = value => {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) {
      const e = new Error('Invalid amount or quantity');
      e.status = 400;
      throw e;
    }
    return n;
  };

  const required = (value, label) => {
    const v = String(value ?? '').trim();
    if (!v) {
      const e = new Error(`${label} is required`);
      e.status = 400;
      throw e;
    }
    return v;
  };


  const enforcePlanLimit = async (client, tenantId, key, table, where, label) => {
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext($1))",
      [`plan-limit:${tenantId}:${key}`]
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
      const error = new Error(`Invalid ${key} limit in subscription plan`);
      error.status = 500;
      throw error;
    }

    const count = await client.query(
      `SELECT COUNT(*)::int AS total
       FROM ${table}
       WHERE tenant_id = $1 ${where}`,
      [tenantId]
    );

    const current = count.rows[0].total;

    if (limit !== null && limit !== -1 && current >= limit) {
      const error = new Error(
        `Your current plan allows up to ${limit} ${label}. Upgrade your plan to add more.`
      );
      error.status = 403;
      error.code = "PLAN_LIMIT_REACHED";
      throw error;
    }

    return { current, limit };
  };

  // ---------------- STAFF ----------------

  app.get('/api/admin/staff', ...access, asyncRoute(async (req, res) => {
    const r = await query(
      `SELECT * FROM staff WHERE tenant_id=$1 ORDER BY active DESC, name`,
      [tenant(req)]
    );
    res.json({ staff: r.rows });
  }));

  app.post('/api/admin/staff', ...access, asyncRoute(async (req, res) => {
    const name = required(req.body.name, 'Staff name');
    const tenantId = tenant(req);
    const client = await getClient();

    try {
      await client.query('BEGIN');

      await enforcePlanLimit(
        client, tenantId, 'staff', 'staff', 'AND active = TRUE', 'staff members'
      );

      const r = await client.query(`
        INSERT INTO staff
          (tenant_id,name,phone,email,role,commission_percent,salary,working_hours)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)
        RETURNING *
      `, [
        tenantId, name, req.body.phone || null, req.body.email || null,
        req.body.role || 'barber',
        amount(req.body.commissionPercent || 0),
        amount(req.body.salary || 0),
        JSON.stringify(req.body.workingHours || {})
      ]);

      await client.query('COMMIT');
      res.status(201).json({ staff: r.rows[0] });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }));

  app.put('/api/admin/staff/:id', ...access, asyncRoute(async (req, res) => {
    const r = await query(`
      UPDATE staff SET
        name=$3, phone=$4, email=$5, role=$6,
        commission_percent=$7, salary=$8, active=$9,
        updated_at=NOW()
      WHERE id=$1 AND tenant_id=$2
      RETURNING *
    `, [
      req.params.id, tenant(req),
      required(req.body.name, 'Staff name'),
      req.body.phone || null, req.body.email || null,
      req.body.role || 'barber',
      amount(req.body.commissionPercent || 0),
      amount(req.body.salary || 0),
      req.body.active !== false
    ]);
    if (!r.rowCount) return res.status(404).json({ error: 'Staff not found' });
    res.json({ staff: r.rows[0] });
  }));

  app.get('/api/admin/attendance', ...access, asyncRoute(async (req, res) => {
    const r = await query(`
      SELECT a.*, s.name AS staff_name
      FROM staff_attendance a
      JOIN staff s ON s.id=a.staff_id AND s.tenant_id=a.tenant_id
      WHERE a.tenant_id=$1
      ORDER BY a.attendance_date DESC, a.created_at DESC
      LIMIT 300
    `, [tenant(req)]);
    res.json({ attendance: r.rows });
  }));

  app.post('/api/admin/attendance', ...access, asyncRoute(async (req, res) => {
    const r = await query(`
      INSERT INTO staff_attendance
        (tenant_id,staff_id,attendance_date,check_in,check_out,status,notes)
      SELECT $1,s.id,$3::date,
        CASE WHEN $4='present' THEN NOW() ELSE NULL END,
        NULL,$4,$5
      FROM staff s
      WHERE s.id=$2 AND s.tenant_id=$1
      ON CONFLICT (tenant_id,staff_id,attendance_date)
      DO UPDATE SET status=EXCLUDED.status, notes=EXCLUDED.notes
      RETURNING *
    `, [
      tenant(req), req.body.staffId,
      req.body.date || new Date().toISOString().slice(0, 10),
      req.body.status || 'present',
      req.body.notes || ''
    ]);
    if (!r.rowCount) return res.status(404).json({ error: 'Staff not found' });
    res.status(201).json({ attendance: r.rows[0] });
  }));

  // ---------------- SUPPLIERS ----------------

  app.get('/api/admin/suppliers', ...access, asyncRoute(async (req, res) => {
    const r = await query(
      'SELECT * FROM suppliers WHERE tenant_id=$1 ORDER BY name',
      [tenant(req)]
    );
    res.json({ suppliers: r.rows });
  }));

  app.post('/api/admin/suppliers', ...access, asyncRoute(async (req, res) => {
    const r = await query(`
      INSERT INTO suppliers (tenant_id,name,phone,email,address)
      VALUES ($1,$2,$3,$4,$5) RETURNING *
    `, [
      tenant(req), required(req.body.name, 'Supplier name'),
      req.body.phone || null, req.body.email || null,
      req.body.address || null
    ]);
    res.status(201).json({ supplier: r.rows[0] });
  }));

  // ---------------- INVENTORY ----------------

  app.get('/api/admin/inventory', ...access, asyncRoute(async (req, res) => {
    const r = await query(`
      SELECT p.*, s.name AS supplier_name,
        (p.stock_quantity <= p.low_stock_threshold) AS low_stock
      FROM inventory_products p
      LEFT JOIN suppliers s
        ON s.id=p.supplier_id AND s.tenant_id=p.tenant_id
      WHERE p.tenant_id=$1
      ORDER BY p.name
    `, [tenant(req)]);
    res.json({ products: r.rows });
  }));

  app.post('/api/admin/inventory', ...access, asyncRoute(async (req, res) => {
    const r = await query(`
      INSERT INTO inventory_products
        (tenant_id,supplier_id,name,category,sku,cost_price,selling_price,
         stock_quantity,low_stock_threshold,unit)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
      RETURNING *
    `, [
      tenant(req), req.body.supplierId || null,
      required(req.body.name, 'Product name'),
      req.body.category || null, req.body.sku || null,
      amount(req.body.costPrice || 0),
      amount(req.body.sellingPrice || 0),
      amount(req.body.stockQuantity || 0),
      amount(req.body.lowStockThreshold ?? 5),
      req.body.unit || 'pcs'
    ]);
    res.status(201).json({ product: r.rows[0] });
  }));

  app.patch('/api/admin/inventory/:id', ...access, asyncRoute(async (req, res) => {
    const r = await query(`
      UPDATE inventory_products SET
        name=COALESCE($3,name),
        category=COALESCE($4,category),
        cost_price=COALESCE($5,cost_price),
        selling_price=COALESCE($6,selling_price),
        low_stock_threshold=COALESCE($7,low_stock_threshold),
        active=COALESCE($8,active),
        updated_at=NOW()
      WHERE id=$1 AND tenant_id=$2
      RETURNING *
    `, [
      req.params.id, tenant(req),
      req.body.name || null, req.body.category || null,
      req.body.costPrice == null ? null : amount(req.body.costPrice),
      req.body.sellingPrice == null ? null : amount(req.body.sellingPrice),
      req.body.lowStockThreshold == null ? null : amount(req.body.lowStockThreshold),
      req.body.active == null ? null : Boolean(req.body.active)
    ]);
    if (!r.rowCount) return res.status(404).json({ error: 'Product not found' });
    res.json({ product: r.rows[0] });
  }));

  app.post('/api/admin/inventory/:id/movements', ...access, asyncRoute(async (req, res) => {
    const qty = amount(req.body.quantity);
    if (!qty) return res.status(400).json({ error: 'Quantity must be greater than zero' });

    const type = req.body.type === 'out' ? 'out' : 'in';
    const client = await getClient();

    try {
      await client.query('BEGIN');

      const p = await client.query(`
        SELECT * FROM inventory_products
        WHERE id=$1 AND tenant_id=$2 FOR UPDATE
      `, [req.params.id, tenant(req)]);

      if (!p.rowCount) {
        const e = new Error('Product not found');
        e.status = 404;
        throw e;
      }

      const current = Number(p.rows[0].stock_quantity);
      if (type === 'out' && current < qty) {
        const e = new Error('Insufficient stock');
        e.status = 400;
        throw e;
      }

      await client.query(`
        UPDATE inventory_products
        SET stock_quantity=$3, updated_at=NOW()
        WHERE id=$1 AND tenant_id=$2
      `, [
        req.params.id, tenant(req),
        type === 'in' ? current + qty : current - qty
      ]);

      const movement = await client.query(`
        INSERT INTO stock_movements
          (tenant_id,product_id,movement_type,quantity,unit_cost,reference)
        VALUES ($1,$2,$3,$4,$5,$6) RETURNING *
      `, [
        tenant(req), req.params.id, type, qty,
        amount(req.body.unitCost || 0), req.body.reference || null
      ]);

      await client.query('COMMIT');
      res.status(201).json({ movement: movement.rows[0] });
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }));

  // ---------------- POS / BILLING ----------------

  app.get('/api/admin/pos/invoices', ...access, asyncRoute(async (req, res) => {
    const r = await query(`
      SELECT i.*,
        COALESCE(
          json_agg(json_build_object(
            'name',it.item_name,'quantity',it.quantity,
            'unitPrice',it.unit_price,'lineTotal',it.line_total
          )) FILTER (WHERE it.id IS NOT NULL), '[]'::json
        ) AS items,
        COALESCE((
          SELECT json_agg(
            json_build_object(
              'amount',p.amount,
              'method',p.payment_method,
              'reference',p.reference,
              'createdAt',p.created_at
            ) ORDER BY p.created_at ASC
          )
          FROM pos_payments p
          WHERE p.invoice_id=i.id AND p.tenant_id=i.tenant_id
        ), '[]'::json) AS payments
      FROM pos_invoices i
      LEFT JOIN pos_invoice_items it
        ON it.invoice_id=i.id AND it.tenant_id=i.tenant_id
      WHERE i.tenant_id=$1
      GROUP BY i.id
      ORDER BY i.created_at DESC
      LIMIT 200
    `, [tenant(req)]);
    res.json({ invoices: r.rows });
  }));

  app.post('/api/admin/pos/invoices', ...access, asyncRoute(async (req, res) => {
    const customerName = required(req.body.customerName, 'Customer name');
    const items = Array.isArray(req.body.items) ? req.body.items : [];

    if (!items.length) {
      return res.status(400).json({ error: 'Add at least one invoice item' });
    }

    const cleanItems = items.map(item => {
      const quantity = amount(item.quantity);
      const unitPrice = amount(item.unitPrice);
      if (!quantity || !String(item.name || '').trim()) {
        const e = new Error('Each item needs a name and positive quantity');
        e.status = 400;
        throw e;
      }
      return {
        name: String(item.name).trim(),
        quantity,
        unitPrice,
        lineTotal: quantity * unitPrice
      };
    });

    const roundMoney = value => Number(Number(value || 0).toFixed(2));

    const subtotal = roundMoney(
      cleanItems.reduce((sum, item) => sum + item.lineTotal, 0)
    );

    const requestedDiscount = roundMoney(amount(req.body.discount || 0));
    const rewardId = String(req.body.rewardId || '').trim();
    const customerPhone = String(req.body.customerPhone || '').trim();
    let selectedReward = null;
    let rewardDiscount = 0;

    if (rewardId) {
      if (!customerPhone) {
        const e = new Error('Customer phone is required to redeem loyalty points');
        e.status = 400;
        throw e;
      }

      const rewardResult = await query(`
        SELECT id, name, points_cost, reward_type, reward_value, is_active
        FROM loyalty_rewards
        WHERE tenant_id = $1 AND id = $2
      `, [tenant(req), rewardId]);

      if (!rewardResult.rowCount) {
        const e = new Error('Loyalty reward not found');
        e.status = 404;
        throw e;
      }

      selectedReward = rewardResult.rows[0];

      if (!selectedReward.is_active || selectedReward.reward_type !== 'discount') {
        const e = new Error('Only active discount rewards can be applied to POS invoices');
        e.status = 400;
        throw e;
      }

      rewardDiscount = roundMoney(Number(selectedReward.reward_value || 0));

      if (!Number.isFinite(rewardDiscount) || rewardDiscount <= 0) {
        const e = new Error('This reward has no valid discount value');
        e.status = 400;
        throw e;
      }
    }

    const discount = roundMoney(requestedDiscount + rewardDiscount);

    if (discount > subtotal) {
      return res.status(400).json({
        error: 'Discount cannot exceed subtotal'
      });
    }

    // Read the current tenant's GST configuration.
    const settingsResult = await query(
      'SELECT settings FROM shop_settings WHERE tenant_id=$1',
      [tenant(req)]
    );

    const shopSettings = settingsResult.rows[0]?.settings || {};
    const gstEnabled = shopSettings.gstEnabled === true;

    let tax = 0;
    let total = 0;
    let gstRate = 0;
    let taxMode = 'manual';

    const sellerGstin = String(shopSettings.sellerGstin || '')
      .trim()
      .toUpperCase();

    const customerGstin = String(req.body.customerGstin || '')
      .trim()
      .toUpperCase();

    const sellerStateCode = String(shopSettings.gstStateCode || '').trim();
    const customerStateCode = String(
      req.body.placeOfSupplyStateCode ||
      customerGstin.slice(0, 2) ||
      sellerStateCode
    ).trim();

    const hsnSac = String(
      req.body.hsnSac || shopSettings.defaultHsnSac || ''
    ).trim();

    let taxBreakdown;

    if (gstEnabled) {
      const validGstin = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

      if (!validGstin.test(sellerGstin)) {
        const e = new Error('Enter a valid seller GSTIN in Shop Settings');
        e.status = 400;
        throw e;
      }

      if (!/^(0[1-9]|[12][0-9]|3[0-8]|97)$/.test(sellerStateCode)) {
        const e = new Error('Enter a valid 2-digit GST state code in Shop Settings');
        e.status = 400;
        throw e;
      }

      if (!sellerGstin.startsWith(sellerStateCode)) {
        const e = new Error('Seller GSTIN state code does not match Shop Settings');
        e.status = 400;
        throw e;
      }

      if (customerGstin && !validGstin.test(customerGstin)) {
        const e = new Error('Enter a valid customer GSTIN');
        e.status = 400;
        throw e;
      }

      if (!/^(0[1-9]|[12][0-9]|3[0-8]|97)$/.test(customerStateCode)) {
        const e = new Error('Enter a valid 2-digit place-of-supply state code');
        e.status = 400;
        throw e;
      }

      if (customerGstin && customerGstin.slice(0, 2) !== customerStateCode) {
        const e = new Error('Customer GSTIN and place-of-supply state code do not match');
        e.status = 400;
        throw e;
      }

      const configuredRate = String(shopSettings.gstRate || '18');

      if (!['5', '12', '18', 'custom'].includes(configuredRate)) {
        const e = new Error('Invalid GST rate configuration in Shop Settings');
        e.status = 400;
        throw e;
      }

      if (!String(shopSettings.sellerLegalName || '').trim()) {
        const e = new Error('Enter the legal business name in Shop Settings');
        e.status = 400;
        throw e;
      }

      gstRate = configuredRate === 'custom'
        ? Number(shopSettings.gstCustomRate)
        : Number(configuredRate);

      if (!Number.isFinite(gstRate) || gstRate <= 0 || gstRate > 28) {
        const e = new Error('Configure a valid GST rate between 0 and 28');
        e.status = 400;
        throw e;
      }

      taxMode = shopSettings.gstMode === 'inclusive'
        ? 'inclusive'
        : 'exclusive';

      const netAmount = roundMoney(subtotal - discount);

      let taxableValue;
      if (taxMode === 'inclusive') {
        taxableValue = roundMoney(netAmount / (1 + gstRate / 100));
        tax = roundMoney(netAmount - taxableValue);
        total = netAmount;
      } else {
        taxableValue = netAmount;
        tax = roundMoney(taxableValue * gstRate / 100);
        total = roundMoney(taxableValue + tax);
      }

      const interstate = sellerStateCode !== customerStateCode;

      const cgst = interstate ? 0 : roundMoney(tax / 2);
      const sgst = interstate ? 0 : roundMoney(tax - cgst);
      const igst = interstate ? tax : 0;

      taxBreakdown = {
        gstEnabled: true,
        rate: gstRate,
        mode: taxMode,
        taxableValue,
        cgst,
        sgst,
        igst,
        totalTax: tax,
        interstate,
        sellerStateCode,
        placeOfSupply: customerStateCode,
        sellerGstin,
        customerGstin: customerGstin || null,
        hsnSac: hsnSac || null,
        invoiceFooter: shopSettings.invoiceFooter || ''
      };
    } else {
      // Backward-compatible manual tax when GST is disabled.
      tax = roundMoney(amount(req.body.tax || 0));
      total = roundMoney(Math.max(0, subtotal - discount + tax));

      taxBreakdown = {
        gstEnabled: false,
        mode: 'manual',
        taxableValue: roundMoney(subtotal - discount),
        cgst: 0,
        sgst: 0,
        igst: 0,
        totalTax: tax,
        hsnSac: hsnSac || null
      };
    }

    const paid = roundMoney(amount(req.body.amountPaid || 0));

    if (paid > total) {
      return res.status(400).json({
        error: 'Paid amount cannot exceed invoice total'
      });
    }

    const balance = roundMoney(total - paid);
    const paymentStatus = balance <= 0
      ? 'paid'
      : paid > 0 ? 'partial' : 'pending';
    const client = await getClient();

    try {
      await client.query('BEGIN');

      // India financial year: April to March, using Indian local time.
      const dateParts = new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: 'numeric'
      }).formatToParts(new Date());

      const localYear = Number(dateParts.find(p => p.type === 'year').value);
      const localMonth = Number(dateParts.find(p => p.type === 'month').value);
      const fyStart = localMonth >= 4 ? localYear : localYear - 1;
      const financialYear =
        `${String(fyStart).slice(-2)}-${String(fyStart + 1).slice(-2)}`;

      // Keep prefix short so the complete serial stays within 16 characters.
      const invoicePrefix = String(shopSettings.invoicePrefix || 'BB')
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 3) || 'BB';

      const sequenceResult = await client.query(`
        INSERT INTO pos_invoice_sequences
          (tenant_id, financial_year, last_number, updated_at)
        VALUES ($1, $2, 1, NOW())
        ON CONFLICT (tenant_id, financial_year)
        DO UPDATE SET
          last_number = pos_invoice_sequences.last_number + 1,
          updated_at = NOW()
        RETURNING last_number
      `, [tenant(req), financialYear]);

      const sequenceNumber = Number(sequenceResult.rows[0].last_number);

      if (!Number.isSafeInteger(sequenceNumber) || sequenceNumber > 999999) {
        const e = new Error('Invoice sequence limit reached for this financial year');
        e.status = 409;
        throw e;
      }

      const invoiceNumber =
        `${invoicePrefix}/${financialYear}/${String(sequenceNumber).padStart(6, '0')}`;

      const invoice = await client.query(`
        INSERT INTO pos_invoices
          (tenant_id,invoice_number,customer_name,customer_phone,
           subtotal,discount,tax,total,amount_paid,balance,
           payment_status,payment_method,notes,tax_breakdown,tax_mode,
           gst_rate,hsn_sac,seller_gstin,customer_gstin,place_of_supply,
           invoice_notes,seller_legal_name,seller_address,seller_state_code)
        VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,
          $14::jsonb,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24
        )
        RETURNING *
      `, [
        tenant(req), invoiceNumber, customerName,
        req.body.customerPhone || null,
        subtotal, discount, tax, total, paid, balance,
        paymentStatus, req.body.paymentMethod || 'cash',
        req.body.notes || null,
        JSON.stringify(taxBreakdown),
        taxMode,
        gstRate,
        hsnSac || null,
        gstEnabled ? sellerGstin : null,
        gstEnabled ? (customerGstin || null) : null,
        gstEnabled ? customerStateCode : null,
        req.body.notes || shopSettings.invoiceFooter || null,
        shopSettings.sellerLegalName || shopSettings.shopName || 'Barber Shop',
        shopSettings.gstAddress || shopSettings.address || null,
        gstEnabled ? sellerStateCode : null
      ]);

      if (selectedReward) {
        await client.query(
          'SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))',
          [String(tenant(req)), customerPhone]
        );

        const lockedRewardResult = await client.query(`
          SELECT id, name, points_cost, reward_type, reward_value, is_active
          FROM loyalty_rewards
          WHERE tenant_id = $1 AND id = $2
          FOR UPDATE
        `, [tenant(req), rewardId]);

        if (!lockedRewardResult.rowCount) {
          const e = new Error('Loyalty reward is no longer available');
          e.status = 409;
          throw e;
        }

        const lockedReward = lockedRewardResult.rows[0];

        if (
          !lockedReward.is_active ||
          lockedReward.reward_type !== 'discount' ||
          Number(lockedReward.points_cost) !== Number(selectedReward.points_cost) ||
          roundMoney(Number(lockedReward.reward_value || 0)) !== rewardDiscount
        ) {
          const e = new Error('Loyalty reward changed. Refresh and try again.');
          e.status = 409;
          throw e;
        }

        const balanceResult = await client.query(`
          SELECT COALESCE(SUM(points), 0)::int AS balance
          FROM loyalty_transactions
          WHERE tenant_id = $1 AND customer_phone = $2
        `, [tenant(req), customerPhone]);

        const pointsBalance = Number(balanceResult.rows[0].balance);
        const pointsCost = Number(lockedReward.points_cost);

        if (pointsBalance < pointsCost) {
          const e = new Error(
            `Insufficient loyalty points. Required: ${pointsCost}; available: ${pointsBalance}.`
          );
          e.status = 400;
          throw e;
        }

        await client.query(`
          INSERT INTO loyalty_redemptions
            (tenant_id, reward_id, customer_phone, points_spent, status, invoice_id)
          VALUES ($1, $2, $3, $4, 'completed', $5)
        `, [
          tenant(req),
          lockedReward.id,
          customerPhone,
          pointsCost,
          invoice.rows[0].id
        ]);

        await client.query(`
          INSERT INTO loyalty_transactions
            (tenant_id, customer_phone, points, description)
          VALUES ($1, $2, $3, $4)
        `, [
          tenant(req),
          customerPhone,
          -pointsCost,
          `POS invoice ${invoiceNumber}: ${lockedReward.name}`
        ]);
      }

      for (const item of cleanItems) {
        await client.query(`
          INSERT INTO pos_invoice_items
            (tenant_id,invoice_id,item_name,quantity,unit_price,line_total)
          VALUES ($1,$2,$3,$4,$5,$6)
        `, [
          tenant(req), invoice.rows[0].id, item.name,
          item.quantity, item.unitPrice, item.lineTotal
        ]);
      }

      if (paid > 0) {
        await client.query(`
          INSERT INTO pos_payments
            (tenant_id,invoice_id,amount,payment_method,register_id)
          VALUES (
            $1,$2,$3,$4,
            CASE WHEN $4='cash' THEN (
              SELECT id FROM cash_registers
              WHERE tenant_id=$1 AND status='open'
              ORDER BY opened_at DESC LIMIT 1 FOR UPDATE
            ) ELSE NULL END
          )
        `, [
          tenant(req), invoice.rows[0].id, paid,
          req.body.paymentMethod || 'cash'
        ]);
      }

      await client.query('COMMIT');
      res.status(201).json({ invoice: invoice.rows[0] });
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }));

  app.post('/api/admin/pos/invoices/:id/payments', ...access, asyncRoute(async (req, res) => {
    const paidNow = amount(req.body.amount);
    if (!paidNow) return res.status(400).json({ error: 'Payment amount must be positive' });

    const client = await getClient();
    try {
      await client.query('BEGIN');

      const inv = await client.query(`
        SELECT * FROM pos_invoices
        WHERE id=$1 AND tenant_id=$2 FOR UPDATE
      `, [req.params.id, tenant(req)]);

      if (!inv.rowCount) {
        const e = new Error('Invoice not found');
        e.status = 404;
        throw e;
      }

      const row = inv.rows[0];
      const balance = Number(row.balance);
      if (paidNow > balance) {
        const e = new Error('Payment exceeds remaining balance');
        e.status = 400;
        throw e;
      }

      const newPaid = Number(row.amount_paid) + paidNow;
      const newBalance = Math.max(0, Number(row.total) - newPaid);
      const status = newBalance === 0 ? 'paid' : 'partial';

      await client.query(`
        INSERT INTO pos_payments
          (tenant_id,invoice_id,amount,payment_method,reference,register_id)
        VALUES (
          $1,$2,$3,$4,$5,
          CASE WHEN $4='cash' THEN (
            SELECT id FROM cash_registers
            WHERE tenant_id=$1 AND status='open'
            ORDER BY opened_at DESC LIMIT 1 FOR UPDATE
          ) ELSE NULL END
        )
      `, [
        tenant(req), row.id, paidNow,
        req.body.paymentMethod || 'cash',
        req.body.reference || null
      ]);

      const updated = await client.query(`
        UPDATE pos_invoices
        SET amount_paid=$3,balance=$4,payment_status=$5
        WHERE id=$1 AND tenant_id=$2 RETURNING *
      `, [row.id, tenant(req), newPaid, newBalance, status]);

      await client.query('COMMIT');
      res.json({ invoice: updated.rows[0] });
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }));

  // ---------------- MEMBERSHIPS / LOYALTY ----------------

  app.get('/api/admin/memberships', ...access, asyncRoute(async (req, res) => {
    const [plans, customers] = await Promise.all([
      query('SELECT * FROM membership_plans WHERE tenant_id=$1 ORDER BY created_at DESC', [tenant(req)]),
      query('SELECT * FROM customer_memberships WHERE tenant_id=$1 ORDER BY created_at DESC LIMIT 200', [tenant(req)])
    ]);
    res.json({ plans: plans.rows, customers: customers.rows });
  }));

  app.post('/api/admin/memberships', ...access, asyncRoute(async (req, res) => {
    const r = await query(`
      INSERT INTO membership_plans
        (tenant_id,name,description,price,duration_days,benefits)
      VALUES ($1,$2,$3,$4,$5,$6::jsonb)
      RETURNING *
    `, [
      tenant(req), required(req.body.name, 'Plan name'),
      req.body.description || null, amount(req.body.price || 0),
      Math.max(1, Number(req.body.durationDays || 30)),
      JSON.stringify(Array.isArray(req.body.benefits) ? req.body.benefits : [])
    ]);
    res.status(201).json({ plan: r.rows[0] });
  }));

  app.post('/api/admin/memberships/:id/assign', ...access, asyncRoute(async (req, res) => {
    const plan = await query(`
      SELECT * FROM membership_plans
      WHERE id=$1 AND tenant_id=$2 AND active=TRUE
    `, [req.params.id, tenant(req)]);

    if (!plan.rowCount) return res.status(404).json({ error: 'Membership plan not found' });

    const p = plan.rows[0];
    const startDate = req.body.startDate || new Date().toISOString().slice(0, 10);
    const r = await query(`
      INSERT INTO customer_memberships
        (tenant_id,plan_id,customer_name,customer_phone,start_date,end_date,amount_paid)
      VALUES (
        $1,$2,$3,$4,$5::date,
        $5::date + ($6::int),
        $7
      ) RETURNING *
    `, [
      tenant(req), p.id,
      required(req.body.customerName, 'Customer name'),
      required(req.body.customerPhone, 'Customer phone'),
      startDate, p.duration_days,
      amount(req.body.amountPaid ?? p.price)
    ]);
    res.status(201).json({ membership: r.rows[0] });
  }));

  app.get('/api/admin/loyalty/:phone', ...access, asyncRoute(async (req, res) => {
    const r = await query(`
      SELECT COALESCE(SUM(points),0)::int AS balance,
        COALESCE(json_agg(t ORDER BY created_at DESC) FILTER (WHERE id IS NOT NULL),'[]'::json) AS history
      FROM loyalty_transactions t
      WHERE tenant_id=$1 AND customer_phone=$2
    `, [tenant(req), req.params.phone]);
    res.json(r.rows[0]);
  }));

  app.post('/api/admin/loyalty', ...access, asyncRoute(async (req, res) => {
    const points = Number(req.body.points);
    if (!Number.isInteger(points) || points === 0) {
      return res.status(400).json({ error: 'Points must be a non-zero integer' });
    }
    const r = await query(`
      INSERT INTO loyalty_transactions
        (tenant_id,customer_phone,points,description)
      VALUES ($1,$2,$3,$4) RETURNING *
    `, [
      tenant(req), required(req.body.customerPhone, 'Customer phone'),
      points, req.body.description || 'Manual points adjustment'
    ]);
    res.status(201).json({ transaction: r.rows[0] });
  }));

  // ---------------- EXPENSES ----------------

  app.get('/api/admin/expenses', ...access, asyncRoute(async (req, res) => {
    const r = await query(`
      SELECT * FROM shop_expenses
      WHERE tenant_id=$1
      ORDER BY expense_date DESC, created_at DESC
      LIMIT 500
    `, [tenant(req)]);
    res.json({ expenses: r.rows });
  }));

  app.post('/api/admin/expenses', ...access, asyncRoute(async (req, res) => {
    const r = await query(`
      INSERT INTO shop_expenses
        (tenant_id,title,category,amount,expense_date,payment_method,notes)
      VALUES ($1,$2,$3,$4,$5::date,$6,$7)
      RETURNING *
    `, [
      tenant(req), required(req.body.title, 'Expense title'),
      req.body.category || 'General', amount(req.body.amount),
      req.body.date || new Date().toISOString().slice(0, 10),
      req.body.paymentMethod || 'cash', req.body.notes || null
    ]);
    res.status(201).json({ expense: r.rows[0] });
  }));

  // ---------------- REPORTS ----------------

  app.get('/api/admin/reports', ...access, asyncRoute(async (req, res) => {
    const from = req.query.from || new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);
    const to = req.query.to || new Date().toISOString().slice(0, 10);

    const [sales, expenses, invoices, staffPerformance, stock] = await Promise.all([
      query(`
        SELECT
          COUNT(*)::int AS invoice_count,
          COALESCE(SUM(total),0) AS sales,
          COALESCE(SUM(amount_paid),0) AS collected,
          COALESCE(SUM(balance),0) AS outstanding
        FROM pos_invoices
        WHERE tenant_id=$1 AND created_at >= $2::date
          AND created_at < ($3::date + INTERVAL '1 day')
      `, [tenant(req), from, to]),
      query(`
        SELECT COALESCE(SUM(amount),0) AS expenses
        FROM shop_expenses
        WHERE tenant_id=$1 AND expense_date BETWEEN $2::date AND $3::date
      `, [tenant(req), from, to]),
      query(`
        SELECT payment_status, COUNT(*)::int AS count,
          COALESCE(SUM(total),0) AS total
        FROM pos_invoices
        WHERE tenant_id=$1 AND created_at >= $2::date
          AND created_at < ($3::date + INTERVAL '1 day')
        GROUP BY payment_status
      `, [tenant(req), from, to]),
      query(`
        SELECT s.name, COUNT(b.id)::int AS bookings,
          COALESCE(SUM(b.total) FILTER (WHERE b.payment_status='paid'),0) AS collected
        FROM staff s
        LEFT JOIN bookings b ON b.tenant_id=s.tenant_id
          AND b.barber=s.name
          AND b.booking_date BETWEEN $2::date AND $3::date
        WHERE s.tenant_id=$1
        GROUP BY s.id,s.name
        ORDER BY collected DESC
      `, [tenant(req), from, to]),
      query(`
        SELECT COUNT(*) FILTER (WHERE stock_quantity <= low_stock_threshold)::int AS low_stock,
          COUNT(*)::int AS products
        FROM inventory_products WHERE tenant_id=$1 AND active=TRUE
      `, [tenant(req)])
    ]);

    const salesValue = Number(sales.rows[0].sales || 0);
    const expenseValue = Number(expenses.rows[0].expenses || 0);

    res.json({
      from, to,
      summary: {
        ...sales.rows[0],
        expenses: expenseValue,
        estimated_profit: salesValue - expenseValue
      },
      invoiceStatuses: invoices.rows,
      staffPerformance: staffPerformance.rows,
      inventory: stock.rows[0]
    });
  }));
}



import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest as api } from '@/config/api';
import StatusBadge from '@/components/common/StatusBadge.jsx';
import { today } from '@/utils/format';

const money = value => `₹${Number(value || 0).toFixed(2)}`;

export default function OwnerOperations({ section, token }) {
  const [data, setData] = useState({});
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [loyaltyRewards, setLoyaltyRewards] = useState([]);
  const [loyaltyBalance, setLoyaltyBalance] = useState(null);
  const [from, setFrom] = useState(new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10));
  const [to, setTo] = useState(today());

  const set = (key, value) => setForm(old => ({ ...old, [key]: value }));

  const load = useCallback(async () => {
    if (!token) return;
    setError('');
    try {
      let result = {};
      if (section === 'staff') {
        const [staff, attendance] = await Promise.all([
          api('/admin/staff', token),
          api('/admin/attendance', token)
        ]);
        result = { ...staff, ...attendance };
      } else if (section === 'inventory') {
        const [products, suppliers] = await Promise.all([
          api('/admin/inventory', token),
          api('/admin/suppliers', token)
        ]);
        result = { ...products, ...suppliers };
      } else if (section === 'pos') {
        const [invoiceData, settingsData] = await Promise.all([
          api('/admin/pos/invoices', token),
          api('/admin/settings', token)
        ]);
        result = {
          ...invoiceData,
          gstSettings: settingsData.settings || settingsData || {}
        };
      } else if (section === 'memberships') {
        result = await api('/admin/memberships', token);
      } else if (section === 'expenses') {
        result = await api('/admin/expenses', token);
      } else if (section === 'reports') {
        result = await api(`/admin/reports?from=${from}&to=${to}`, token);
      }
      setData(result);
    } catch (e) {
      setError(e.message);
    }
  }, [section, token, from, to]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (section !== 'pos' || !token) return;

    let cancelled = false;
    const phone = String(form.customerPhone || '').trim();

    api('/loyalty-rewards', token)
      .then(result => {
        if (!cancelled) setLoyaltyRewards(result.rewards || []);
      })
      .catch(() => {
        if (!cancelled) setLoyaltyRewards([]);
      });

    if (phone.length < 7) {
      setLoyaltyBalance(null);
    } else {
      api(`/customer-intelligence/${encodeURIComponent(phone)}/points`, token)
        .then(result => {
          if (!cancelled) setLoyaltyBalance(Number(result.balance || 0));
        })
        .catch(() => {
          if (!cancelled) setLoyaltyBalance(null);
        });
    }

    return () => { cancelled = true; };
  }, [section, token, form.customerPhone]);

  const submit = async (path, body, method = 'POST') => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api(path, token, { method, body: JSON.stringify(body) });
      setNotice('Saved successfully.');
      setForm({});
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const input = (key, label, type = 'text', required = false) => (
    <label className="op-field" key={key}>
      <span>{label}</span>
      <input
        type={type}
        value={form[key] ?? ''}
        required={required}
        onChange={e => set(key, e.target.value)}
      />
    </label>
  );

  const select = (key, label, options = []) => {
    const safeOptions = Array.isArray(options) ? options : [];
    const selectedValue = form[key] ?? safeOptions[0]?.[0] ?? '';

    return (
      <label className="op-field" key={key}>
        <span>{label}</span>
        <select
          value={selectedValue}
          onChange={e => set(key, e.target.value)}
        >
          {safeOptions.length === 0 && (
            <option value="">No options available</option>
          )}
          {safeOptions.map(([value, text]) => (
            <option value={value} key={value}>{text}</option>
          ))}
        </select>
      </label>
    );
  };

  const button = (text, onClick) => (
    <button className="op-primary" type="button" disabled={busy} onClick={onClick}>
      {busy ? 'Saving...' : text}
    </button>
  );

  const table = (headers, rows, render) => (
    <div className="op-table-wrap">
      <table className="op-table">
        <thead><tr>{headers.map(h => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>
          {rows?.length ? rows.map((row, i) => <tr key={row.id || i}>{render(row)}</tr>) :
            <tr><td colSpan={headers.length}>No records found.</td></tr>}
        </tbody>
      </table>
    </div>
  );

  const shell = (title, description, children) => (
    <section className="op-panel">
      <div className="op-heading">
        <div><h2>{title}</h2><p>{description}</p></div>
        <button type="button" onClick={load}>Refresh</button>
      </div>
      {error && <div className="op-error">{error}</div>}
      {notice && <div className="op-notice">{notice}</div>}
      {children}
    </section>
  );

  if (section === 'staff') return shell('Staff Management', 'Manage barbers, staff roles, commissions and attendance.',
    <>
      <h3>Add Staff Member</h3>
      <div className="op-form">
        {input('name', 'Full name', 'text', true)}
        {input('phone', 'Phone')}
        {input('email', 'Email', 'email')}
        {input('role', 'Role')}
        {input('commissionPercent', 'Commission %', 'number')}
        {input('salary', 'Monthly salary', 'number')}
      </div>
      {button('Add Staff', () => submit('/admin/staff', {
        ...form,
        commissionPercent: Number(form.commissionPercent || 0),
        salary: Number(form.salary || 0)
      }))}
      <h3>Staff Directory</h3>
      {table(['Name', 'Phone', 'Role', 'Commission', 'Salary', 'Status'], data.staff, s =>
        <>
          <td><strong>{s.name}</strong></td><td>{s.phone || '-'}</td><td>{s.role}</td>
          <td className="tabular-nums">{s.commission_percent}%</td><td className="tabular-nums">{money(s.salary)}</td>
          <td><StatusBadge value={s.active ? 'active' : 'inactive'} /></td>
        </>
      )}
      <h3>Record Attendance</h3>
      <div className="op-form">
        {select('staffId', 'Staff member', (data.staff || []).map(s => [s.id, s.name]))}
        {input('date', 'Date', 'date')}
        {select('status', 'Attendance', [['present','Present'],['absent','Absent'],['leave','Leave']])}
        {input('notes', 'Notes')}
      </div>
      {button('Save Attendance', () => {
        const staffId = form.staffId || data.staff?.[0]?.id;

        if (!staffId) {
          setError('Please add a staff member before recording attendance.');
          return;
        }

        submit('/admin/attendance', {
          staffId,
          date: form.date || today(),
          status: form.status || 'present',
          notes: form.notes || ''
        });
      })}
      <h3>Attendance History</h3>
      {table(['Staff', 'Date', 'Status', 'Check in'], data.attendance, a =>
        <><td>{a.staff_name}</td><td>{String(a.attendance_date).slice(0,10)}</td><td>{a.status}</td><td>{a.check_in ? new Date(a.check_in).toLocaleTimeString() : '-'}</td></>
      )}
    </>
  );

  if (section === 'inventory') return shell('Inventory & Suppliers', 'Track products, stock levels and suppliers.',
    <>
      <h3>Add Product</h3>
      <div className="op-form">
        {input('name', 'Product name', 'text', true)}
        {input('category', 'Category')}
        {input('sku', 'SKU')}
        {input('costPrice', 'Cost price', 'number')}
        {input('sellingPrice', 'Selling price', 'number')}
        {input('stockQuantity', 'Opening stock', 'number')}
        {input('lowStockThreshold', 'Low stock alert at', 'number')}
        {input('unit', 'Unit (pcs/ml/etc.)')}
      </div>
      {button('Add Product', () => submit('/admin/inventory', form))}
      <h3>Products</h3>
      {table(['Product', 'Category', 'Stock', 'Cost', 'Selling', 'Alert'], data.products, p =>
        <>
          <td>{p.name}</td><td>{p.category || '-'}</td>
          <td>{p.stock_quantity} {p.unit}</td><td>{money(p.cost_price)}</td>
          <td>{money(p.selling_price)}</td>
          <td>{p.low_stock ? <strong className="op-low">Low stock</strong> : 'Healthy'}</td>
        </>
      )}
      <h3>Stock In / Out</h3>
      <div className="op-form">
        {select('productId', 'Product', (data.products || []).map(p => [p.id, p.name]))}
        {select('type', 'Movement', [['in','Stock In'],['out','Stock Out']])}
        {input('quantity', 'Quantity', 'number')}
        {input('unitCost', 'Unit cost', 'number')}
        {input('reference', 'Reference / reason')}
      </div>
      {button('Save Stock Movement', () => {
        const productId = form.productId || (data.products || [])[0]?.id;
        const quantity = Number(form.quantity || 0);
        if (!productId) {
          setError('Please add a product before recording stock movement.');
          return;
        }
        if (!Number.isFinite(quantity) || quantity <= 0) {
          setError('Enter a valid stock quantity greater than zero.');
          return;
        }
        submit(`/admin/inventory/${productId}/movements`, {
          type: form.type || 'in',
          quantity,
          unitCost: Number(form.unitCost || 0),
          reference: form.reference || ''
        });
      })}
      <h3>Add Supplier</h3>
      <div className="op-form">
        {input('supplierName', 'Supplier name')}
        {input('supplierPhone', 'Phone')}
        {input('supplierEmail', 'Email', 'email')}
      </div>
      {button('Add Supplier', () => submit('/admin/suppliers', {
        name: form.supplierName, phone: form.supplierPhone, email: form.supplierEmail
      }))}
      {table(['Supplier', 'Phone', 'Email'], data.suppliers, s =>
        <><td>{s.name}</td><td>{s.phone || '-'}</td><td>{s.email || '-'}</td></>
      )}
    </>
  );

  if (section === 'pos') return shell('POS & Billing', 'Create invoices, collect partial payments and track outstanding balances.',
    <>
      <h3>Create Invoice</h3>
      <div className="op-form">
        {input('customerName', 'Customer name', 'text', true)}
        {input('customerPhone', 'Customer phone')}
        {input('itemName', 'Item / service name', 'text', true)}
        {input('quantity', 'Quantity', 'number')}
        {input('unitPrice', 'Unit price', 'number')}
        {input('discount', 'Discount', 'number')}
        {input('tax', 'Manual tax (when GST is disabled)', 'number')}
        {input('customerGstin', 'Customer GSTIN')}
        {input('placeOfSupplyStateCode', 'Place of supply state code')}
        {input('hsnSac', 'HSN / SAC code')}
        {input('amountPaid', 'Amount received', 'number')}
        <label className="op-field">
          <span>Loyalty discount reward</span>
          <select
            value={form.rewardId || ''}
            disabled={!form.customerPhone || loyaltyBalance === null}
            onChange={e => set('rewardId', e.target.value)}
          >
            <option value="">No reward selected</option>
            {loyaltyRewards
              .filter(reward =>
                reward.is_active &&
                reward.reward_type === 'discount' &&
                Number(reward.reward_value) > 0
              )
              .map(reward => (
                <option
                  key={reward.id}
                  value={reward.id}
                  disabled={loyaltyBalance !== null &&
                    loyaltyBalance < Number(reward.points_cost)}
                >
                  {reward.name} — {reward.points_cost} points — ₹{Number(reward.reward_value).toFixed(2)} off
                </option>
              ))}
          </select>
        </label>

        <div className="op-field">
          <span>Customer loyalty balance</span>
          <strong>
            {loyaltyBalance === null
              ? 'Enter a valid customer phone number'
              : `${loyaltyBalance} points available`}
          </strong>
        </div>

        {form.rewardId && (
          <div className="op-field">
            <span>Reward discount preview</span>
            <strong>
              {loyaltyRewards.find(reward => reward.id === form.rewardId)?.name || 'Selected reward'}
              {' — '}
              ₹{Number(
                loyaltyRewards.find(reward => reward.id === form.rewardId)?.reward_value || 0
              ).toFixed(2)} discount
              {' — '}
              {Number(
                loyaltyRewards.find(reward => reward.id === form.rewardId)?.points_cost || 0
              )} points
            </strong>
            <small>
              Final invoice discount includes your manual discount plus this reward discount.
            </small>
          </div>
        )}
        {select('paymentMethod', 'Payment method', [['cash','Cash'],['upi','UPI'],['card','Card'],['other','Other']])}
      </div>
      {button('Create Invoice', () => submit('/admin/pos/invoices', {
        customerName: form.customerName,
        customerPhone: form.customerPhone,
        rewardId: form.rewardId || null,
        items: [{
          name: form.itemName,
          quantity: Number(form.quantity || 1),
          unitPrice: Number(form.unitPrice || 0)
        }],
        discount: Number(form.discount || 0),
        tax: Number(form.tax || 0),
        customerGstin: form.customerGstin || '',
        placeOfSupplyStateCode: form.placeOfSupplyStateCode || '',
        hsnSac: form.hsnSac || '',
        amountPaid: Number(form.amountPaid || 0),
        paymentMethod: form.paymentMethod || 'cash'
      }))}
      <h3>Invoice History</h3>
      {table(['Invoice', 'Customer', 'Date', 'Total', 'Paid', 'Balance', 'Status', 'Action'], data.invoices, i =>
        <>
          <td>{i.invoice_number}</td><td>{i.customer_name}</td>
          <td>{new Date(i.created_at).toLocaleDateString()}</td>
          <td>{money(i.total)}</td><td>{money(i.amount_paid)}</td>
          <td>{money(i.balance)}</td>
          <td>{i.payment_status}</td>
          <td>
            <button type="button" onClick={() => setSelectedInvoice(i)}>
              View / Print
            </button>
          </td>
        </>
      )}

      {selectedInvoice && (
        <section className="invoice-print-area">
          <div className="invoice-print-actions">
            <button
              type="button"
              onClick={() => {
                const invoice = document.querySelector('.invoice-print-paper');

                if (!invoice) {
                  window.alert('Invoice preview not found.');
                  return;
                }

                const printWindow = window.open('', '_blank', 'width=900,height=750');

                if (!printWindow) {
                  window.alert('Please allow pop-ups for this website.');
                  return;
                }

                printWindow.document.open();
                printWindow.document.write(`
                  <!DOCTYPE html>
                  <html>
                    <head>
                      <title>Invoice</title>
                      <meta charset="UTF-8" />
                      <style>
                        @page {
                          size: A4 portrait;
                          margin: 12mm;
                        }

                        * {
                          box-sizing: border-box;
                        }

                        body {
                          margin: 0;
                          padding: 0;
                          background: white;
                          color: #172033;
                          font-family: Arial, sans-serif;
                          font-size: 10pt;
                        }

                        .invoice-print-paper {
                          width: 100%;
                          max-width: 100%;
                          margin: 0;
                          padding: 0;
                          border: 0;
                          background: white;
                        }

                        .invoice-print-top {
                          display: flex;
                          justify-content: space-between;
                          gap: 20px;
                        }

                        .invoice-print-table {
                          width: 100%;
                          border-collapse: collapse;
                          margin: 20px 0;
                        }

                        .invoice-print-table th,
                        .invoice-print-table td {
                          padding: 9px;
                          border: 1px solid #d9dee7;
                          text-align: left;
                        }

                        .invoice-print-table th {
                          background: #f1f3f7;
                        }

                        .invoice-print-totals {
                          max-width: 350px;
                          margin-left: auto;
                        }

                        .invoice-print-totals p {
                          display: flex;
                          justify-content: space-between;
                          gap: 20px;
                        }

                        .invoice-print-thanks {
                          margin-top: 30px;
                          text-align: center;
                          font-weight: bold;
                        }

                        @media print {
                          body {
                            -webkit-print-color-adjust: exact;
                            print-color-adjust: exact;
                          }

                          tr {
                            break-inside: avoid;
                          }
                        }
                      </style>
                    </head>
                    <body>
                      <div class="invoice-print-paper">
                        ${invoice.innerHTML}
                      </div>
                    </body>
                  </html>
                `);
                printWindow.document.close();
                printWindow.focus();
                printWindow.print();
              }}
            >
              Download PDF / Print
            </button>

            <button
              type="button"
              onClick={() => {
                const phone = String(selectedInvoice.customer_phone || '').replace(/\D/g, '');
                const waPhone = phone.length === 10 ? '91' + phone : phone;

                if (!waPhone) {
                  window.alert('Customer phone number is not available.');
                  return;
                }

                const message = [
                  'Hello ' + (selectedInvoice.customer_name || 'Customer') + ',',
                  '',
                  'Thank you for visiting ' + (
                    selectedInvoice.seller_legal_name ||
                    data.gstSettings?.sellerLegalName ||
                    data.gstSettings?.shopName ||
                    'our shop'
                  ) + '.',
                  '',
                  'Invoice: ' + selectedInvoice.invoice_number,
                  'Date: ' + new Date(selectedInvoice.created_at).toLocaleDateString(),
                  'Total: ' + money(selectedInvoice.total),
                  'Paid: ' + money(selectedInvoice.amount_paid),
                  'Balance Due: ' + money(selectedInvoice.balance),
                  'Payment Status: ' + selectedInvoice.payment_status,
                  '',
                  'Thank you for your business!'
                ].join('\n');

                window.open(
                  'https://wa.me/' + waPhone + '?text=' + encodeURIComponent(message),
                  '_blank',
                  'noopener,noreferrer'
                );
              }}
            >
              Share on WhatsApp
            </button>

            <button type="button" onClick={() => setSelectedInvoice(null)}>
              Close
            </button>
          </div>

          <div className="invoice-print-paper">
            <div className="invoice-print-top">
              <div>
                <h2>
                  {selectedInvoice.seller_legal_name ||
                    data.gstSettings?.sellerLegalName ||
                    data.gstSettings?.shopName ||
                    'Barber Shop'}
                </h2>
                <p>
                  {selectedInvoice.seller_address ||
                    data.gstSettings?.gstAddress ||
                    data.gstSettings?.address || ''}
                </p>
                {(selectedInvoice.seller_gstin ||
                  data.gstSettings?.sellerGstin) && (
                  <p>
                    <strong>GSTIN:</strong>{' '}
                    {selectedInvoice.seller_gstin ||
                      data.gstSettings?.sellerGstin}
                  </p>
                )}
              </div>

              <div>
                <h2>
                  {selectedInvoice.tax_breakdown?.gstEnabled
                    ? 'TAX INVOICE'
                    : 'PAYMENT RECEIPT'}
                </h2>
                <p><strong>Invoice:</strong> {selectedInvoice.invoice_number}</p>
                <p>
                  <strong>Date:</strong>{' '}
                  {new Date(selectedInvoice.created_at).toLocaleDateString()}
                </p>
              </div>
            </div>

            <hr />

            <h3>Bill To</h3>
            <p><strong>{selectedInvoice.customer_name}</strong></p>
            <p>{selectedInvoice.customer_phone || ''}</p>
            {selectedInvoice.customer_gstin && (
              <p><strong>Customer GSTIN:</strong> {selectedInvoice.customer_gstin}</p>
            )}
            {selectedInvoice.place_of_supply && (
              <p><strong>Place of Supply:</strong> {selectedInvoice.place_of_supply}</p>
            )}

            <table className="invoice-print-table">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>HSN/SAC</th>
                  <th>Qty</th>
                  <th>Rate</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                {(selectedInvoice.items || []).map((item, index) => (
                  <tr key={index}>
                    <td>{item.name}</td>
                    <td>{selectedInvoice.hsn_sac || '-'}</td>
                    <td>{item.quantity}</td>
                    <td>{money(item.unitPrice)}</td>
                    <td>{money(item.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="invoice-print-totals">
              <p>Subtotal: <strong>{money(selectedInvoice.subtotal)}</strong></p>
              <p>Discount: <strong>{money(selectedInvoice.discount)}</strong></p>

              {selectedInvoice.tax_breakdown?.gstEnabled && (
                <>
                  <p>
                    Taxable value:{' '}
                    <strong>{money(selectedInvoice.tax_breakdown.taxableValue)}</strong>
                  </p>

                  {selectedInvoice.tax_breakdown.interstate ? (
                    <p>
                      IGST ({selectedInvoice.gst_rate}%):{' '}
                      <strong>{money(selectedInvoice.tax_breakdown.igst)}</strong>
                    </p>
                  ) : (
                    <>
                      <p>
                        CGST ({Number(selectedInvoice.gst_rate || 0) / 2}%):{' '}
                        <strong>{money(selectedInvoice.tax_breakdown.cgst)}</strong>
                      </p>
                      <p>
                        SGST ({Number(selectedInvoice.gst_rate || 0) / 2}%):{' '}
                        <strong>{money(selectedInvoice.tax_breakdown.sgst)}</strong>
                      </p>
                    </>
                  )}
                </>
              )}

              <p>Tax: <strong>{money(selectedInvoice.tax)}</strong></p>
              <h2>Total: {money(selectedInvoice.total)}</h2>
              <p>Amount Paid: <strong>{money(selectedInvoice.amount_paid)}</strong></p>
              <p>Balance Due: <strong>{money(selectedInvoice.balance)}</strong></p>
            </div>

            <h3>Payment History</h3>
            {(selectedInvoice.payments || []).length > 0 ? (
              <table className="invoice-print-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Payment Method</th>
                    <th>Reference</th>
                    <th>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedInvoice.payments.map((payment, index) => (
                    <tr key={index}>
                      <td>
                        {payment.createdAt
                          ? new Date(payment.createdAt).toLocaleString()
                          : '-'}
                      </td>
                      <td>{String(payment.method || '-').toUpperCase()}</td>
                      <td>{payment.reference || '-'}</td>
                      <td>{money(payment.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p>No payment entries recorded.</p>
            )}

            <p>
              <strong>Payment Status:</strong> {selectedInvoice.payment_status}
            </p>
            <p>
              {selectedInvoice.tax_breakdown?.invoiceFooter ||
                selectedInvoice.invoice_notes ||
                data.gstSettings?.invoiceFooter || ''}
            </p>
            <p className="invoice-print-thanks">Thank you for your business!</p>
          </div>
        </section>
      )}

      <h3>Collect Remaining Payment</h3>
      <div className="op-form">
        {select('invoiceId', 'Invoice', (data.invoices || []).filter(i => Number(i.balance) > 0).map(i => [i.id, `${i.invoice_number} — ${i.customer_name} — ${money(i.balance)} due`]))}
        {input('paymentAmount', 'Amount received', 'number')}
        {select('collectMethod', 'Payment method', [['cash','Cash'],['upi','UPI'],['card','Card']])}
        {input('reference', 'Reference')}
      </div>
      {button('Record Payment', () => {
        const invoiceId = form.invoiceId || (data.invoices || []).find(i => Number(i.balance) > 0)?.id;
        const amount = Number(form.paymentAmount || 0);

        if (!invoiceId) {
          setError('Select an invoice with an outstanding balance.');
          return;
        }

        if (!Number.isFinite(amount) || amount <= 0) {
          setError('Enter a valid payment amount.');
          return;
        }

        submit(`/admin/pos/invoices/${invoiceId}/payments`, {
          amount,
          paymentMethod: form.collectMethod || 'cash',
          reference: form.reference || ''
        });
      })}
      <h3>Customer Memberships</h3>
      {table(['Customer', 'Phone', 'Start', 'End', 'Paid', 'Status'], data.customers, c =>
        <><td>{c.customer_name}</td><td>{c.customer_phone}</td><td>{String(c.start_date).slice(0,10)}</td><td>{String(c.end_date).slice(0,10)}</td><td>{money(c.amount_paid)}</td><td>{c.status}</td></>
      )}
      <h3>Loyalty Points Adjustment</h3>
      <div className="op-form">
        {input('loyaltyPhone', 'Customer phone')}
        {input('points', 'Points (+ add / - redeem)', 'number')}
        {input('loyaltyDescription', 'Description')}
      </div>
      {button('Save Points', () => submit('/admin/loyalty', {
        customerPhone: form.loyaltyPhone,
        points: Number(form.points),
        description: form.loyaltyDescription
      }))}
    </>
  );

  if (section === 'expenses') return shell('Expenses', 'Record shop expenses and review expense history.',
    <>
      <h3>Add Expense</h3>
      <div className="op-form">
        {input('title', 'Expense title')}
        {input('category', 'Category')}
        {input('amount', 'Amount', 'number')}
        {input('date', 'Date', 'date')}
        {select('paymentMethod', 'Payment method', [['cash','Cash'],['upi','UPI'],['card','Card'],['bank','Bank transfer']])}
        {input('notes', 'Notes')}
      </div>
      {button('Save Expense', () => submit('/admin/expenses', {
        title: form.title, category: form.category,
        amount: Number(form.amount), date: form.date || today(),
        paymentMethod: form.paymentMethod || 'cash', notes: form.notes
      }))}
      <h3>Expense History</h3>
      {table(['Date', 'Title', 'Category', 'Amount', 'Payment'], data.expenses, e =>
        <><td>{String(e.expense_date).slice(0,10)}</td><td>{e.title}</td><td>{e.category}</td><td>{money(e.amount)}</td><td>{e.payment_method}</td></>
      )}
    </>
  );

  if (section === 'reports') return shell('Business Reports', 'Review POS sales, collections, expenses and staff performance.',
    <>
      <div className="op-form">
        <label className="op-field"><span>From</span><input type="date" value={from} onChange={e => setFrom(e.target.value)} /></label>
        <label className="op-field"><span>To</span><input type="date" value={to} onChange={e => setTo(e.target.value)} /></label>
      </div>
      <button className="op-primary" type="button" onClick={load}>Generate Report</button>
      <div className="op-cards">
        {[
          ['Invoices', data.summary?.invoice_count ?? 0],
          ['Sales', money(data.summary?.sales)],
          ['Collected', money(data.summary?.collected)],
          ['Outstanding', money(data.summary?.outstanding)],
          ['Expenses', money(data.summary?.expenses)],
          ['Estimated Profit', money(data.summary?.estimated_profit)],
          ['Low Stock Products', data.inventory?.low_stock ?? 0]
        ].map(([label, value]) => <div className="op-card" key={label}><span>{label}</span><strong>{value}</strong></div>)}
      </div>
      <h3>Staff Performance</h3>
      {table(['Staff', 'Bookings', 'Collected'], data.staffPerformance, s =>
        <><td>{s.name}</td><td>{s.bookings}</td><td>{money(s.collected)}</td></>
      )}
      <h3>Invoice Status</h3>
      {table(['Payment status', 'Invoices', 'Total'], data.invoiceStatuses, s =>
        <><td>{s.payment_status}</td><td>{s.count}</td><td>{money(s.total)}</td></>
      )}
    </>
  );

  return null;
}






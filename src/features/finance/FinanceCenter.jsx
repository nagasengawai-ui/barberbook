import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '@/config/api';
import { money as formatMoney } from '@/utils/format';
import '@/styles/finance-center.css';

const money = value => formatMoney(value, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function FinanceCenter({ token }) {
  const [invoices, setInvoices] = useState([]);
  const [summary, setSummary] = useState(null);
  const [register, setRegister] = useState(null);
  const [registerHistory, setRegisterHistory] = useState([]);
  const [refunds, setRefunds] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [from, setFrom] = useState(new Date().toISOString().slice(0,10));
  const [to, setTo] = useState(new Date().toISOString().slice(0,10));

  const [refund, setRefund] = useState({invoiceId:'',amount:'',paymentMethod:'cash',reason:'',reference:''});
  const [split, setSplit] = useState({invoiceId:'',amount1:'',method1:'cash',amount2:'',method2:'upi',reference1:'',reference2:''});
  const [opening, setOpening] = useState({openingCash:'',notes:''});
  const [movement, setMovement] = useState({type:'cash_in',amount:'',reason:'',reference:''});
  const [closing, setClosing] = useState({countedCash:'',notes:''});

  const request = useCallback(
    (path, options = {}) => apiRequest(path, token, options),
    [token]
  );

  const load = useCallback(async () => {
    if (!token) return;
    setError('');
    try {
      const qs = `?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
      const [inv, sums, reg, history, refundData] = await Promise.all([
        request('/admin/pos/invoices'),
        request(`/admin/finance/summary${qs}`),
        request('/admin/finance/register/summary'),
        request('/admin/finance/registers'),
        request(`/admin/finance/refunds${qs}`)
      ]);
      setInvoices(inv.invoices || []);
      setSummary(sums);
      setRegister(reg);
      setRegisterHistory(history.registers || []);
      setRefunds(refundData.refunds || []);
    } catch (e) {
      setError(e.message);
    }
  }, [token, from, to, request]);

  useEffect(() => { load(); }, [load]);

  const run = async (path, body, method = 'POST') => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await request(path, {method, body:JSON.stringify(body)});
      setNotice('Operation completed successfully.');
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const outstanding = invoices.filter(i => Number(i.balance) > 0);
  const refundable = invoices.filter(i => Number(i.amount_paid) - Number(i.amount_refunded || 0) > 0);
  const currentRegister = register?.register;
  const expectedCash = register?.expectedCash;

  const field = (label, value, onChange, type='text', extra={}) => (
    <label className="fc-field">
      <span>{label}</span>
      <input type={type} value={value} onChange={e=>onChange(e.target.value)} {...extra}/>
    </label>
  );
  const choice = (label, value, onChange, options) => (
    <label className="fc-field">
      <span>{label}</span>
      <select value={value} onChange={e=>onChange(e.target.value)}>
        {options.map(([v,t])=><option value={v} key={v}>{t}</option>)}
      </select>
    </label>
  );
  const action = (label, fn) => (
    <button className="fc-btn" disabled={busy} onClick={fn}>{busy ? 'Please wait…' : label}</button>
  );

  return (
    <div className="fc-page">
      <div className="fc-heading">
        <div>
          <div className="fc-eyebrow">SHOP MANAGEMENT / FINANCE</div>
          <h2>Finance Center</h2>
          <p>Billing, collections, refunds, cash control and financial reconciliation.</p>
        </div>
        <button className="fc-btn fc-secondary" onClick={load}>↻ Refresh</button>
      </div>

      {error && <div className="fc-alert fc-error">{error}</div>}
      {notice && <div className="fc-alert fc-success">{notice}</div>}

      <section className="fc-panel">
        <div className="fc-panel-head">
          <div><h3>Financial Overview</h3><p>Choose a reporting period</p></div>
          <div className="fc-date-range">
            {field('From',from,setFrom,'date')}
            {field('To',to,setTo,'date')}
            <button className="fc-btn fc-secondary" onClick={load}>Apply</button>
          </div>
        </div>
        <div className="fc-stats">
          <article><span>Gross Sales</span><strong>{money(summary?.sales?.gross_sales)}</strong></article>
          <article><span>Collected</span><strong>{money(summary?.sales?.gross_collected)}</strong></article>
          <article><span>Refunds</span><strong>{money(summary?.refunds?.total)}</strong></article>
          <article><span>Net Collected</span><strong>{money(summary?.sales?.net_collected)}</strong></article>
          <article><span>Expenses</span><strong>{money(summary?.expenses?.total)}</strong></article>
          <article><span>Outstanding</span><strong>{money(summary?.outstanding?.amount)}</strong></article>
        </div>
        <div className="fc-subheading">Payment Method Breakdown</div>
        <div className="fc-methods">
          {(summary?.paymentMethods || []).length === 0 && <span className="fc-muted">No payment transactions in this period.</span>}
          {(summary?.paymentMethods || []).map(p=><div className="fc-method" key={p.payment_method}>
            <span>{p.payment_method}</span><strong>{money(p.amount)}</strong><small>{p.transactions} transactions</small>
          </div>)}
        </div>
      </section>

      <section className="fc-panel">
        <div className="fc-panel-head">
          <div><h3>Split Payment Collection</h3><p>Collect one invoice balance using two payment methods.</p></div>
        </div>
        <div className="fc-form-grid">
          {choice('Outstanding invoice',split.invoiceId,v=>setSplit(s=>({...s,invoiceId:v})),[
            ['','Select invoice'],...outstanding.map(i=>[i.id,`${i.invoice_number} · ${i.customer_name} · ${money(i.balance)} due`])
          ])}
          {field('First amount',split.amount1,v=>setSplit(s=>({...s,amount1:v})),'number',{min:'0.01',step:'0.01'})}
          {choice('First method',split.method1,v=>setSplit(s=>({...s,method1:v})),[['cash','Cash'],['upi','UPI'],['card','Card'],['other','Other']])}
          {field('First reference',split.reference1,v=>setSplit(s=>({...s,reference1:v})))}
          {field('Second amount',split.amount2,v=>setSplit(s=>({...s,amount2:v})),'number',{min:'0.01',step:'0.01'})}
          {choice('Second method',split.method2,v=>setSplit(s=>({...s,method2:v})),[['upi','UPI'],['cash','Cash'],['card','Card'],['other','Other']])}
          {field('Second reference',split.reference2,v=>setSplit(s=>({...s,reference2:v})))}
        </div>
        {action('Collect Split Payment',()=>{
          const a=Number(split.amount1), b=Number(split.amount2);
          if(!split.invoiceId || !Number.isFinite(a) || !Number.isFinite(b) || a<=0 || b<=0){
            setError('Select an invoice and enter both payment amounts.'); return;
          }
          run(`/admin/pos/invoices/${split.invoiceId}/split-payments`,{
            payments:[
              {amount:a,paymentMethod:split.method1,reference:split.reference1},
              {amount:b,paymentMethod:split.method2,reference:split.reference2}
            ]
          });
        })}
      </section>

      <section className="fc-panel">
        <div className="fc-panel-head"><div><h3>Refund Management</h3><p>Record full or partial refunds against collected invoice payments.</p></div></div>
        <div className="fc-form-grid">
          {choice('Invoice',refund.invoiceId,v=>setRefund(s=>({...s,invoiceId:v})),[
            ['','Select refundable invoice'],...refundable.map(i=>[i.id,`${i.invoice_number} · ${i.customer_name} · refundable ${money(Number(i.amount_paid)-Number(i.amount_refunded||0))}`])
          ])}
          {field('Refund amount',refund.amount,v=>setRefund(s=>({...s,amount:v})),'number',{min:'0.01',step:'0.01'})}
          {choice('Refund method',refund.paymentMethod,v=>setRefund(s=>({...s,paymentMethod:v})),[['cash','Cash'],['upi','UPI'],['card','Card'],['other','Other']])}
          {field('Reason',refund.reason,v=>setRefund(s=>({...s,reason:v})))}
          {field('Reference',refund.reference,v=>setRefund(s=>({...s,reference:v})))}
        </div>
        {action('Record Refund',()=>{
          if(!refund.invoiceId || Number(refund.amount)<=0 || refund.reason.trim().length<3){
            setError('Select an invoice, enter a valid amount and provide a reason.'); return;
          }
          if(!window.confirm('Confirm this refund record? This will update the invoice refund balance.')) return;
          run(`/admin/pos/invoices/${refund.invoiceId}/refunds`,refund);
        })}
        <div className="fc-subheading">Refund History</div>
        <div className="fc-table-wrap"><table><thead><tr><th>Invoice</th><th>Customer</th><th>Amount</th><th>Method</th><th>Reason</th><th>Date</th></tr></thead>
          <tbody>{refunds.map(r=><tr key={r.id}><td>{r.invoice_number}</td><td>{r.customer_name}</td><td>{money(r.amount)}</td><td>{r.payment_method}</td><td>{r.reason}</td><td>{new Date(r.created_at).toLocaleString()}</td></tr>)}
          {!refunds.length && <tr><td colSpan="6" className="fc-empty">No refunds recorded for this period.</td></tr>}</tbody>
        </table></div>
      </section>

      <section className="fc-panel">
        <div className="fc-panel-head"><div><h3>Cash Register</h3><p>Manage opening cash, cash movements and end-of-day reconciliation.</p></div>
          <span className={`fc-status ${currentRegister?'fc-open':'fc-closed'}`}>{currentRegister?'REGISTER OPEN':'REGISTER CLOSED'}</span>
        </div>
        {!currentRegister ? <>
          <div className="fc-form-grid">
            {field('Opening cash balance',opening.openingCash,v=>setOpening(s=>({...s,openingCash:v})),'number',{min:'0',step:'0.01'})}
            {field('Opening notes',opening.notes,v=>setOpening(s=>({...s,notes:v})))}
          </div>
          {action('Open Cash Register',()=>{
            if(opening.openingCash==='' || !Number.isFinite(Number(opening.openingCash)) || Number(opening.openingCash)<0){
              setError('Enter a valid opening cash balance.'); return;
            }
            run('/admin/finance/register/open',opening);
          })}
        </> : <>
          <div className="fc-register-balance">
            <span>Expected cash in drawer</span><strong>{money(expectedCash)}</strong>
          </div>
          <div className="fc-form-grid">
            {choice('Movement',movement.type,v=>setMovement(s=>({...s,type:v})),[['cash_in','Cash In'],['cash_out','Cash Out']])}
            {field('Amount',movement.amount,v=>setMovement(s=>({...s,amount:v})),'number',{min:'0.01',step:'0.01'})}
            {field('Reason',movement.reason,v=>setMovement(s=>({...s,reason:v})))}
            {field('Reference',movement.reference,v=>setMovement(s=>({...s,reference:v})))}
          </div>
          {action('Save Cash Movement',()=>{
            if(Number(movement.amount)<=0 || movement.reason.trim().length<3){setError('Enter a valid amount and reason.');return;}
            run('/admin/finance/register/movements',movement);
          })}
          <div className="fc-divider"></div>
          <div className="fc-form-grid">
            {field('Counted physical cash',closing.countedCash,v=>setClosing(s=>({...s,countedCash:v})),'number',{min:'0',step:'0.01'})}
            {field('Closing notes',closing.notes,v=>setClosing(s=>({...s,notes:v})))}
          </div>
          {action('Close Register & Reconcile',()=>{
            if(closing.countedCash==='' || Number(closing.countedCash)<0){setError('Enter counted cash before closing.');return;}
            if(!window.confirm('Close this register? This action records the cash difference.')) return;
            run('/admin/finance/register/close',closing);
          })}
        </>}
      </section>

      <section className="fc-panel">
        <div className="fc-panel-head"><div><h3>Invoice History</h3><p>Existing POS invoices and current balances.</p></div></div>
        <div className="fc-table-wrap"><table><thead><tr><th>Invoice</th><th>Customer</th><th>Total</th><th>Paid</th><th>Refunded</th><th>Balance</th><th>Status</th><th>Date</th></tr></thead>
          <tbody>{invoices.map(i=><tr key={i.id}>
            <td>{i.invoice_number}</td><td>{i.customer_name}</td><td>{money(i.total)}</td>
            <td>{money(i.amount_paid)}</td><td>{money(i.amount_refunded)}</td><td>{money(i.balance)}</td>
            <td><span className="fc-status">{i.payment_status}</span></td><td>{new Date(i.created_at).toLocaleDateString()}</td>
          </tr>)}{!invoices.length&&<tr><td colSpan="8" className="fc-empty">No invoices found.</td></tr>}</tbody>
        </table></div>
      </section>

      <section className="fc-panel">
        <div className="fc-panel-head"><div><h3>Cash Register History</h3><p>Previous opening and closing reconciliations.</p></div></div>
        <div className="fc-table-wrap"><table><thead><tr><th>Opened</th><th>Opening</th><th>Expected</th><th>Counted</th><th>Difference</th><th>Status</th><th>Closed</th></tr></thead>
          <tbody>{registerHistory.map(r=><tr key={r.id}><td>{new Date(r.opened_at).toLocaleString()}</td>
            <td>{money(r.opening_cash)}</td><td>{money(r.expected_cash)}</td><td>{r.counted_cash==null?'-':money(r.counted_cash)}</td>
            <td>{r.difference==null?'-':money(r.difference)}</td><td>{r.status}</td><td>{r.closed_at?new Date(r.closed_at).toLocaleString():'-'}</td>
          </tr>)}{!registerHistory.length&&<tr><td colSpan="7" className="fc-empty">No register history yet.</td></tr>}</tbody>
        </table></div>
      </section>
    </div>
  );
}

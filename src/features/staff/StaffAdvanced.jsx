import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest as request } from '@/config/api';
import StatusBadge from '@/components/common/StatusBadge.jsx';
import { firstDayOfMonth as firstDay, today } from '@/utils/format';

const money = v => `₹${Number(v || 0).toFixed(2)}`;
const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function StaffAdvanced({ token }) {
  const [tab, setTab] = useState('attendance');
  const [staff, setStaff] = useState([]);
  const [dashboard, setDashboard] = useState({});
  const [shifts, setShifts] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [payroll, setPayroll] = useState([]);
  const [commissions, setCommissions] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [from, setFrom] = useState(firstDay());
  const [to, setTo] = useState(today());
  const [form, setForm] = useState({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (key, value) => setForm(old => ({ ...old, [key]: value }));

  const load = useCallback(async () => {
    if (!token) return;
    setError('');
    try {
      const [s, d, sh, l, p, c, a] = await Promise.all([
        request('/admin/staff', token),
        request('/admin/hr/dashboard', token),
        request('/admin/hr/shifts', token),
        request('/admin/hr/leaves', token),
        request('/admin/hr/payroll', token),
        request(`/admin/hr/commissions?from=${from}&to=${to}`, token),
        request('/admin/attendance', token)
      ]);
      setStaff(s.staff || []);
      setDashboard(d);
      setShifts(sh.shifts || []);
      setLeaves(l.leaves || []);
      setPayroll(p.payroll || []);
      setCommissions(c.commissions || []);
      setAttendance(a.attendance || []);
    } catch (e) {
      setError(e.message);
    }
  }, [token, from, to]);

  useEffect(() => {
    load();
  }, [load]);

  const send = async (path, body, method = 'POST') => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await request(path, token, { method, body: JSON.stringify(body) });
      setNotice(result.message || 'Operation completed successfully.');
      setForm({});
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const field = (key, label, type = 'text') => (
    <label className="op-field" key={key}>
      <span>{label}</span>
      <input
        type={type}
        value={form[key] ?? ''}
        onChange={e => set(key, e.target.value)}
      />
    </label>
  );

  const staffSelect = () => (
    <label className="op-field">
      <span>Staff member</span>
      <select value={form.staffId || ''} onChange={e => set('staffId', e.target.value)}>
        <option value="">Select staff</option>
        {staff.filter(s => s.active).map(s => (
          <option key={s.id} value={s.id}>{s.name}</option>
        ))}
      </select>
    </label>
  );

  const table = (headers, rows, render) => (
    <div className="op-table-wrap">
      <table className="op-table">
        <thead><tr>{headers.map(h => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.length
            ? rows.map((r, i) => <tr key={r.id || i}>{render(r)}</tr>)
            : <tr><td colSpan={headers.length}>No records found.</td></tr>}
        </tbody>
      </table>
    </div>
  );

  const card = (label, value) => (
    <div className="op-card" key={label}>
      <span>{label}</span>
      <strong>{value ?? 0}</strong>
    </div>
  );

  const button = (label, fn) => (
    <button className="op-primary" type="button" disabled={busy} onClick={fn}>
      {busy ? 'Please wait…' : label}
    </button>
  );

  return (
    <section className="op-panel op-hr-panel">
      <div className="op-heading">
        <div>
          <h2>Team HR, Shifts & Payroll</h2>
          <p>Attendance check-ins, weekly shift schedules, leave approvals, commissions, and payroll.</p>
        </div>
        <button type="button" onClick={load}>Refresh</button>
      </div>

      {error && <div className="op-error">{error}</div>}
      {notice && <div className="op-notice">{notice}</div>}

      <div className="op-cards">
        {card('Total Staff', dashboard.staff?.total)}
        {card('Active Staff', dashboard.staff?.active)}
        {card('Present Today', dashboard.attendance?.present)}
        {card('Absent Today', dashboard.attendance?.absent)}
        {card('Pending Leave', dashboard.leaves?.pending)}
        {card('Pending Payroll', money(dashboard.payroll?.pending_amount))}
        {card('Paid Payroll', money(dashboard.payroll?.paid_amount))}
      </div>

      <div className="oa-tabs" role="tablist" aria-label="HR sections">
        {[
          ['attendance', 'Attendance'],
          ['shifts', 'Weekly Shifts'],
          ['leaves', 'Leave Requests'],
          ['payroll', 'Commissions & Payroll'],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`oa-tab ${tab === id ? 'active' : ''}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'attendance' && (
        <>
          <h3>Live Attendance</h3>
          <div className="op-form">
            {staffSelect()}
            {field('attendanceNotes', 'Notes')}
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {button('Check In', () => {
              const id = form.staffId || staff.find(s => s.active)?.id;
              if (!id) { setError('Add an active staff member first.'); return; }
              send('/admin/hr/attendance/check-in', { staffId: id, notes: form.attendanceNotes || '' });
            })}
            {button('Check Out', () => {
              const id = form.staffId || staff.find(s => s.active)?.id;
              if (!id) { setError('Select a staff member.'); return; }
              send('/admin/hr/attendance/check-out', { staffId: id });
            })}
          </div>

          <h3>Attendance History</h3>
          {table(['Staff', 'Date', 'Status', 'Check In', 'Check Out'], attendance, a => (
            <>
              <td><strong>{a.staff_name}</strong></td>
              <td className="tabular-nums">{String(a.attendance_date).slice(0, 10)}</td>
              <td><StatusBadge value={a.status} /></td>
              <td className="tabular-nums">{a.check_in ? new Date(a.check_in).toLocaleTimeString() : '-'}</td>
              <td className="tabular-nums">{a.check_out ? new Date(a.check_out).toLocaleTimeString() : '-'}</td>
            </>
          ))}
        </>
      )}

      {tab === 'shifts' && (
        <>
          <h3>Weekly Shift Scheduler</h3>
          <div className="op-form">
            {staffSelect()}
            <label className="op-field">
              <span>Weekday</span>
              <select value={form.weekday ?? '1'} onChange={e => set('weekday', e.target.value)}>
                {weekdays.map((d, i) => <option key={d} value={i}>{d}</option>)}
              </select>
            </label>
            {field('startTime', 'Start time', 'time')}
            {field('endTime', 'End time', 'time')}
            {field('breakMinutes', 'Break minutes', 'number')}
          </div>
          {button('Save / Update Shift', () => {
            const staffId = form.staffId || staff.find(s => s.active)?.id;
            if (!staffId) { setError('Add staff first.'); return; }
            if (!form.startTime || !form.endTime) { setError('Enter shift start and end times.'); return; }
            send('/admin/hr/shifts', {
              staffId,
              weekday: Number(form.weekday ?? 1),
              startTime: form.startTime,
              endTime: form.endTime,
              breakMinutes: Number(form.breakMinutes || 0)
            });
          })}
          {table(['Staff', 'Day', 'Start', 'End', 'Break', 'Action'], shifts, s => (
            <>
              <td><strong>{s.staff_name}</strong></td>
              <td>{weekdays[s.weekday]}</td>
              <td className="tabular-nums">{String(s.start_time).slice(0, 5)}</td>
              <td className="tabular-nums">{String(s.end_time).slice(0, 5)}</td>
              <td className="tabular-nums">{s.break_minutes} min</td>
              <td>
                <button type="button" onClick={() => send(`/admin/hr/shifts/${s.id}`, {}, 'DELETE')}>
                  Delete
                </button>
              </td>
            </>
          ))}
        </>
      )}

      {tab === 'leaves' && (
        <>
          <h3>Leave Management</h3>
          <div className="op-form">
            {staffSelect()}
            <label className="op-field">
              <span>Leave type</span>
              <select value={form.leaveType || 'casual'} onChange={e => set('leaveType', e.target.value)}>
                <option value="casual">Casual</option>
                <option value="sick">Sick</option>
                <option value="annual">Annual</option>
                <option value="unpaid">Unpaid</option>
              </select>
            </label>
            {field('startDate', 'Start date', 'date')}
            {field('endDate', 'End date', 'date')}
            {field('reason', 'Reason')}
          </div>
          {button('Submit Leave Request', () => {
            const staffId = form.staffId || staff.find(s => s.active)?.id;
            if (!staffId) { setError('Select staff.'); return; }
            send('/admin/hr/leaves', {
              staffId,
              leaveType: form.leaveType || 'casual',
              startDate: form.startDate,
              endDate: form.endDate,
              reason: form.reason || ''
            });
          })}
          {table(['Staff', 'Type', 'From', 'To', 'Reason', 'Status', 'Action'], leaves, l => (
            <>
              <td><strong>{l.staff_name}</strong></td>
              <td style={{ textTransform: 'capitalize' }}>{l.leave_type}</td>
              <td className="tabular-nums">{String(l.start_date).slice(0, 10)}</td>
              <td className="tabular-nums">{String(l.end_date).slice(0, 10)}</td>
              <td>{l.reason || '-'}</td>
              <td><StatusBadge value={l.status} /></td>
              <td>
                {l.status === 'pending' ? (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" onClick={() => send(`/admin/hr/leaves/${l.id}`, { status: 'approved' }, 'PATCH')}>Approve</button>
                    <button type="button" onClick={() => send(`/admin/hr/leaves/${l.id}`, { status: 'rejected' }, 'PATCH')}>Reject</button>
                  </div>
                ) : '-'}
              </td>
            </>
          ))}
        </>
      )}

      {tab === 'payroll' && (
        <>
          <h3>Commission Calculator</h3>
          <div className="op-form">
            <label className="op-field">
              <span>From</span>
              <input type="date" value={from} onChange={e => setFrom(e.target.value)} />
            </label>
            <label className="op-field">
              <span>To</span>
              <input type="date" value={to} onChange={e => setTo(e.target.value)} />
            </label>
          </div>
          {table(['Staff', 'Rate', 'Completed Bookings', 'Eligible Revenue', 'Commission'], commissions, c => (
            <>
              <td><strong>{c.name}</strong></td>
              <td className="tabular-nums">{c.commission_percent}%</td>
              <td className="tabular-nums">{c.completed_bookings}</td>
              <td className="tabular-nums">{money(c.eligible_revenue)}</td>
              <td className="tabular-nums"><strong>{money(c.commission)}</strong></td>
            </>
          ))}

          <h3>Generate Payroll</h3>
          <div className="op-form">
            {field('payrollStart', 'Period start', 'date')}
            {field('payrollEnd', 'Period end', 'date')}
            {field('bonus', 'Bonus', 'number')}
            {field('deductions', 'Deductions', 'number')}
          </div>
          <p className="op-hint">
            Payroll uses each active staff member&apos;s monthly salary plus completed-booking commission. Bonus and deductions apply to each staff member in this batch.
          </p>
          {button('Generate Payroll', () => {
            if (!form.payrollStart || !form.payrollEnd) { setError('Select payroll period.'); return; }
            if (form.payrollStart > form.payrollEnd) { setError('Invalid payroll period.'); return; }
            send('/admin/hr/payroll/generate', {
              startDate: form.payrollStart,
              endDate: form.payrollEnd,
              bonus: Number(form.bonus || 0),
              deductions: Number(form.deductions || 0)
            });
          })}

          <h3>Payroll History</h3>
          {table(['Staff', 'Period', 'Salary', 'Commission', 'Bonus', 'Deductions', 'Total', 'Status', 'Action'], payroll, p => (
            <>
              <td><strong>{p.staff_name}</strong></td>
              <td className="tabular-nums">{String(p.period_start).slice(0, 10)} – {String(p.period_end).slice(0, 10)}</td>
              <td className="tabular-nums">{money(p.base_salary)}</td>
              <td className="tabular-nums">{money(p.commission_amount)}</td>
              <td className="tabular-nums">{money(p.bonus)}</td>
              <td className="tabular-nums">{money(p.deductions)}</td>
              <td className="tabular-nums"><strong>{money(p.total_amount)}</strong></td>
              <td><StatusBadge value={p.status} /></td>
              <td>
                {p.status === 'pending'
                  ? <button type="button" onClick={() => send(`/admin/hr/payroll/${p.id}/pay`, {}, 'PATCH')}>Mark Paid</button>
                  : p.paid_at ? new Date(p.paid_at).toLocaleString() : '-'}
              </td>
            </>
          ))}
        </>
      )}
    </section>
  );
}

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Clock, Search, User, Users } from 'lucide-react';
import { apiRequest as api } from '@/config/api';
import StatusBadge from '@/components/common/StatusBadge.jsx';
import EmptyState from '@/components/ui/EmptyState.jsx';
import Modal from '@/components/ui/Modal.jsx';
import { formatDate, formatTime, localDate, money } from '@/utils/format';

const DAY_SLOTS = Array.from({ length: 24 }, (_, idx) => {
  const totalMinutes = 9 * 60 + idx * 30;
  return `${String(Math.floor(totalMinutes / 60)).padStart(2, '0')}:${String(totalMinutes % 60).padStart(2, '0')}`;
});

function addDays(isoDate, delta) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

function startOfWeek(isoDate) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  const day = d.getUTCDay();
  d.setUTCDate(d.getUTCDate() - day);
  return d.toISOString().slice(0, 10);
}

function startOfMonth(isoDate) {
  return `${isoDate.slice(0, 7)}-01`;
}

function endOfMonth(isoDate) {
  const [y, m] = isoDate.slice(0, 7).split('-').map(Number);
  const d = new Date(Date.UTC(y, m, 0));
  return d.toISOString().slice(0, 10);
}

function Field({ label, ...props }) {
  return (
    <label className="oa-field">
      <span>{label}</span>
      <input {...props} />
    </label>
  );
}

export default function OwnerAdvanced({ section, token }) {
  const [customers, setCustomers] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [services, setServices] = useState([]);
  const [selectedPhone, setSelectedPhone] = useState('');
  const [profile, setProfile] = useState(null);
  const [profileForm, setProfileForm] = useState({
    customerName: '', email: '', notes: ''
  });
  const [history, setHistory] = useState([]);
  const [notes, setNotes] = useState([]);
  const [search, setSearch] = useState('');
  const [note, setNote] = useState('');

  const [calendarView, setCalendarView] = useState('week');
  const [anchorDate, setAnchorDate] = useState(localDate());
  const [from, setFrom] = useState(() => startOfWeek(localDate()));
  const [to, setTo] = useState(() => addDays(startOfWeek(localDate()), 6));
  const [activeBooking, setActiveBooking] = useState(null);
  const [reschedule, setReschedule] = useState({});

  const [walkin, setWalkin] = useState({
    customerName: '', phone: '', email: '', serviceId: '',
    bookingDate: localDate(), bookingTime: '', barber: ''
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const syncRangeForView = useCallback((view, baseDate) => {
    if (view === 'day') {
      setFrom(baseDate);
      setTo(baseDate);
    } else if (view === 'week') {
      const start = startOfWeek(baseDate);
      setFrom(start);
      setTo(addDays(start, 6));
    } else if (view === 'month') {
      setFrom(startOfMonth(baseDate));
      setTo(endOfMonth(baseDate));
    }
  }, []);

  const loadCustomers = useCallback(async () => {
    const data = await api(`/admin/customers?q=${encodeURIComponent(search)}`, token);
    setCustomers(data.customers || []);
  }, [token, search]);

  const loadCalendar = useCallback(async () => {
    const data = await api(
      `/admin/calendar?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      token
    );
    setAppointments(data.appointments || []);
  }, [token, from, to]);

  const loadServices = useCallback(async () => {
    const data = await api('/admin/services', token);
    setServices(data.services || data.rows || (Array.isArray(data) ? data : []));
  }, [token]);

  useEffect(() => {
    setError('');
    if (section === 'customers') {
      loadCustomers().catch(e => setError(e.message));
    }
    if (section === 'calendar') {
      loadCalendar().catch(e => setError(e.message));
    }
    if (section === 'walkins') {
      loadServices().catch(e => setError(e.message));
    }
  }, [section, loadCustomers, loadCalendar, loadServices]);

  async function openCustomer(phone) {
    setError('');
    setSelectedPhone(phone);
    try {
      const data = await api(`/admin/customers/${encodeURIComponent(phone)}`, token);
      const savedProfile = data.profile || customers.find(c => c.phone === phone) || {};
      setProfile(savedProfile);
      setProfileForm({
        customerName: savedProfile.customer_name || '',
        email: savedProfile.email || '',
        notes: savedProfile.notes || ''
      });
      setHistory(data.bookings || []);
      setNotes(data.notes || []);
    } catch (e) {
      setError(e.message);
    }
  }

  async function saveCustomerProfile() {
    if (!selectedPhone) return;
    setLoading(true);
    setError('');
    setNotice('');

    try {
      const data = await api(
        `/admin/customers/${encodeURIComponent(selectedPhone)}`,
        token,
        {
          method: 'PUT',
          body: JSON.stringify(profileForm)
        }
      );

      setProfile(data.profile);
      setNotice('Customer profile updated successfully.');
      await loadCustomers();
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function addNote() {
    if (!note.trim() || !selectedPhone) return;
    setLoading(true);
    setError('');
    try {
      await api(`/admin/customers/${encodeURIComponent(selectedPhone)}/notes`, token, {
        method: 'POST',
        body: JSON.stringify({ note })
      });
      setNote('');
      await openCustomer(selectedPhone);
      setNotice('Customer note saved.');
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function saveReschedule(booking) {
    const value = reschedule[booking.id] || {};
    setLoading(true);
    setError('');
    try {
      await api(`/admin/bookings/${booking.id}/reschedule`, token, {
        method: 'PATCH',
        body: JSON.stringify({
          bookingDate: value.bookingDate || String(booking.booking_date).slice(0, 10),
          bookingTime: value.bookingTime || String(booking.booking_time).slice(0, 5),
          barber: value.barber ?? booking.barber
        })
      });
      setNotice('Appointment rescheduled.');
      setActiveBooking(null);
      await loadCalendar();
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function createWalkin(event) {
    event.preventDefault();
    setLoading(true);
    setError('');
    setNotice('');
    try {
      await api('/admin/walk-ins', token, {
        method: 'POST',
        body: JSON.stringify(walkin)
      });
      setNotice('Walk-in appointment created successfully.');
      setWalkin({
        customerName: '', phone: '', email: '', serviceId: '',
        bookingDate: localDate(), bookingTime: '', barber: ''
      });
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  const handleViewChange = (view) => {
    setCalendarView(view);
    syncRangeForView(view, anchorDate);
  };

  const shiftCalendar = (direction) => {
    let nextAnchor = anchorDate;
    if (calendarView === 'day') {
      nextAnchor = addDays(anchorDate, direction);
    } else if (calendarView === 'week' || calendarView === 'list') {
      nextAnchor = addDays(anchorDate, direction * 7);
    } else if (calendarView === 'month') {
      const [y, m] = anchorDate.split('-').map(Number);
      const d = new Date(Date.UTC(y, m - 1 + direction, 1));
      nextAnchor = d.toISOString().slice(0, 10);
    }
    setAnchorDate(nextAnchor);
    syncRangeForView(calendarView, nextAnchor);
  };

  const jumpToToday = () => {
    const t = localDate();
    setAnchorDate(t);
    syncRangeForView(calendarView, t);
  };

  const openRescheduleModal = (booking) => {
    setReschedule((old) => ({
      ...old,
      [booking.id]: {
        bookingDate: String(booking.booking_date).slice(0, 10),
        bookingTime: String(booking.booking_time).slice(0, 5),
        barber: booking.barber || '',
      },
    }));
    setActiveBooking(booking);
  };

  const appointmentsByDate = useMemo(() => {
    const map = {};
    for (const item of appointments) {
      const key = String(item.booking_date).slice(0, 10);
      if (!map[key]) map[key] = [];
      map[key].push(item);
    }
    return map;
  }, [appointments]);

  const weekDays = useMemo(() => {
    const start = startOfWeek(anchorDate);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [anchorDate]);

  const monthCells = useMemo(() => {
    const first = startOfMonth(anchorDate);
    const firstWeekday = new Date(`${first}T00:00:00Z`).getUTCDay();
    const gridStart = addDays(first, -firstWeekday);
    return Array.from({ length: 35 }, (_, i) => addDays(gridStart, i));
  }, [anchorDate]);

  const todayIso = localDate();
  const selectedWalkinService = services.find((s) => s.id === walkin.serviceId);

  return (
    <div>
      {error && <div className="oa-alert error" role="alert">{error}</div>}
      {notice && <div className="oa-alert success" role="status">{notice}</div>}

      {section === 'customers' && (
        <>
          <section className="oa-panel">
            <div className="oa-panel-heading">
              <div>
                <h2>Customer Directory</h2>
                <p className="oa-muted">Search customer profiles, visit history, and internal preferences.</p>
              </div>
              <span className="oa-muted tabular-nums" style={{ fontWeight: 600 }}>
                {customers.length} customers
              </span>
            </div>

            <div className="oa-toolbar">
              <div className="oa-search-box" style={{ maxWidth: 420 }}>
                <Search size={15} />
                <input
                  type="search"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Search customer name, phone or email..."
                />
              </div>
            </div>

            {customers.length > 0 ? (
              <div className="oa-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th>Phone</th>
                      <th>Visits</th>
                      <th>Completed</th>
                      <th>Total Spent</th>
                      <th>Last Visit</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {customers.map(customer => (
                      <tr key={customer.phone}>
                        <td>
                          <strong>{customer.customer_name || 'Customer'}</strong>
                          {customer.email && (
                            <small className="oa-table-subtext">{customer.email}</small>
                          )}
                        </td>
                        <td className="tabular-nums">{customer.phone}</td>
                        <td className="tabular-nums">{customer.total_bookings}</td>
                        <td className="tabular-nums">{customer.completed_bookings}</td>
                        <td className="tabular-nums"><strong>{money(customer.total_spent)}</strong></td>
                        <td className="tabular-nums">
                          {customer.last_visit ? formatDate(customer.last_visit) : '—'}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="saas-btn saas-btn-sm"
                            onClick={() => openCustomer(customer.phone)}
                          >
                            <User size={13} /> Profile
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState
                icon={Users}
                title="No customers found"
                description="Customers appear here automatically once they book or visit your shop."
              />
            )}
          </section>

          <Modal
            open={Boolean(selectedPhone)}
            onClose={() => setSelectedPhone('')}
            title={`Customer Profile — ${profile?.customer_name || selectedPhone}`}
            wide
          >
            <div className="oa-field-grid">
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))', gap: 14 }}>
                <Field
                  label="Customer name"
                  value={profileForm.customerName}
                  onChange={e => setProfileForm({ ...profileForm, customerName: e.target.value })}
                />
                <Field
                  label="Email address"
                  type="email"
                  value={profileForm.email}
                  onChange={e => setProfileForm({ ...profileForm, email: e.target.value })}
                />
              </div>

              <label className="oa-field">
                Internal profile notes
                <textarea
                  value={profileForm.notes}
                  onChange={e => setProfileForm({ ...profileForm, notes: e.target.value })}
                  placeholder="Customer preferences or general service notes..."
                  rows={3}
                />
              </label>

              <div>
                <button
                  type="button"
                  disabled={loading}
                  className="saas-btn saas-btn-primary"
                  onClick={saveCustomerProfile}
                >
                  Save Customer Profile
                </button>
              </div>

              <div>
                <h4 style={{ margin: '10px 0 10px', fontSize: 14 }}>Visit History</h4>
                {history.length > 0 ? (
                  <div className="oa-table-wrap">
                    <table style={{ minWidth: 500 }}>
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Time</th>
                          <th>Service</th>
                          <th>Staff</th>
                          <th>Amount</th>
                          <th>Payment</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {history.map(item => (
                          <tr key={item.id}>
                            <td className="tabular-nums">{formatDate(item.booking_date)}</td>
                            <td className="tabular-nums">{formatTime(item.booking_time)}</td>
                            <td>{item.service_name}</td>
                            <td>{item.barber || '-'}</td>
                            <td className="tabular-nums">{money(item.total)}</td>
                            <td><StatusBadge value={item.payment_status} /></td>
                            <td><StatusBadge value={item.status} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="oa-muted">No visit history recorded yet.</p>
                )}
              </div>

              <div>
                <h4 style={{ margin: '10px 0 8px', fontSize: 14 }}>Activity Notes</h4>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
                  <input
                    style={{
                      flex: '1 1 200px',
                      minWidth: 0,
                      height: 38,
                      padding: '0 12px',
                      border: '1px solid var(--saas-border)',
                      borderRadius: 8
                    }}
                    value={note}
                    onChange={e => setNote(e.target.value)}
                    placeholder="Add a note about preferences, style, or follow-up..."
                  />
                  <button
                    type="button"
                    disabled={loading || !note.trim()}
                    className="saas-btn saas-btn-primary"
                    onClick={addNote}
                  >
                    Add Note
                  </button>
                </div>

                {notes.map(item => (
                  <div key={item.id} style={{ padding: '10px 12px', borderBottom: '1px solid var(--saas-bg-subtle)' }}>
                    <p style={{ margin: '0 0 4px', fontSize: 13 }}>{item.note}</p>
                    <small className="oa-muted">{new Date(item.created_at).toLocaleString('en-IN')}</small>
                  </div>
                ))}
                {!notes.length && <p className="oa-muted">No notes yet.</p>}
              </div>
            </div>
          </Modal>
        </>
      )}

      {section === 'calendar' && (
        <>
          <section className="oa-panel">
            <div className="cal-toolbar">
              <div>
                <h2>Booking Calendar</h2>
                <p className="oa-muted tabular-nums">
                  {formatDate(from)} {from !== to ? `— ${formatDate(to)}` : ''} · {appointments.length} appointments
                </p>
              </div>

              <div className="cal-nav-group">
                <button type="button" className="saas-btn saas-btn-sm" onClick={() => shiftCalendar(-1)} aria-label="Previous">
                  <ChevronLeft size={15} />
                </button>
                <button type="button" className="saas-btn saas-btn-sm" onClick={jumpToToday}>
                  Today
                </button>
                <button type="button" className="saas-btn saas-btn-sm" onClick={() => shiftCalendar(1)} aria-label="Next">
                  <ChevronRight size={15} />
                </button>
              </div>

              <div className="oa-filter-pills" role="tablist" aria-label="Calendar view">
                {[
                  ['day', 'Day'],
                  ['week', 'Week'],
                  ['month', 'Month'],
                  ['list', 'Schedule List'],
                ].map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={`oa-filter-pill ${calendarView === id ? 'active' : ''}`}
                    onClick={() => handleViewChange(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 14, alignItems: 'end' }}>
              <Field label="From" type="date" value={from} onChange={e => setFrom(e.target.value)} />
              <Field label="To" type="date" value={to} onChange={e => setTo(e.target.value)} />
              <button
                type="button"
                className="saas-btn"
                onClick={() => loadCalendar().catch(e => setError(e.message))}
              >
                Apply Range
              </button>
            </div>
          </section>

          <section className="oa-panel">
            {calendarView === 'day' && (
              <div className="cal-timeline">
                {DAY_SLOTS.map((slotTime) => {
                  const slotBookings = (appointmentsByDate[anchorDate] || []).filter((b) =>
                    String(b.booking_time).slice(0, 5) === slotTime
                  );
                  return (
                    <div className="cal-slot-row" key={slotTime}>
                      <div className="cal-slot-time">{formatTime(slotTime)}</div>
                      <div className="cal-slot-body">
                        {slotBookings.length > 0 ? (
                          slotBookings.map((booking) => (
                            <button
                              key={booking.id}
                              type="button"
                              className="cal-event-chip"
                              onClick={() => openRescheduleModal(booking)}
                            >
                              <strong>{booking.customer_name}</strong>
                              <span>{booking.service_name}</span>
                              {booking.barber && <span className="oa-muted">· {booking.barber}</span>}
                              <StatusBadge value={booking.status} />
                            </button>
                          ))
                        ) : (
                          <span className="oa-muted" style={{ fontSize: 12 }}>Available slot</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {calendarView === 'week' && (
              <div className="cal-week-grid">
                {weekDays.map((dayIso) => {
                  const dayEvents = appointmentsByDate[dayIso] || [];
                  const dayLabel = new Date(`${dayIso}T00:00:00Z`).toLocaleDateString('en-IN', {
                    weekday: 'short',
                    day: '2-digit',
                    month: 'short',
                    timeZone: 'UTC',
                  });
                  return (
                    <div className="cal-week-col" key={dayIso}>
                      <div className={`cal-week-head ${dayIso === todayIso ? 'today' : ''}`}>
                        {dayLabel}
                      </div>
                      <div className="cal-week-events">
                        {dayEvents.map((booking) => (
                          <button
                            key={booking.id}
                            type="button"
                            className="cal-event-chip"
                            style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4, width: '100%', textAlign: 'left' }}
                            onClick={() => openRescheduleModal(booking)}
                          >
                            <span className="tabular-nums" style={{ fontWeight: 700, fontSize: 11 }}>
                              {formatTime(booking.booking_time)}
                            </span>
                            <strong style={{ fontSize: 12 }}>{booking.customer_name}</strong>
                            <span style={{ fontSize: 11, color: 'var(--saas-muted)' }}>{booking.service_name}</span>
                            <StatusBadge value={booking.status} />
                          </button>
                        ))}
                        {!dayEvents.length && (
                          <span className="oa-muted" style={{ fontSize: 11, padding: '8px 4px' }}>No bookings</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {calendarView === 'month' && (
              <div className="cal-month-grid">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <div className="cal-month-head" key={d}>{d}</div>
                ))}
                {monthCells.map((dayIso) => {
                  const inMonth = dayIso.slice(0, 7) === anchorDate.slice(0, 7);
                  const count = (appointmentsByDate[dayIso] || []).length;
                  return (
                    <div
                      key={dayIso}
                      className={`cal-month-cell ${inMonth ? '' : 'muted'}`}
                      onClick={() => {
                        setAnchorDate(dayIso);
                        setCalendarView('day');
                        syncRangeForView('day', dayIso);
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong
                          className="tabular-nums"
                          style={{
                            fontSize: 12,
                            color: dayIso === todayIso ? 'var(--saas-primary)' : 'inherit',
                          }}
                        >
                          {Number(dayIso.slice(8, 10))}
                        </strong>
                        {count > 0 && (
                          <span
                            className="tabular-nums"
                            style={{
                              fontSize: 10,
                              fontWeight: 700,
                              padding: '2px 6px',
                              borderRadius: 9999,
                              background: 'var(--saas-primary-soft)',
                              color: 'var(--saas-primary)',
                            }}
                          >
                            {count}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {calendarView === 'list' && (
              appointments.length > 0 ? (
                <div className="oa-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Date & Time</th>
                        <th>Customer</th>
                        <th>Service</th>
                        <th>Barber / Staff</th>
                        <th>Status</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {appointments.map(booking => (
                        <tr key={booking.id}>
                          <td className="tabular-nums">
                            <strong>{formatDate(booking.booking_date)}</strong>
                            <small className="oa-table-subtext">{formatTime(booking.booking_time)}</small>
                          </td>
                          <td>
                            <strong>{booking.customer_name}</strong>
                            <small className="oa-table-subtext">{booking.phone}</small>
                          </td>
                          <td>{booking.service_name}</td>
                          <td>{booking.barber || '-'}</td>
                          <td><StatusBadge value={booking.status} /></td>
                          <td>
                            <button
                              type="button"
                              className="saas-btn saas-btn-sm"
                              onClick={() => openRescheduleModal(booking)}
                            >
                              <Clock size={12} /> Reschedule
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState
                  icon={CalendarIcon}
                  title="No appointments in this range"
                  description="Adjust the date range or switch to Week/Month view."
                />
              )
            )}
          </section>

          <Modal
            open={Boolean(activeBooking)}
            onClose={() => setActiveBooking(null)}
            title="Reschedule Appointment"
            footer={
              <>
                <button type="button" className="saas-btn" onClick={() => setActiveBooking(null)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="saas-btn saas-btn-primary"
                  disabled={loading}
                  onClick={() => activeBooking && saveReschedule(activeBooking)}
                >
                  {loading ? 'Saving...' : 'Save Schedule'}
                </button>
              </>
            }
          >
            {activeBooking && (
              <div className="oa-field-grid">
                <div style={{ padding: 12, background: 'var(--saas-bg)', borderRadius: 8, fontSize: 13 }}>
                  <strong>{activeBooking.customer_name}</strong> · {activeBooking.service_name}
                  <div className="oa-muted" style={{ marginTop: 2 }}>{activeBooking.phone}</div>
                </div>

                <Field
                  label="New Date"
                  type="date"
                  value={reschedule[activeBooking.id]?.bookingDate || String(activeBooking.booking_date).slice(0, 10)}
                  onChange={e => setReschedule(old => ({
                    ...old,
                    [activeBooking.id]: {
                      ...old[activeBooking.id],
                      bookingDate: e.target.value,
                    }
                  }))}
                />

                <Field
                  label="New Time"
                  type="time"
                  value={reschedule[activeBooking.id]?.bookingTime || String(activeBooking.booking_time).slice(0, 5)}
                  onChange={e => setReschedule(old => ({
                    ...old,
                    [activeBooking.id]: {
                      ...old[activeBooking.id],
                      bookingTime: e.target.value,
                    }
                  }))}
                />

                <Field
                  label="Assigned Staff / Barber"
                  value={reschedule[activeBooking.id]?.barber ?? (activeBooking.barber || '')}
                  onChange={e => setReschedule(old => ({
                    ...old,
                    [activeBooking.id]: {
                      ...old[activeBooking.id],
                      barber: e.target.value,
                    }
                  }))}
                />
              </div>
            )}
          </Modal>
        </>
      )}

      {section === 'walkins' && (
        <section className="oa-panel">
          <div className="oa-panel-heading">
            <div>
              <h2>New Walk-in Appointment</h2>
              <p className="oa-muted">Quickly book customers visiting in person without an online reservation.</p>
            </div>
            {selectedWalkinService && (
              <span className="saas-status active tabular-nums">
                {selectedWalkinService.name} · {money(selectedWalkinService.price)}
              </span>
            )}
          </div>

          <form onSubmit={createWalkin} className="oa-settings-form" style={{ marginTop: 8 }}>
            <Field
              label="Customer name *"
              required
              placeholder="Full name"
              value={walkin.customerName}
              onChange={e => setWalkin({ ...walkin, customerName: e.target.value })}
            />
            <Field
              label="Phone number *"
              required
              placeholder="10-digit mobile number"
              value={walkin.phone}
              onChange={e => setWalkin({ ...walkin, phone: e.target.value })}
            />
            <Field
              label="Email (optional)"
              type="email"
              placeholder="customer@example.com"
              value={walkin.email}
              onChange={e => setWalkin({ ...walkin, email: e.target.value })}
            />
            <label>
              Service *
              <select
                required
                value={walkin.serviceId}
                onChange={e => setWalkin({ ...walkin, serviceId: e.target.value })}
              >
                <option value="">Select service</option>
                {services.map(service => (
                  <option key={service.id} value={service.id}>
                    {service.name} — ₹{service.price}
                  </option>
                ))}
              </select>
            </label>
            <Field
              label="Appointment date *"
              type="date"
              required
              value={walkin.bookingDate}
              onChange={e => setWalkin({ ...walkin, bookingDate: e.target.value })}
            />
            <Field
              label="Appointment time *"
              type="time"
              required
              value={walkin.bookingTime}
              onChange={e => setWalkin({ ...walkin, bookingTime: e.target.value })}
            />
            <Field
              label="Barber / Staff (optional)"
              placeholder="Assigned staff member"
              value={walkin.barber}
              onChange={e => setWalkin({ ...walkin, barber: e.target.value })}
            />

            <button
              disabled={loading}
              className="saas-btn saas-btn-primary"
              type="submit"
            >
              {loading ? 'Creating...' : 'Create Walk-in Booking'}
            </button>
          </form>
        </section>
      )}
    </div>
  );
}

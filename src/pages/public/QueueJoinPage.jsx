import React, { useCallback, useEffect, useState } from 'react';
import { publicApi } from '@/config/api';

const styles = {
  page: {
    minHeight: '100vh',
    background: '#f4f6fb',
    padding: '28px 16px',
    fontFamily: 'Inter, system-ui, sans-serif',
    color: '#172033'
  },
  container: { maxWidth: 560, margin: '0 auto' },
  card: {
    background: '#fff',
    border: '1px solid #e7eaf0',
    borderRadius: 20,
    padding: 24,
    marginBottom: 16,
    boxShadow: '0 8px 28px rgba(15,23,42,.045)'
  },
  muted: { color: '#64748b', fontSize: 14 },
  label: {
    color: '#64748b',
    fontSize: 12,
    fontWeight: 800,
    letterSpacing: 1.2
  },
  token: {
    fontSize: 48,
    fontWeight: 850,
    letterSpacing: -2,
    margin: '8px 0'
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: 12
  },
  metric: {
    background: '#f8fafc',
    border: '1px solid #e8edf4',
    borderRadius: 14,
    padding: 16
  },
  metricValue: {
    fontSize: 29,
    fontWeight: 800,
    marginTop: 5
  },
  input: {
    display: 'block',
    width: '100%',
    boxSizing: 'border-box',
    padding: 13,
    marginTop: 6,
    border: '1px solid #d7deea',
    borderRadius: 10,
    background: '#fff'
  },
  button: {
    width: '100%',
    border: 0,
    borderRadius: 11,
    background: '#1e40af',
    color: '#fff',
    padding: 15,
    fontWeight: 800,
    cursor: 'pointer'
  }
};

const statusInfo = {
  waiting: ['Waiting in queue', '#d97706', '#fff7ed'],
  called: ['Your turn is called!', '#2563eb', '#eff6ff'],
  in_service: ['Service in progress', '#7c3aed', '#f5f3ff'],
  completed: ['Service completed', '#059669', '#ecfdf5'],
  skipped: ['Queue entry skipped', '#64748b', '#f1f5f9'],
  cancelled: ['Queue entry cancelled', '#64748b', '#f1f5f9'],
  no_show: ['Marked as no-show', '#64748b', '#f1f5f9'],
  left: ['Queue entry closed', '#64748b', '#f1f5f9']
};

export default function QueueJoinPage({ slug, trackingToken }) {
  const [services, setServices] = useState([]);
  const [form, setForm] = useState({
    customerName: '',
    customerPhone: '',
    serviceId: ''
  });

  const [shop, setShop] = useState('');
  const [status, setStatus] = useState(null);
  const [currentTracking, setCurrentTracking] = useState(trackingToken || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  const loadTracking = useCallback(async () => {
    if (!currentTracking) return;

    try {
      const result = await publicApi(
        `/api/public/queue/${encodeURIComponent(currentTracking)}`
      );

      setStatus(result);
      setError('');
      setLastUpdated(new Date());
    } catch (e) {
      setError(e.message);
    }
  }, [currentTracking]);

  useEffect(() => {
    if (currentTracking) {
      loadTracking();
      const timer = setInterval(loadTracking, 8000);
      return () => clearInterval(timer);
    }

    if (!slug) return;

    let cancelled = false;

    publicApi(`/api/public/${encodeURIComponent(slug)}`)
      .then(d => {
        if (!cancelled) {
          setShop(d.tenant?.name || d.shop?.name || 'Bookier shop');
        }
      })
      .catch(() => {});

    publicApi(`/api/public/shops/${encodeURIComponent(slug)}/queue/services`)
      .then(d => {
        if (!cancelled) setServices(d.services || []);
      })
      .catch(e => {
        if (!cancelled) setError(e.message);
      });

    return () => { cancelled = true; };
  }, [slug, currentTracking, loadTracking]);

  async function join(e) {
    e.preventDefault();
    setBusy(true);
    setError('');

    try {
      const result = await publicApi(
        `/api/public/shops/${encodeURIComponent(slug)}/queue/join`,
        {
          method: 'POST',
          body: JSON.stringify(form)
        }
      );

      if (!result.entry?.trackingToken) {
        throw new Error('Tracking link could not be generated.');
      }

      const secret = result.entry.trackingToken;
      setCurrentTracking(secret);

      window.history.replaceState(
        {},
        '',
        `/queue/track/${encodeURIComponent(secret)}`
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  if (currentTracking) {
    const current = status;
    const info = statusInfo[current?.status] || ['Loading status', '#64748b', '#f1f5f9'];

    return (
      <main style={styles.page}>
        <div style={styles.container}>
          <header style={{ textAlign: 'center', marginBottom: 22 }}>
            <div style={{ fontWeight: 900, fontSize: 23 }}>Bookier</div>
            <p style={styles.muted}>Customer Live Queue Tracking</p>
          </header>

          {error && (
            <div style={{
              ...styles.card,
              color: '#b91c1c',
              background: '#fef2f2'
            }}>
              {error}
              <button onClick={loadTracking} style={{ marginLeft: 10 }}>
                Retry
              </button>
            </div>
          )}

          {current && (
            <>
              <section style={{ ...styles.card, textAlign: 'center' }}>
                <div style={styles.label}>YOUR TOKEN NUMBER</div>
                <div style={styles.token}>{current.token}</div>
                <span style={{
                  display: 'inline-block',
                  background: info[2],
                  color: info[1],
                  borderRadius: 30,
                  padding: '8px 15px',
                  fontWeight: 800,
                  fontSize: 13
                }}>
                  {info[0]}
                </span>
                <p style={styles.muted}>{current.shopName}</p>
                <p style={{ fontWeight: 700 }}>{current.serviceName}</p>
              </section>

              <section style={styles.grid}>
                <div style={styles.metric}>
                  <div style={styles.label}>CUSTOMERS AHEAD</div>
                  <div style={styles.metricValue}>
                    {current.peopleAhead}
                  </div>
                  <div style={styles.muted}>Before your turn</div>
                </div>

                <div style={styles.metric}>
                  <div style={styles.label}>ESTIMATED WAIT</div>
                  <div style={styles.metricValue}>
                    {current.estimatedWaitMin === current.estimatedWaitMax
                      ? `${current.estimatedWaitMin} min`
                      : `${current.estimatedWaitMin}–${current.estimatedWaitMax} min`}
                  </div>
                  <div style={styles.muted}>Approximate time</div>
                </div>
              </section>

              <section style={styles.card}>
                <div style={styles.label}>LIVE QUEUE INFORMATION</div>

                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '15px 0',
                  borderBottom: '1px solid #edf0f5'
                }}>
                  <span style={styles.muted}>Currently serving</span>
                  <strong>{current.currentServingToken || 'No one yet'}</strong>
                </div>

                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '15px 0',
                  borderBottom: '1px solid #edf0f5'
                }}>
                  <span style={styles.muted}>Assigned staff</span>
                  <strong>{current.assignedStaffName || 'Will be assigned'}</strong>
                </div>

                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '15px 0'
                }}>
                  <span style={styles.muted}>Queue position</span>
                  <strong>
                    {current.status === 'waiting'
                      ? `${current.peopleAhead + 1}`
                      : info[0]}
                  </strong>
                </div>
              </section>

              {current.status === 'waiting' && (
                <section style={{
                  ...styles.card,
                  background: '#eff6ff',
                  borderColor: '#bfdbfe'
                }}>
                  <strong style={{ color: '#1e40af' }}>
                    Your turn is approaching
                  </strong>
                  <p style={{ color: '#334155', fontSize: 14, lineHeight: 1.6 }}>
                    You can wait nearby. Keep checking your live queue status
                    and return to the shop when your turn is near.
                  </p>
                </section>
              )}

              {current.status === 'called' && (
                <section style={{
                  ...styles.card,
                  background: '#eff6ff',
                  borderColor: '#93c5fd'
                }}>
                  <strong style={{ color: '#1d4ed8' }}>
                    Please reach the service counter now.
                  </strong>
                </section>
              )}

              {current.status === 'completed' && (
                <section style={{
                  ...styles.card,
                  background: '#ecfdf5',
                  borderColor: '#a7f3d0'
                }}>
                  <strong style={{ color: '#047857' }}>
                    Thank you for visiting!
                  </strong>
                </section>
              )}

              <div style={{ textAlign: 'center', ...styles.muted }}>
                <p>Automatically refreshes every 8 seconds.</p>
                {lastUpdated && (
                  <small>Last updated: {lastUpdated.toLocaleTimeString()}</small>
                )}
                <p>Waiting time is an estimate and can change with shop rush.</p>
              </div>
            </>
          )}

          {!current && !error && (
            <section style={styles.card}>Loading your queue details...</section>
          )}
        </div>
      </main>
    );
  }

  return (
    <main style={styles.page}>
      <div style={styles.container}>
        <section style={styles.card}>
          <div style={{ fontWeight: 900, fontSize: 23 }}>Bookier</div>
          <p style={styles.label}>SMART WALK-IN QUEUE</p>
          <h1 style={{ fontSize: 30, marginBottom: 5 }}>Join the queue</h1>
          <p style={styles.muted}>{shop || slug}</p>

          {error && (
            <p style={{ color: '#b91c1c', background: '#fef2f2', padding: 12, borderRadius: 9 }}>
              {error}
            </p>
          )}

          <form onSubmit={join} style={{ display: 'grid', gap: 15 }}>
            <label>
              Your name
              <input
                required
                style={styles.input}
                value={form.customerName}
                onChange={e => setForm({ ...form, customerName: e.target.value })}
                placeholder="Enter your name"
              />
            </label>

            <label>
              Phone number (optional)
              <input
                style={styles.input}
                value={form.customerPhone}
                onChange={e => setForm({ ...form, customerPhone: e.target.value })}
                placeholder="Enter phone number"
              />
            </label>

            <label>
              Choose service
              <select
                required
                style={styles.input}
                value={form.serviceId}
                onChange={e => setForm({ ...form, serviceId: e.target.value })}
              >
                <option value="">Select service</option>
                {services.map(service => (
                  <option key={service.id} value={service.id}>
                    {service.name} · {service.duration} min
                  </option>
                ))}
              </select>
            </label>

            <button disabled={busy || !services.length} style={{
              ...styles.button,
              opacity: busy || !services.length ? 0.6 : 1
            }}>
              {busy ? 'Joining queue...' : 'Get my queue token'}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}

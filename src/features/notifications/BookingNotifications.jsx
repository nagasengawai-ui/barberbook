import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '@/config/api';

const defaults = {
  email_enabled: true,
  whatsapp_enabled: false,
  sms_enabled: false,
  reminder_24h: true,
  reminder_2h: true,
  confirmation_enabled: true,
  cancellation_enabled: true,
  reschedule_enabled: true,
  followups_enabled: false,
  thank_you_delay_hours: 2,
  review_delay_days: 3,
  rebooking_delay_days: 30,
  followup_ai_enabled: false,
  followup_language: 'auto',
  followup_config: {
    followup_thank_you: {
      enabled: false, delay: 2, unit: 'hours',
      templateName: '', templateLanguage: 'en',
      messageDraft: 'Thank you for visiting {{3}}. We look forward to seeing you again!'
    },
    followup_review: {
      enabled: false, delay: 3, unit: 'days',
      templateName: '', templateLanguage: 'en',
      messageDraft: 'We value your feedback about your experience at {{3}}. Thank you!'
    },
    followup_rebooking: {
      enabled: false, delay: 30, unit: 'days',
      templateName: '', templateLanguage: 'en',
      messageDraft: 'Ready for your next visit to {{3}}? Contact us to book.'
    }
  }
};

const panel = {
  background: 'var(--saas-surface, #fff)',
  border: '1px solid var(--saas-border, #e2e8f0)',
  borderRadius: 12,
  padding: 'clamp(14px, 2.2vw, 20px)',
  marginBottom: 18,
  boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
  minWidth: 0,
  maxWidth: '100%'
};

const button = {
  background: 'var(--saas-primary, #4f46e5)',
  color: '#fff',
  border: 0,
  borderRadius: 8,
  padding: '9px 15px',
  cursor: 'pointer',
  fontSize: 13,
  fontWeight: 600
};

const field = {
  width: '100%',
  padding: '9px 12px',
  border: '1px solid var(--saas-border, #e2e8f0)',
  borderRadius: 8,
  marginTop: 6,
  fontSize: 13,
  boxSizing: 'border-box'
};

const number = value => Number(value || 0).toLocaleString();

function Metric({ label, value, detail }) {
  return (
    <div style={panel}>
      <div style={{ color: '#777', fontSize: 13 }}>{label}</div>
      <strong style={{ display: 'block', fontSize: 28, marginTop: 7 }}>
        {value}
      </strong>
      {detail && <small style={{ color: '#777' }}>{detail}</small>}
    </div>
  );
}

function Empty({ children }) {
  return <div style={{ padding: 18, color: '#777' }}>{children}</div>;
}

const getPresetFromBusinessType = value => {
  const type = String(value || '').toLowerCase().replace(/[_-]+/g, ' ');
  if (/clinic|health|dental|doctor|medical|physio/.test(type)) return 'healthcare';
  if (/education|tutor|school|coaching|learning/.test(type)) return 'education';
  if (/fitness|gym|yoga|trainer|sports/.test(type)) return 'fitness';
  if (/repair|maintenance|plumb|electric|home service/.test(type)) return 'repair';
  if (/professional|consult|legal|account|agency/.test(type)) return 'professional';
  if (/beauty|barber|salon|spa|nail/.test(type)) return 'beauty';
  return 'beauty';
};

const getPresetMessages = preset => {
  const all = {
    beauty: [
      'Thanks for visiting {{3}}, {{1}}. We look forward to seeing you again!',
      'Hi {{1}}, how was your experience at {{3}}? We would appreciate your feedback.',
      'Hi {{1}}, ready for your next visit to {{3}}? Contact us to book.'
    ],
    healthcare: [
      'Thank you for visiting {{3}}. If you need assistance, please contact us.',
      'We value your feedback about your experience at {{3}}. Thank you.',
      'If you would like to book another visit at {{3}}, please contact us.'
    ],
    professional: [
      'Thank you for choosing {{3}}. We appreciate your trust.',
      'We would appreciate your feedback about your experience with {{3}}.',
      'Contact {{3}} if you would like to schedule another consultation.'
    ],
    education: [
      'Thank you for attending your session at {{3}}. Keep learning!',
      'We would appreciate your feedback about your learning experience at {{3}}.',
      'Contact {{3}} to schedule your next class.'
    ],
    fitness: [
      'Thanks for training with {{3}}. Keep up the great work!',
      'How was your experience at {{3}}? We would appreciate your feedback.',
      'Ready for your next session at {{3}}? Contact us to book.'
    ],
    repair: [
      'Thank you for choosing {{3}} for your service.',
      'We would appreciate your feedback about the service from {{3}}.',
      'Contact {{3}} when you need your next maintenance service.'
    ]
  };
  return all[preset] || all.beauty;
};

export default function BookingNotifications({ token, businessType }) {
  const [settings, setSettings] = useState(defaults);
  const [followupPreset, setFollowupPreset] = useState('beauty');
  const [logs, setLogs] = useState([]);
  const [queue, setQueue] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [recipient, setRecipient] = useState('');
  const [channel, setChannel] = useState('whatsapp');
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [previewBookingId, setPreviewBookingId] = useState('');
  const [previewData, setPreviewData] = useState(null);
  const [previewDrafts, setPreviewDrafts] = useState({});
  const [previewLoading, setPreviewLoading] = useState(false);

  const [customerHistorySearch, setCustomerHistorySearch] = useState('');
  const [customerHistory, setCustomerHistory] = useState([]);
  const [customerHistoryLoading, setCustomerHistoryLoading] = useState(false);
  const [customerHistorySearched, setCustomerHistorySearched] = useState(false);

  useEffect(() => {
    if (loading || !businessType) return;
    const detected = getPresetFromBusinessType(businessType);
    setFollowupPreset(detected);
    const keys = ['followup_thank_you', 'followup_review', 'followup_rebooking'];
    const allPresetMessages = ['beauty', 'healthcare', 'professional', 'education', 'fitness', 'repair'].flatMap(getPresetMessages);
    setSettings(current => {
      const hasCustom = keys.some((key, index) => {
        const value = current.followup_config?.[key]?.messageDraft || '';
        const isKnownDefault =
          value === defaults.followup_config[key].messageDraft ||
          allPresetMessages.includes(value);
        return Boolean(value) && !isKnownDefault;
      });
      if (hasCustom) return current;
      const messages = getPresetMessages(detected);
      return {
        ...current,
        followup_config: {
          ...current.followup_config,
          ...Object.fromEntries(keys.map((key, index) => [key, {
            ...(current.followup_config?.[key] || defaults.followup_config[key]),
            messageDraft: messages[index]
          }]))
        }
      };
    });
  }, [businessType, loading]);
  const request = useCallback(
    (path, options = {}) => apiRequest(path, token, options),
    [token]
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [settingData, logData, queueData, analyticsData] = await Promise.all([
        request('/booking-notifications/settings'),
        request('/booking-notifications/logs'),
        request('/booking-notifications/queue'),
        request('/booking-notifications/analytics')
      ]);
      setSettings({
        ...defaults,
        ...(settingData.settings || {}),
        followup_config: {
          ...defaults.followup_config,
          ...(settingData.settings?.followup_config || {})
        }
      });
      setLogs(logData.logs || []);
      setQueue(queueData.queue || []);
      setAnalytics(analyticsData);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [request]);

  useEffect(() => { refresh(); }, [refresh]);

  const saveSettings = async () => {
    setSaving(true);
    setMessage('');
    setError('');
    try {
      await request('/booking-notifications/settings', {
        method: 'PUT',
        body: JSON.stringify(settings)
      });
      setMessage('Notification settings saved successfully.');
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const searchCustomerHistory = async event => {
    if (event) event.preventDefault();

    const search = customerHistorySearch.trim();
    if (search.length < 2) {
      setError('Enter at least 2 characters to search customer history.');
      return;
    }

    setCustomerHistoryLoading(true);
    setCustomerHistorySearched(false);
    setCustomerHistory([]);
    setError('');

    try {
      const data = await request(
        `/booking-notifications/history?search=${encodeURIComponent(search)}`
      );
      setCustomerHistory(data.history || []);
      setCustomerHistorySearched(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setCustomerHistoryLoading(false);
    }
  };

  const loadFollowupPreview = async () => {
    const bookingId = previewBookingId.trim();

    if (!bookingId) {
      setError('Enter a valid booking ID to preview messages.');
      return;
    }

    setPreviewLoading(true);
    setPreviewData(null);
    setError('');
    setMessage('');

    try {
      const data = await request(
        `/booking-notifications/followups/preview?bookingId=${encodeURIComponent(bookingId)}`
      );

      setPreviewData(data);
      setPreviewDrafts(Object.fromEntries((data.messages || []).map(item => [item.eventType, item.message || ''])));
    } catch (err) {
      setError(err.message);
    } finally {
      setPreviewLoading(false);
    }
  };

  const copyFollowupMessage = async text => {
    try {
      await navigator.clipboard.writeText(text);
      setMessage('Message copied to clipboard.');
    } catch {
      setError('Clipboard access failed. Please copy the message manually.');
    }
  };

  const openWhatsAppMessage = eventType => {
    const rawPhone = String(previewData?.booking?.phone || '').trim();
    let phone = rawPhone.replace(/\D/g, '');
    if (phone.startsWith('00')) phone = phone.slice(2);
    if (phone.length < 11 || phone.length > 15) {
      setError('Customer phone must include the international country code, for example +919876543210.');
      return;
    }
    const text = String(previewDrafts[eventType] ?? '').trim();
    if (!text) {
      setError('Please enter a WhatsApp message first.');
      return;
    }
    setError('');
    window.open('https://wa.me/' + phone + '?text=' + encodeURIComponent(text), '_blank', 'noopener,noreferrer');
  };
  const saveConsent = async event => {
    event.preventDefault();
    setMessage('');
    setError('');

    try {
      await request('/booking-notifications/consents', {
        method: 'POST',
        body: JSON.stringify({
          ...(channel === 'email' ? { email: recipient } : { phone: recipient }),
          channel,
          consent: channel === 'whatsapp' ? false : consent
        })
      });

      setMessage(
        channel === 'whatsapp'
          ? 'WhatsApp opt-out recorded. Pending and failed WhatsApp messages for this number were cancelled.'
          : 'Customer consent preference saved.'
      );

      setRecipient('');
      setConsent(false);
      await refresh();
    } catch (err) {
      setError(err.message);
    }
  };

  const toggle = key => {
    setSettings(current => ({ ...current, [key]: !current[key] }));
  };

  const renderToggle = (key, label, description) => (
    <label key={key} style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      gap: 12, padding: '13px 0', borderBottom: '1px solid #edf0f3',
      cursor: 'pointer'
    }}>
      <span>
        <strong>{label}</strong>
        <small style={{ display: 'block', color: '#777', marginTop: 3 }}>
          {description}
        </small>
      </span>
      <input
        type="checkbox"
        checked={Boolean(settings[key])}
        onChange={() => toggle(key)}
        style={{ width: 19, height: 19 }}
      />
    </label>
  );

  if (loading) return <div style={panel}>Loading notification analytics...</div>;

  const summary = analytics?.summary || {};
  const queueStats = analytics?.queue || {};
  const channels = analytics?.channels || [];
  const events = analytics?.events || [];
  const failures = analytics?.recentFailures || [];

  const totalQueued = Object.values(queueStats).reduce(
    (sum, value) => sum + Number(value || 0), 0
  );

  return (
    <div style={{ padding: 'clamp(4px, 1vw, 10px) 0', maxWidth: 1200, margin: '0 auto', minWidth: 0 }}>
      <div style={{
        display: 'flex', justifyContent: 'space-between',
        alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20
      }}>
        <div>
          <h2 style={{ margin: 0 }}>Notification Center</h2>
          <p style={{ color: '#777', margin: '6px 0 0' }}>
            Delivery analytics, automation settings and customer consent
          </p>
        </div>
        <button style={button} onClick={refresh}>Refresh analytics</button>
      </div>

      {error && <div style={{ ...panel, color: '#b91c1c', borderColor: '#fecaca' }}>{error}</div>}
      {message && <div style={{ ...panel, color: '#047857', borderColor: '#a7f3d0' }}>{message}</div>}

      <h3>Delivery overview · Last 30 days</h3>
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit,minmax(min(155px,100%),1fr))',
        gap: 12
      }}>
        <Metric label="Total logged" value={number(summary.total)} />
        <Metric label="Successfully sent" value={number(summary.sent)} />
        <Metric label="Failed deliveries" value={number(summary.failed)} />
        <Metric label="Success rate" value={`${Number(summary.success_rate || 0)}%`} />
      </div>

      <h3>Live queue status</h3>
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit,minmax(min(145px,100%),1fr))',
        gap: 12
      }}>
        <Metric label="All queue jobs" value={number(totalQueued)} />
        <Metric label="Pending" value={number(queueStats.pending)} />
        <Metric label="Processing" value={number(queueStats.processing)} />
        <Metric label="Sent in queue" value={number(queueStats.sent)} />
        <Metric label="Failed in queue" value={number(queueStats.failed)} />
      </div>

      <section style={panel}>
        <h3 style={{ marginTop: 0 }}>Channel performance</h3>
        {!channels.length ? <Empty>No delivery logs available for this period.</Empty> : (
          <div style={{ display: 'grid', gap: 18 }}>
            {channels.map(item => {
              const rate = Number(item.success_rate || 0);
              return (
                <div key={item.channel}>
                  <div style={{
                    display: 'flex', justifyContent: 'space-between',
                    gap: 10, flexWrap: 'wrap'
                  }}>
                    <strong style={{ textTransform: 'capitalize' }}>{item.channel}</strong>
                    <span>{number(item.sent)} sent / {number(item.total)} total · {rate}%</span>
                  </div>
                  <div style={{
                    height: 10, background: '#e5e7eb',
                    borderRadius: 20, overflow: 'hidden', marginTop: 8
                  }}>
                    <div style={{
                      height: '100%', width: `${Math.min(100, Math.max(0, rate))}%`,
                      background: '#16a34a', borderRadius: 20
                    }} />
                  </div>
                  <small style={{ color: '#777' }}>
                    {number(item.failed)} failed
                  </small>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section style={panel}>
        <h3 style={{ marginTop: 0 }}>Event performance</h3>
        <div style={{ overflowX: 'auto', maxWidth: '100%', WebkitOverflowScrolling: 'touch' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 500 }}>
            <thead>
              <tr>
                {['Event', 'Total', 'Sent', 'Failed'].map(item => (
                  <th key={item} style={{ textAlign: 'left', padding: 10, borderBottom: '1px solid #ddd' }}>{item}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {events.map(item => (
                <tr key={item.event_type}>
                  <td style={{ padding: 10 }}>{item.event_type}</td>
                  <td style={{ padding: 10 }}>{number(item.total)}</td>
                  <td style={{ padding: 10, color: '#047857' }}>{number(item.sent)}</td>
                  <td style={{ padding: 10, color: '#b91c1c' }}>{number(item.failed)}</td>
                </tr>
              ))}
              {!events.length && <tr><td colSpan="4"><Empty>No event data yet.</Empty></td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section style={{ ...panel, borderColor: failures.length ? '#fecaca' : undefined }}>
        <h3 style={{ marginTop: 0 }}>Recent delivery failures</h3>
        <div style={{ overflowX: 'auto', maxWidth: '100%', WebkitOverflowScrolling: 'touch' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 650 }}>
            <thead>
              <tr>
                {['Date', 'Event', 'Channel', 'Recipient', 'Error'].map(item => (
                  <th key={item} style={{ textAlign: 'left', padding: 10, borderBottom: '1px solid #ddd' }}>{item}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {failures.map(item => (
                <tr key={item.id}>
                  <td style={{ padding: 10 }}>{item.created_at ? new Date(item.created_at).toLocaleString() : '-'}</td>
                  <td style={{ padding: 10 }}>{item.event_type}</td>
                  <td style={{ padding: 10 }}>{item.channel}</td>
                  <td style={{ padding: 10 }}>{item.recipient}</td>
                  <td style={{ padding: 10, color: '#b91c1c' }}>{item.error_message || 'No error details'}</td>
                </tr>
              ))}
              {!failures.length && <tr><td colSpan="5"><Empty>No failed deliveries in the last 30 days.</Empty></td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section style={panel}>
        <h3 style={{ marginTop: 0 }}>WhatsApp Follow-up Automation</h3>

        <p style={{ color: '#777', fontSize: 13 }}>
          Automatically schedule customer follow-ups after a booking is completed.
          Customer WhatsApp consent is required.
        </p>

        {renderToggle(
          'followups_enabled',
          'Enable automated follow-ups',
          'Schedules thank-you, review and rebooking messages.'
        )}

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit,minmax(min(180px,100%),1fr))',
          gap: 12,
          marginTop: 14
        }}>
          <label>
            Thank-you delay (hours)
            <input
              style={field}
              type="number"
              min="1"
              max="365"
              value={settings.thank_you_delay_hours ?? 2}
              onChange={event => setSettings(current => ({
                ...current,
                thank_you_delay_hours: Number(event.target.value)
              }))}
            />
          </label>

          <label>
            Review request delay (days)
            <input
              style={field}
              type="number"
              min="1"
              max="365"
              value={settings.review_delay_days ?? 3}
              onChange={event => setSettings(current => ({
                ...current,
                review_delay_days: Number(event.target.value)
              }))}
            />
          </label>

          <label>
            Rebooking reminder (days)
            <input
              style={field}
              type="number"
              min="1"
              max="365"
              value={settings.rebooking_delay_days ?? 30}
              onChange={event => setSettings(current => ({
                ...current,
                rebooking_delay_days: Number(event.target.value)
              }))}
            />
          </label>

          <label>
            Message language
            <select
              style={field}
              value={settings.followup_language || 'auto'}
              onChange={event => setSettings(current => ({
                ...current,
                followup_language: event.target.value
              }))}
            >
              <option value="auto">Customer preferred language</option>
              <option value="en">English</option>
              <option value="hi">Hindi</option>
              <option value="hinglish">Hinglish</option>
            </select>
          </label>
        </div>

        <div style={{ marginTop: 18, marginBottom: 16 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>
            Business category message preset
          </label>
          <select
            style={field}
            value={followupPreset}
            onChange={event => {
              const preset = event.target.value;
              setFollowupPreset(preset);

              const messages = getPresetMessages(preset);

              const keys = [
                'followup_thank_you',
                'followup_review',
                'followup_rebooking'
              ];

              setSettings(current => ({
                ...current,
                followup_config: Object.fromEntries(keys.map((key, index) => [
                  key,
                  {
                    ...(current.followup_config?.[key] || defaults.followup_config[key]),
                    messageDraft: messages[preset][index]
                  }
                ]))
              }));
            }}
          >
            <option value="beauty">Beauty / Barber / Salon / Spa</option>
            <option value="healthcare">Healthcare / Clinic / Dental</option>
            <option value="professional">Professional Services</option>
            <option value="education">Education / Tutor</option>
            <option value="fitness">Fitness / Yoga</option>
            <option value="repair">Repair / Home Services</option>
          </select>
          <p style={{ color: '#777', fontSize: 12 }}>
            Presets fill editable message drafts. Choose the correct approved Meta template separately.
          </p>
        </div>

        {[
          ['followup_thank_you', 'Thank-you message'],
          ['followup_review', 'Review request'],
          ['followup_rebooking', 'Rebooking reminder']
        ].map(([eventKey, title]) => {
          const config = settings.followup_config?.[eventKey] ||
            defaults.followup_config[eventKey];

          const updateConfig = patch => setSettings(current => ({
            ...current,
            followup_config: {
              ...defaults.followup_config,
              ...(current.followup_config || {}),
              [eventKey]: {
                ...defaults.followup_config[eventKey],
                ...(current.followup_config?.[eventKey] || {}),
                ...patch
              }
            }
          }));

          return (
            <div key={eventKey} style={{
              border: '1px solid var(--saas-border, #e2e8f0)',
              borderRadius: 10,
              padding: 14,
              marginBottom: 12
            }}>
              <label style={{ display: 'flex', gap: 9, alignItems: 'center', fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={config.enabled}
                  onChange={event => updateConfig({ enabled: event.target.checked })}
                />
                {title} enabled
              </label>

              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit,minmax(min(160px,100%),1fr))',
                gap: 10,
                marginTop: 12
              }}>
                <label>
                  Delay
                  <input
                    style={field}
                    type="number"
                    min="1"
                    max="365"
                    value={config.delay}
                    onChange={event => updateConfig({
                      delay: Math.max(1, Math.min(365, Number(event.target.value) || 1))
                    })}
                  />
                </label>
                <label>
                  Delay unit
                  <select
                    style={field}
                    value={config.unit}
                    onChange={event => updateConfig({ unit: event.target.value })}
                  >
                    <option value="hours">Hours</option>
                    <option value="days">Days</option>
                  </select>
                </label>
                <label>
                  Meta approved template name
                  <input
                    style={field}
                    value={config.templateName}
                    placeholder="approved_template_name"
                    onChange={event => updateConfig({
                      templateName: event.target.value.trim().toLowerCase()
                    })}
                  />
                </label>
                <label>
                  Meta template language
                  <input
                    style={field}
                    value={config.templateLanguage}
                    placeholder="en"
                    onChange={event => updateConfig({
                      templateLanguage: event.target.value
                    })}
                  />
                </label>
              </div>

              <label style={{ display: 'block', marginTop: 12 }}>
                Editable message draft
                <textarea
                  style={{ ...field, minHeight: 85, resize: 'vertical' }}
                  maxLength={1024}
                  value={config.messageDraft}
                  onChange={event => updateConfig({ messageDraft: event.target.value })}
                />
              </label>
              <p style={{ color: '#777', fontSize: 11 }}>
                Draft preview only. Delivery uses the approved Meta template.
                Placeholders: {'{{1}}'} customer, {'{{2}}'} service, {'{{3}}'} business.
              </p>
            </div>
          );
        })}

        {renderToggle(
          'followup_ai_enabled',
          'AI-personalized messages',
          'AI setting preference. Rule-based messages remain the fallback.'
        )}

        <div style={{ marginTop: 18 }}>
          <button
            style={button}
            disabled={saving}
            onClick={saveSettings}
          >
            {saving ? 'Saving...' : 'Save follow-up settings'}
          </button>
        </div>

        <p style={{
          color: '#92400e',
          background: '#fffbeb',
          border: '1px solid #fde68a',
          borderRadius: 8,
          padding: 12,
          fontSize: 13,
          marginTop: 16
        }}>
          Live WhatsApp delivery must remain disabled until Meta templates,
          customer consent and production sending configuration are verified.
        </p>
      </section>

      <section style={panel}>
        <h3 style={{ marginTop: 0 }}>Follow-up Message Preview</h3>

        <p style={{ color: '#777', fontSize: 13 }}>
          Enter a booking ID to preview all three messages. Preview does not
          send WhatsApp messages or create queue jobs.
        </p>

        <div style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 10,
          alignItems: 'end'
        }}>
          <label style={{ flex: '1 1 min(260px, 100%)', minWidth: 0 }}>
            Booking ID
            <input
              style={field}
              value={previewBookingId}
              onChange={event => setPreviewBookingId(event.target.value)}
              placeholder="Paste booking UUID"
            />
          </label>

          <button
            style={button}
            disabled={previewLoading || !previewBookingId.trim()}
            onClick={loadFollowupPreview}
          >
            {previewLoading ? 'Generating...' : 'Generate preview'}
          </button>
        </div>

        {previewData && (
          <div style={{ marginTop: 18 }}>
            <p style={{ color: '#047857', fontSize: 13 }}>
              Preview generated · No message was sent
            </p>

            {previewData.messages?.map(item => (
              <div
                key={item.eventType}
                style={{
                  border: '1px solid #e5e7eb',
                  borderRadius: 10,
                  padding: 14,
                  marginTop: 12
                }}
              >
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 10
                }}>
                  <strong>{item.eventType.replaceAll('_', ' ')}</strong>

                  <button
                    type="button"
                    style={{ ...button, padding: '7px 11px', fontSize: 12 }}
                    disabled={!previewData.booking?.phone}
                    onClick={() => openWhatsAppMessage(item.eventType)}
                  >
                    Open WhatsApp
                  </button>
                  <button
                    type="button"
                    style={{ ...button, padding: '7px 11px', fontSize: 12 }}
                    onClick={() => copyFollowupMessage(previewDrafts[item.eventType] ?? item.message)}
                  >
                    Copy message
                  </button>
                </div>

                <textarea
                  style={{ ...field, minHeight: 105, marginTop: 12, resize: 'vertical', lineHeight: 1.5 }}
                  aria-label={'Edit ' + item.eventType.replaceAll('_', ' ') + ' WhatsApp message'}
                  value={previewDrafts[item.eventType] ?? item.message}
                  onChange={event => setPreviewDrafts(current => ({
                    ...current,
                    [item.eventType]: event.target.value
                  }))}
                />
              </div>
            ))}
          </div>
        )}
      </section>

      <section style={panel}>
        <h3 style={{ marginTop: 0 }}>Notification channels</h3>
        {renderToggle('email_enabled', 'Email notifications', 'Requires configured email provider and customer consent.')}
        {renderToggle('whatsapp_enabled', 'Background WhatsApp automation (optional)', 'Requires an official WhatsApp Cloud API/provider and customer consent. Manual Click-to-Chat works without API; the owner presses Send in WhatsApp.')}
        {renderToggle('sms_enabled', 'SMS notifications', 'Requires Twilio configuration and customer consent.')}
      </section>

      <section style={panel}>
        <h3 style={{ marginTop: 0 }}>Automated booking events</h3>
        {renderToggle('confirmation_enabled', 'Booking confirmation', 'Notify customers when a booking is created or confirmed.')}
        {renderToggle('cancellation_enabled', 'Cancellation updates', 'Notify customers when a booking is cancelled.')}
        {renderToggle('reschedule_enabled', 'Reschedule updates', 'Notify customers when appointment timing changes.')}
        {renderToggle('reminder_24h', '24-hour reminder', 'Schedule a reminder one day before the appointment.')}
        {renderToggle('reminder_2h', '2-hour reminder', 'Schedule a reminder two hours before the appointment.')}
        <div style={{ marginTop: 18 }}>
          <button style={button} disabled={saving} onClick={saveSettings}>
            {saving ? 'Saving...' : 'Save notification settings'}
          </button>
        </div>
      </section>

      <section style={panel}>
        <h3 style={{ marginTop: 0 }}>Customer communication consent</h3>

        <p style={{ color: '#777', fontSize: 13 }}>
          Email and SMS preferences can be recorded here. WhatsApp permission
          must be provided by the customer through the public booking form.
        </p>

        <form onSubmit={saveConsent} style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit,minmax(min(170px,100%),1fr))',
          gap: 12, alignItems: 'end'
        }}>
          <label>
            {channel === 'email' ? 'Customer email address' : 'Customer phone'}
            <input
              style={field}
              value={recipient}
              onChange={event => setRecipient(event.target.value)}
              type={channel === 'email' ? 'email' : 'tel'}
              placeholder={channel === 'email' ? 'customer@example.com' : 'Customer phone'}
              required
            />
          </label>

          <label>
            Channel
            <select style={field} value={channel} onChange={event => {
              setChannel(event.target.value);
              setRecipient('');
              setConsent(false);
            }}>
              <option value="whatsapp">WhatsApp</option>
              <option value="sms">SMS</option>
              <option value="email">Email</option>
            </select>
          </label>

          {channel === 'whatsapp' ? (
            <>
              <p style={{
                color: '#8a4b08',
                background: '#fff8e8',
                padding: 10,
                borderRadius: 8,
                fontSize: 13,
                margin: 0
              }}>
                Do not use this action to grant permission. It records a
                WhatsApp opt-out for both appointment updates and post-visit
                follow-ups, and cancels pending messages.
              </p>
              <button style={button} type="submit">
                Record WhatsApp opt-out
              </button>
            </>
          ) : (
            <>
              <label style={{
                display: 'flex',
                gap: 8,
                alignItems: 'center',
                padding: 10
              }}>
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={event => setConsent(event.target.checked)}
                />
                Customer has given consent
              </label>
              <button style={button} type="submit">
                Save consent
              </button>
            </>
          )}
        </form>
      </section>

      <section style={panel}>
        <h3 style={{ marginTop: 0 }}>Customer-wise WhatsApp History</h3>

        <p style={{ color: '#777', fontSize: 13 }}>
          Search using customer name or WhatsApp phone number to view
          that customer's delivery history.
        </p>

        <form
          onSubmit={searchCustomerHistory}
          style={{
            display: 'flex',
            gap: 10,
            flexWrap: 'wrap',
            alignItems: 'end'
          }}
        >
          <label style={{ flex: '1 1 min(260px, 100%)', minWidth: 0 }}>
            Customer name or phone
            <input
              style={field}
              value={customerHistorySearch}
              onChange={event => setCustomerHistorySearch(event.target.value)}
              placeholder="Enter customer name or phone number"
              minLength={2}
            />
          </label>

          <button
            type="submit"
            style={button}
            disabled={customerHistoryLoading || customerHistorySearch.trim().length < 2}
          >
            {customerHistoryLoading ? 'Searching...' : 'Search history'}
          </button>
        </form>

        {customerHistorySearched && (
          <div style={{ marginTop: 16 }}>
            <p style={{ color: '#555', fontSize: 13 }}>
              {customerHistory.length} WhatsApp record(s) found.
            </p>

            <div style={{ overflowX: 'auto', maxWidth: '100%', WebkitOverflowScrolling: 'touch' }}>
              <table style={{
                width: '100%',
                borderCollapse: 'collapse',
                minWidth: 780
              }}>
                <thead>
                  <tr>
                    {[
                      'Date',
                      'Customer',
                      'Phone',
                      'Service',
                      'Booking status',
                      'Event',
                      'Status',
                      'Error'
                    ].map(item => (
                      <th
                        key={item}
                        style={{
                          textAlign: 'left',
                          padding: 10,
                          borderBottom: '1px solid #ddd'
                        }}
                      >
                        {item}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {customerHistory.map(item => (
                    <tr key={item.id}>
                      <td style={{ padding: 10 }}>
                        {item.created_at
                          ? new Date(item.created_at).toLocaleString()
                          : '-'}
                      </td>
                      <td style={{ padding: 10 }}>
                        {item.customer_name || '-'}
                      </td>
                      <td style={{ padding: 10 }}>{item.recipient || '-'}</td>
                      <td style={{ padding: 10 }}>{item.service_name || '-'}</td>
                      <td style={{ padding: 10 }}>{item.booking_status || '-'}</td>
                      <td style={{ padding: 10 }}>{item.event_type}</td>
                      <td style={{
                        padding: 10,
                        color: item.status === 'sent' ? '#047857' :
                          item.status === 'failed' ? '#b91c1c' : '#555'
                      }}>
                        {item.status}
                      </td>
                      <td style={{ padding: 10, color: '#b91c1c' }}>
                        {item.error_message || '-'}
                      </td>
                    </tr>
                  ))}

                  {!customerHistory.length && (
                    <tr>
                      <td colSpan="7">
                        <Empty>No WhatsApp history found for this customer.</Empty>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      <section style={panel}>
        <h3 style={{ marginTop: 0 }}>Recent delivery history</h3>
        <div style={{ overflowX: 'auto', maxWidth: '100%', WebkitOverflowScrolling: 'touch' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 650 }}>
            <thead>
              <tr>
                {['Date', 'Event', 'Channel', 'Recipient', 'Status', 'Error'].map(item => (
                  <th key={item} style={{ textAlign: 'left', padding: 10, borderBottom: '1px solid #ddd' }}>{item}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {logs.map(log => (
                <tr key={log.id}>
                  <td style={{ padding: 10 }}>{log.created_at ? new Date(log.created_at).toLocaleString() : '-'}</td>
                  <td style={{ padding: 10 }}>{log.event_type}</td>
                  <td style={{ padding: 10 }}>{log.channel}</td>
                  <td style={{ padding: 10 }}>{log.recipient}</td>
                  <td style={{ padding: 10 }}>{log.status}</td>
                  <td style={{ padding: 10, color: '#b91c1c' }}>{log.error_message || '-'}</td>
                </tr>
              ))}
              {!logs.length && <tr><td colSpan="6"><Empty>No delivery activity yet.</Empty></td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest as call } from '@/config/api';
import { getRows as rows } from '@/utils/format';
import '@/styles/growth-center.css';
const triggerLabels = {
  booking_reminder: 'Booking reminder',
  booking_followup: 'Booking follow-up',
  inactive_customer: 'Inactive customer',
  birthday: 'Birthday',
  winback: 'Win-back'
};

export default function GrowthCenter({ token }) {
  const [overview, setOverview] = useState({});
  const [rules, setRules] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [runs, setRuns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState('overview');

  const [ruleForm, setRuleForm] = useState({
    name: '',
    trigger_type: 'booking_reminder'
  });
  const [campaignForm, setCampaignForm] = useState({
    name: '',
    channel: 'whatsapp',
    message: '',
    scheduled_at: ''
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const results = await Promise.all([
        call('/growth/overview', token),
        call('/growth/rules', token),
        call('/growth/campaigns', token),
        call('/growth/runs', token)
      ]);
      setOverview(results[0]?.overview || results[0] || {});
      setRules(rows(results[1], 'rules'));
      setCampaigns(rows(results[2], 'campaigns'));
      setRuns(rows(results[3], 'runs'));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  async function createRule(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await call('/growth/rules', token, {
        method: 'POST',
        body: JSON.stringify({
          name: ruleForm.name,
          trigger_type: ruleForm.trigger_type,
          enabled: true,
          config: {}
        })
      });
      setRuleForm({ name: '', trigger_type: 'booking_reminder' });
      setNotice('Automation rule created.');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleRule(rule) {
    setBusy(true);
    setError('');
    try {
      await call(`/growth/rules/${rule.id}`, token, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: !rule.enabled })
      });
      setNotice('Automation rule updated.');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteRule(rule) {
    if (!window.confirm(`Delete automation rule "${rule.name}"?`)) return;
    setBusy(true);
    setError('');
    try {
      await call(`/growth/rules/${rule.id}`, token, { method: 'DELETE' });
      setNotice('Automation rule deleted.');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function createCampaign(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const scheduledAt = campaignForm.scheduled_at
        ? new Date(campaignForm.scheduled_at).toISOString()
        : null;

      await call('/growth/campaigns', token, {
        method: 'POST',
        body: JSON.stringify({
          name: campaignForm.name,
          channel: campaignForm.channel,
          message: campaignForm.message,
          scheduled_at: scheduledAt
        })
      });

      setCampaignForm({
        name: '',
        channel: 'whatsapp',
        message: '',
        scheduled_at: ''
      });
      setNotice('Campaign saved. Delivery is not activated yet.');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const stat = (label, value) => (
    <div className="growth-stat" key={label}>
      <span>{label}</span>
      <strong>{value ?? 0}</strong>
    </div>
  );

  const dateLabel = value => {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
  };

  return (
    <div className="growth-center">
      <div className="growth-heading">
        <div>
          <span className="growth-kicker">CUSTOMER RETENTION & MARKETING</span>
          <h2>Growth Center</h2>
          <p>Automate follow-ups, build campaigns and monitor engagement.</p>
        </div>
        <button className="growth-button secondary" onClick={load} disabled={loading || busy}>
          ↻ Refresh
        </button>
      </div>

      {error && <div className="growth-alert error">{error}</div>}
      {notice && <div className="growth-alert success">{notice}</div>}

      <div className="growth-tabs">
        {[
          ['overview', 'Overview'],
          ['automations', 'Automations'],
          ['campaigns', 'Campaigns'],
          ['activity', 'Run History']
        ].map(([id, label]) => (
          <button key={id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="growth-panel">Loading Growth Center...</div>
      ) : (
        <>
          {tab === 'overview' && (
            <>
              <div className="growth-stats">
                {stat('Automation rules', overview.total_rules ?? rules.length)}
                {stat('Active rules', overview.active_rules ?? rules.filter(r => r.enabled).length)}
                {stat('Campaigns', overview.total_campaigns ?? campaigns.length)}
                {stat('Automation runs', overview.total_runs ?? runs.length)}
              </div>
              <div className="growth-grid">
                <section className="growth-panel">
                  <h3>Automation opportunities</h3>
                  <div className="growth-opportunity">
                    <strong>Booking reminders</strong>
                    <p>Reduce missed appointments with timely reminders.</p>
                  </div>
                  <div className="growth-opportunity">
                    <strong>Post-visit follow-ups</strong>
                    <p>Encourage reviews and repeat bookings after a visit.</p>
                  </div>
                  <div className="growth-opportunity">
                    <strong>Win-back customers</strong>
                    <p>Reconnect with customers who have not returned.</p>
                  </div>
                </section>
                <section className="growth-panel">
                  <h3>Recent campaign activity</h3>
                  {campaigns.slice(0, 5).length ? campaigns.slice(0, 5).map(c => (
                    <div className="growth-list-row" key={c.id}>
                      <div><strong>{c.name}</strong><small>{c.channel} · {c.status}</small></div>
                      <span>{dateLabel(c.created_at)}</span>
                    </div>
                  )) : <p className="growth-muted">No campaigns created yet.</p>}
                </section>
              </div>
            </>
          )}

          {tab === 'automations' && (
            <div className="growth-grid">
              <section className="growth-panel">
                <h3>Create automation rule</h3>
                <form className="growth-form" onSubmit={createRule}>
                  <label>Rule name
                    <input required maxLength="120" value={ruleForm.name}
                      onChange={e => setRuleForm({ ...ruleForm, name: e.target.value })}
                      placeholder="Example: Appointment reminder" />
                  </label>
                  <label>Trigger
                    <select value={ruleForm.trigger_type}
                      onChange={e => setRuleForm({ ...ruleForm, trigger_type: e.target.value })}>
                      {Object.entries(triggerLabels).map(([value, label]) =>
                        <option key={value} value={value}>{label}</option>
                      )}
                    </select>
                  </label>
                  <button className="growth-button" disabled={busy}>Create rule</button>
                </form>
              </section>
              <section className="growth-panel">
                <h3>Your automation rules ({rules.length})</h3>
                {rules.length ? rules.map(rule => (
                  <div className="growth-rule" key={rule.id}>
                    <div>
                      <strong>{rule.name}</strong>
                      <small>{triggerLabels[rule.trigger_type] || rule.trigger_type}</small>
                      <span className={`growth-status ${rule.enabled ? 'enabled' : 'disabled'}`}>
                        {rule.enabled ? 'Enabled' : 'Disabled'}
                      </span>
                    </div>
                    <div className="growth-actions">
                      <button className="growth-button secondary" disabled={busy}
                        onClick={() => toggleRule(rule)}>
                        {rule.enabled ? 'Disable' : 'Enable'}
                      </button>
                      <button className="growth-button danger" disabled={busy}
                        onClick={() => deleteRule(rule)}>Delete</button>
                    </div>
                  </div>
                )) : <p className="growth-muted">No automation rules yet.</p>}
              </section>
            </div>
          )}

          {tab === 'campaigns' && (
            <div className="growth-grid">
              <section className="growth-panel">
                <h3>Create campaign</h3>
                <form className="growth-form" onSubmit={createCampaign}>
                  <label>Campaign name
                    <input required maxLength="120" value={campaignForm.name}
                      onChange={e => setCampaignForm({ ...campaignForm, name: e.target.value })}
                      placeholder="Example: Festival offers" />
                  </label>
                  <label>Channel
                    <select value={campaignForm.channel}
                      onChange={e => setCampaignForm({ ...campaignForm, channel: e.target.value })}>
                      <option value="whatsapp">WhatsApp</option>
                      <option value="sms">SMS</option>
                      <option value="email">Email</option>
                    </select>
                  </label>
                  <label>Message
                    <textarea required rows="5" maxLength="5000" value={campaignForm.message}
                      onChange={e => setCampaignForm({ ...campaignForm, message: e.target.value })}
                      placeholder="Write your customer campaign message..." />
                  </label>
                  <label>Schedule (optional)
                    <input type="datetime-local" value={campaignForm.scheduled_at}
                      onChange={e => setCampaignForm({ ...campaignForm, scheduled_at: e.target.value })} />
                  </label>
                  <button className="growth-button" disabled={busy}>Save campaign</button>
                  <small className="growth-muted">Saving a campaign does not send messages.</small>
                </form>
              </section>
              <section className="growth-panel">
                <h3>Campaign library ({campaigns.length})</h3>
                {campaigns.length ? campaigns.map(c => (
                  <div className="growth-rule" key={c.id}>
                    <div>
                      <strong>{c.name}</strong>
                      <small>{c.channel} · {c.status}</small>
                      <p>{c.message}</p>
                      {c.scheduled_at && <small>Scheduled: {dateLabel(c.scheduled_at)}</small>}
                    </div>
                  </div>
                )) : <p className="growth-muted">No campaigns created yet.</p>}
              </section>
            </div>
          )}

          {tab === 'activity' && (
            <section className="growth-panel">
              <h3>Automation run history</h3>
              <div className="growth-table-wrap">
                <table className="growth-table">
                  <thead><tr>
                    <th>Status</th><th>Recipients</th><th>Success</th><th>Failed</th><th>Executed</th>
                  </tr></thead>
                  <tbody>
                    {runs.map(run => (
                      <tr key={run.id}>
                        <td>{run.status || '—'}</td>
                        <td>{run.recipient_count ?? 0}</td>
                        <td>{run.success_count ?? 0}</td>
                        <td>{run.failure_count ?? 0}</td>
                        <td>{dateLabel(run.executed_at || run.created_at)}</td>
                      </tr>
                    ))}
                    {!runs.length && <tr><td colSpan="5">No automation runs recorded yet.</td></tr>}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}

      <div className="growth-footnote">
        Automation configuration is available now. Actual message delivery requires a connected provider,
        customer consent checks and a background scheduler.
      </div>
    </div>
  );
}

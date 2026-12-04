import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest as request } from '@/config/api';
import { money as formatMoney } from '@/utils/format';

const money = value => formatMoney(value, { maximumFractionDigits: 0 });

const panel = {
  background: 'var(--saas-surface, #fff)', border: '1px solid var(--saas-border, #e2e8f0)',
  borderRadius: 12, padding: 'clamp(14px, 2.2vw, 20px)', marginBottom: 18, boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
  minWidth: 0, maxWidth: '100%'
};

const input = {
  padding: '9px 12px', border: '1px solid var(--saas-border, #e2e8f0)',
  borderRadius: 8, minWidth: 0, color: 'var(--saas-ink, #0f172a)', fontSize: 13
};

const button = {
  padding: '8px 14px', border: 0, borderRadius: 8,
  background: 'var(--saas-primary, #4f46e5)', color: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 600
};

function csvCell(value) {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}
function parseCustomerCSV(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted && ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
    else if (ch === '"') quoted = !quoted;
    else if (ch === ',' && !quoted) { row.push(cell); cell = ''; }
    else if ((ch === '\n' || ch === '\r') && !quoted) {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); if (row.some(v => v.trim())) rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  row.push(cell); if (row.some(v => v.trim())) rows.push(row);
  if (rows.length < 2) return [];
  const headers = rows.shift().map(v => v.trim().toLowerCase());
  const pi = headers.findIndex(v => ['phone','mobile','mobile_number'].includes(v));
  const ni = headers.findIndex(v => ['name','customer_name','customer'].includes(v));
  const ei = headers.indexOf('email');
  if (pi < 0) throw new Error('CSV must contain a phone or mobile column.');
  return rows.slice(0, 500).map(v => ({ phone: v[pi] || '', name: ni >= 0 ? v[ni] || '' : '', email: ei >= 0 ? v[ei] || '' : '' }));
}

export default function CustomerIntelligence({ token }) {
  const [overview, setOverview] = useState({});
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [segment, setSegment] = useState('');
  const [selected, setSelected] = useState(null);
  const [points, setPoints] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [history, setHistory] = useState([]);
  const [rewards, setRewards] = useState([]);
  const [redemptions, setRedemptions] = useState([]);
  const [rewardName, setRewardName] = useState('');
  const [rewardDescription, setRewardDescription] = useState('');
  const [rewardPoints, setRewardPoints] = useState('250');
  const [rewardType, setRewardType] = useState('discount');
  const [rewardValue, setRewardValue] = useState('');
  const [editingReward, setEditingReward] = useState(null);
  const [redemptionPhone, setRedemptionPhone] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [stats, list] = await Promise.all([
        request('/customer-intelligence/overview', token),
        request(`/customer-intelligence/customers?q=${encodeURIComponent(search)}&segment=${encodeURIComponent(segment)}`, token)
      ]);
      setOverview(stats.overview || {});
      setCustomers(list.customers || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [token, search, segment]);

  useEffect(() => { load(); }, [load]);

  async function loadRewards() {
    try {
      const [rewardData, redemptionData] = await Promise.all([
        request('/loyalty-rewards', token),
        request('/loyalty-rewards/redemptions', token)
      ]);
      setRewards(rewardData.rewards || []);
      setRedemptions(redemptionData.redemptions || []);
    } catch (e) {
      setError(e.message);
    }
  }

  useEffect(() => {
    loadRewards();
  }, [token]);

  async function saveReward() {
    const cost = Number(rewardPoints);
    if (!rewardName.trim() || !Number.isSafeInteger(cost) || cost < 1) {
      setError('Enter a reward name and valid points cost.');
      return;
    }

    setLoading(true);
    setError('');
    setNotice('');

    try {
      const payload = {
        name: rewardName.trim(),
        description: rewardDescription.trim(),
        points_cost: cost,
        reward_type: rewardType,
        reward_value: rewardValue === '' ? null : Number(rewardValue)
      };

      await request(
        editingReward
          ? `/loyalty-rewards/${encodeURIComponent(editingReward.id)}`
          : '/loyalty-rewards',
        token,
        {
          method: editingReward ? 'PATCH' : 'POST',
          body: JSON.stringify(payload)
        }
      );

      setNotice(editingReward ? 'Reward updated.' : 'Reward created.');
      setRewardName('');
      setRewardDescription('');
      setRewardPoints('250');
      setRewardType('discount');
      setRewardValue('');
      setEditingReward(null);
      await loadRewards();
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  function editReward(reward) {
    setEditingReward(reward);
    setRewardName(reward.name);
    setRewardDescription(reward.description || '');
    setRewardPoints(String(reward.points_cost));
    setRewardType(reward.reward_type);
    setRewardValue(reward.reward_value == null ? '' : String(reward.reward_value));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function toggleReward(reward) {
    setLoading(true);
    setError('');
    try {
      await request(`/loyalty-rewards/${encodeURIComponent(reward.id)}`, token, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !reward.is_active })
      });
      setNotice(reward.is_active ? 'Reward disabled.' : 'Reward activated.');
      await loadRewards();
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function redeemReward(reward) {
    const phone = String(redemptionPhone || selected?.phone || '').trim();
    if (!phone) {
      setError('Enter the customer phone number before redemption.');
      return;
    }

    setLoading(true);
    setError('');
    setNotice('');

    try {
      const result = await request(
        `/loyalty-rewards/${encodeURIComponent(reward.id)}/redeem`,
        token,
        {
          method: 'POST',
          body: JSON.stringify({ phone })
        }
      );

      setNotice(
        `${result.reward_name} redeemed successfully. Remaining points: ${result.balance}`
      );
      setRedemptionPhone('');
      await Promise.all([loadRewards(), load()]);
      if (selected?.phone === phone) await openLoyalty(selected);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }
  async function openLoyalty(customer) {
    setSelected(customer);
    setHistory([]);
    setError('');

    try {
      const result = await request(
        `/customer-intelligence/${encodeURIComponent(customer.phone)}/points`,
        token
      );

      setHistory(result.transactions || []);
      setSelected({
        ...customer,
        loyalty_points: result.balance ?? 0
      });
    } catch (e) {
      setError(e.message);
    }
  }
  async function adjustPoints(direction) {
    const amount = Number(points);
    if (!selected || !Number.isInteger(amount) || amount <= 0 || !description.trim()) {
      setError('Enter valid points and a transaction description.');
      return;
    }
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const result = await request(
        `/customer-intelligence/${encodeURIComponent(selected.phone)}/points`,
        token,
        {
          method: 'POST',
          body: JSON.stringify({
            points: direction * amount,
            description: description.trim()
          })
        }
      );
      setNotice(`Points updated. New balance: ${result.balance}`);
      setPoints('');
      setDescription('');
      await load();
      await openLoyalty(selected);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  function exportCustomersCSV() {
    const headers = ['name','phone','email','segment','total_visits','lifetime_value','last_visit','loyalty_points'];
    const lines = [headers.join(','), ...customers.map(c => [c.customer_name,c.phone,c.email,c.segment,c.total_visits,c.lifetime_value,c.last_visit,c.loyalty_points].map(csvCell).join(','))];
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob); const link = document.createElement('a');
    link.href = url; link.download = 'bookier-customers.csv'; link.click(); URL.revokeObjectURL(url);
  }
  async function importCustomerFile(event) {
    const file = event.target.files?.[0]; event.target.value = ''; if (!file) return;
    setLoading(true); setError(''); setNotice('');
    try {
      const parsed = parseCustomerCSV(await file.text());
      if (!parsed.length) throw new Error('No customer rows found in CSV.');
      const result = await request('/customer-intelligence/import', token, { method: 'POST', body: JSON.stringify({ customers: parsed }) });
      setNotice('Imported ' + result.imported + ' customers. Skipped ' + result.skipped + ' invalid/duplicate rows.');
      await load();
    } catch (e) { setError(e.message); } finally { setLoading(false); }
  }

  const metrics = [
    ['Total Customers', overview.total_customers],
    ['VIP Customers', overview.vip_customers],
    ['Repeat Customers', overview.repeat_customers],
    ['At Risk', overview.at_risk_customers],
    ['Verified Booking Fees', money(overview.total_revenue)],
    ['Average Booking Fees', money(overview.average_clv)],
    ['New Customers', overview.new_customers],
    ['Outstanding Points', overview.outstanding_points]
  ];

  return (
    <div style={{ padding: 'clamp(4px, 1vw, 10px) 0', maxWidth: 1400, margin: '0 auto', color: '#172033', minWidth: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 'clamp(20px, 2.5vw, 24px)' }}>Customer Intelligence</h1>
          <p style={{ color: '#64748b' }}>Customer value, retention, segmentation and loyalty management</p>
        </div>
        <button style={button} onClick={load} disabled={loading}>Refresh</button>
      </div>

      {error && <p role="alert" style={{ color: '#b42318' }}>{error}</p>}
      {notice && <p style={{ color: '#087443' }}>{notice}</p>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(180px,100%),1fr))', gap: 12, margin: '20px 0' }}>
        {metrics.map(([label, value]) => (
          <div key={label} style={panel}>
            <div style={{ color: '#64748b', fontSize: 13 }}>{label}</div>
            <strong style={{ display: 'block', fontSize: 'clamp(19px, 2.4vw, 24px)', marginTop: 9 }}>{value ?? 0}</strong>
          </div>
        ))}
      </div>

      <div style={panel}>
        <h3 style={{ marginTop: 0 }}>Customer Segments</h3>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {['VIP', 'Regular', 'New', 'At Risk', 'Inactive'].map(item => (
            <button key={item} onClick={() => setSegment(segment === item ? '' : item)}
              style={{ ...button, background: segment === item ? '#2563eb' : '#eaf0f7', color: segment === item ? '#fff' : '#172033' }}>
              {item}
            </button>
          ))}
          <button style={{ ...button, background: '#64748b' }} onClick={() => setSegment('')}>All</button>
        </div>
      </div>

      <div style={panel}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <h3 style={{ marginTop: 0, marginBottom: 0 }}>Customer Directory</h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" style={button} onClick={exportCustomersCSV} disabled={!customers.length}>Export CSV</button>
            <label style={{ ...button, display: 'inline-flex', alignItems: 'center', background: '#2563eb' }}>Import CSV
              <input type="file" accept=".csv,text/csv" onChange={importCustomerFile} disabled={loading} style={{ display: 'none' }} />
            </label>
          </div>
        </div>
        <p style={{ color: '#64748b', fontSize: 13 }}>CSV columns: name, phone, email. Maximum 500 rows per import.</p>
        <input style={{ ...input, width: '100%', boxSizing: 'border-box', marginBottom: 14 }}
          placeholder="Search name, phone or email..." value={search}
          onChange={e => setSearch(e.target.value)} />

        <div style={{ overflowX: 'auto', maxWidth: '100%', WebkitOverflowScrolling: 'touch' }}>
          <table style={{ width: '100%', minWidth: 780, borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead><tr>
              {['Customer', 'Phone', 'Segment', 'Visits', 'Lifetime Value', 'Last Visit', 'Points', 'Action'].map(x =>
                <th key={x} style={{ padding: 11, borderBottom: '1px solid #e8ebf0' }}>{x}</th>
              )}
            </tr></thead>
            <tbody>
              {customers.map(c => (
                <tr key={c.phone}>
                  <td style={{ padding: 11, borderBottom: '1px solid #edf0f4' }}>{c.customer_name || 'Customer'}</td>
                  <td style={{ padding: 11, borderBottom: '1px solid #edf0f4' }}>{c.phone}</td>
                  <td style={{ padding: 11, borderBottom: '1px solid #edf0f4' }}>{c.segment}</td>
                  <td style={{ padding: 11, borderBottom: '1px solid #edf0f4' }}>{c.total_visits}</td>
                  <td style={{ padding: 11, borderBottom: '1px solid #edf0f4' }}>{money(c.lifetime_value)}</td>
                  <td style={{ padding: 11, borderBottom: '1px solid #edf0f4' }}>{c.last_visit ? String(c.last_visit).slice(0, 10) : '-'}</td>
                  <td style={{ padding: 11, borderBottom: '1px solid #edf0f4' }}>{c.loyalty_points}</td>
                  <td style={{ padding: 11, borderBottom: '1px solid #edf0f4' }}>
                    <button style={button} onClick={() => openLoyalty(c)}>Manage points</button>
                  </td>
                </tr>
              ))}
              {!customers.length && <tr><td colSpan="8" style={{ padding: 18, color: '#64748b' }}>{loading ? 'Loading customers...' : 'No customers found.'}</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div style={panel}>
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h2 style={{ margin: 0 }}>Loyalty Rewards Catalog</h2>
            <p style={{ color: '#64748b' }}>Create rewards and redeem customer loyalty points.</p>
          </div>
          <button style={button} onClick={loadRewards} disabled={loading}>Refresh rewards</button>
        </div>

        <div style={{ background: '#f8fafc', border: '1px solid #e8ebf0', borderRadius: 10, padding: 14, margin: '14px 0' }}>
          <h3 style={{ marginTop: 0 }}>{editingReward ? 'Edit Reward' : 'Create New Reward'}</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(180px,100%),1fr))', gap: 10 }}>
            <input style={input} placeholder="Reward name" value={rewardName} onChange={e => setRewardName(e.target.value)} />
            <input style={input} placeholder="Description" value={rewardDescription} onChange={e => setRewardDescription(e.target.value)} />
            <input style={input} type="number" min="1" placeholder="Points required" value={rewardPoints} onChange={e => setRewardPoints(e.target.value)} />
            <select style={input} value={rewardType} onChange={e => setRewardType(e.target.value)}>
              <option value="discount">Discount</option>
              <option value="service">Service</option>
              <option value="product">Product</option>
              <option value="custom">Custom</option>
            </select>
            <input style={input} type="number" min="0" placeholder="Reward value (₹, optional)" value={rewardValue} onChange={e => setRewardValue(e.target.value)} />
            <button style={button} onClick={saveReward} disabled={loading}>
              {editingReward ? 'Save Changes' : 'Create Reward'}
            </button>
            {editingReward && (
              <button style={{ ...button, background: '#64748b' }} onClick={() => {
                setEditingReward(null);
                setRewardName('');
                setRewardDescription('');
                setRewardPoints('250');
                setRewardType('discount');
                setRewardValue('');
              }}>Cancel Edit</button>
            )}
          </div>
        </div>

        <h3>Available Rewards</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(220px,100%),1fr))', gap: 12 }}>
          {rewards.map(reward => (
            <div key={reward.id} style={{
              border: '1px solid #e8ebf0',
              borderRadius: 10,
              padding: 15,
              background: reward.is_active ? '#fff' : '#f8fafc',
              opacity: reward.is_active ? 1 : 0.7
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <strong>{reward.name}</strong>
                <span style={{ fontSize: 12, color: reward.is_active ? '#087443' : '#b42318' }}>
                  {reward.is_active ? 'Active' : 'Inactive'}
                </span>
              </div>
              <div style={{ fontSize: 23, fontWeight: 700, margin: '12px 0' }}>
                {reward.points_cost} points
              </div>
              <div style={{ color: '#64748b', fontSize: 13, minHeight: 35 }}>
                {reward.description || reward.reward_type}
                {reward.reward_value != null ? ` · ₹${reward.reward_value}` : ''}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginTop: 12 }}>
                <button style={{ ...button, padding: '8px 10px' }} onClick={() => editReward(reward)}>Edit</button>
                <button
                  style={{ ...button, padding: '8px 10px', background: reward.is_active ? '#b42318' : '#087443' }}
                  disabled={loading}
                  onClick={() => toggleReward(reward)}
                >{reward.is_active ? 'Disable' : 'Activate'}</button>
                <button
                  style={{ ...button, padding: '8px 10px', background: '#2563eb' }}
                  disabled={loading || !reward.is_active}
                  onClick={() => redeemReward(reward)}
                >Redeem</button>
              </div>
            </div>
          ))}
          {!rewards.length && <p style={{ color: '#64748b' }}>No rewards created yet. Create your first reward above.</p>}
        </div>

        <div style={{ marginTop: 22 }}>
          <h3>Customer Redemption</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <input
              style={{ ...input, flex: '1 1 220px' }}
              placeholder="Customer phone number"
              value={redemptionPhone}
              onChange={e => setRedemptionPhone(e.target.value)}
            />
            <span style={{ alignSelf: 'center', color: '#64748b', fontSize: 13 }}>
              Select Redeem on an active reward. Balance is verified before points are deducted.
            </span>
          </div>
        </div>

        <div style={{ marginTop: 22, overflowX: 'auto', maxWidth: '100%', WebkitOverflowScrolling: 'touch' }}>
          <h3>Redemption History</h3>
          <table style={{ width: '100%', minWidth: 580, borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr>
                {['Date', 'Customer Phone', 'Reward', 'Points', 'Status'].map(x => (
                  <th key={x} style={{ padding: 10, borderBottom: '1px solid #e8ebf0' }}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {redemptions.map(item => (
                <tr key={item.id}>
                  <td style={{ padding: 10, borderBottom: '1px solid #edf0f4' }}>{new Date(item.created_at).toLocaleString('en-IN')}</td>
                  <td style={{ padding: 10, borderBottom: '1px solid #edf0f4' }}>{item.customer_phone}</td>
                  <td style={{ padding: 10, borderBottom: '1px solid #edf0f4' }}>{item.reward_name}</td>
                  <td style={{ padding: 10, borderBottom: '1px solid #edf0f4' }}>{item.points_spent}</td>
                  <td style={{ padding: 10, borderBottom: '1px solid #edf0f4' }}>{item.status}</td>
                </tr>
              ))}
              {!redemptions.length && (
                <tr><td colSpan="5" style={{ padding: 14, color: '#64748b' }}>No redemptions yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      {selected && (
        <div style={panel}>
          <h3 style={{ marginTop: 0 }}>Loyalty: {selected.customer_name || selected.phone}</h3>
          <p>Current balance: <strong>{selected.loyalty_points} points</strong></p>

          <div style={{ margin: '16px 0', overflowX: 'auto', maxWidth: '100%', WebkitOverflowScrolling: 'touch' }}>
            <h4>Loyalty Transaction History</h4>
            <table style={{ width: '100%', minWidth: 520, borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr>
                  {['Date', 'Description', 'Points', 'Type'].map(x => (
                    <th key={x} style={{ padding: 10, borderBottom: '1px solid #e8ebf0' }}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {history.map(item => (
                  <tr key={item.id}>
                    <td style={{ padding: 10, borderBottom: '1px solid #edf0f4' }}>
                      {new Date(item.created_at).toLocaleString('en-IN')}
                    </td>
                    <td style={{ padding: 10, borderBottom: '1px solid #edf0f4' }}>
                      {item.description || '-'}
                    </td>
                    <td style={{
                      padding: 10,
                      borderBottom: '1px solid #edf0f4',
                      color: Number(item.points) >= 0 ? '#087443' : '#b42318',
                      fontWeight: 700
                    }}>
                      {Number(item.points) > 0 ? '+' : ''}{item.points}
                    </td>
                    <td style={{ padding: 10, borderBottom: '1px solid #edf0f4' }}>
                      {item.booking_id ? 'Booking reward' :
                        Number(item.points) < 0 ? 'Redeemed / Deducted' : 'Manual credit'}
                    </td>
                  </tr>
                ))}
                {!history.length && (
                  <tr>
                    <td colSpan="4" style={{ padding: 14, color: '#64748b' }}>
                      No loyalty transactions found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(180px,100%),1fr))', gap: 10 }}>
            <input style={input} type="number" min="1" max="100000" placeholder="Points" value={points} onChange={e => setPoints(e.target.value)} />
            <input style={input} placeholder="Reason / description" value={description} onChange={e => setDescription(e.target.value)} />
            <button style={button} disabled={loading} onClick={() => adjustPoints(1)}>Add points</button>
            <button style={{ ...button, background: '#b42318' }} disabled={loading} onClick={() => adjustPoints(-1)}>Redeem points</button>
            <button style={{ ...button, background: '#64748b' }} onClick={() => setSelected(null)}>Cancel</button>
          </div>
          <small style={{ display: 'block', color: '#64748b', marginTop: 10 }}>Every adjustment is stored in the loyalty transaction ledger. Redemption cannot exceed the available balance.</small>
        </div>
      )}
    </div>
  );
}
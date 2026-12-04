import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest as request } from '@/config/api';
import { money } from '@/utils/format';

const panel = {
  background: 'var(--saas-surface, #fff)', border: '1px solid var(--saas-border, #e2e8f0)',
  borderRadius: 12, padding: 'clamp(14px, 2.2vw, 20px)', marginBottom: 18, boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
  minWidth: 0, maxWidth: '100%'
};

const input = {
  width: '100%', boxSizing: 'border-box', padding: '9px 12px',
  border: '1px solid var(--saas-border, #e2e8f0)', borderRadius: 8,
  color: 'var(--saas-ink, #0f172a)', background: '#fff', fontSize: 13
};

const primary = {
  padding: '8px 14px', border: 0, borderRadius: 8,
  background: 'var(--saas-primary, #4f46e5)', color: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 600
};

const secondary = {
  ...primary, background: 'var(--saas-bg-subtle, #f1f5f9)', color: 'var(--saas-ink, #0f172a)'
};

export default function LoyaltyRewards({ token }) {
  const [rewards, setRewards] = useState([]);
  const [redemptions, setRedemptions] = useState([]);
  const [form, setForm] = useState({
    name: '', description: '', points_cost: '250',
    reward_type: 'discount', reward_value: ''
  });
  const [editingId, setEditingId] = useState(null);
  const [phone, setPhone] = useState('');
  const [rewardId, setRewardId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [rewardData, redemptionData] = await Promise.all([
        request('/loyalty-rewards', token),
        request('/loyalty-rewards/redemptions', token)
      ]);
      setRewards(rewardData.rewards || []);
      setRedemptions(redemptionData.redemptions || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  function updateForm(key, value) {
    setForm(current => ({ ...current, [key]: value }));
  }

  function resetForm() {
    setEditingId(null);
    setForm({
      name: '', description: '', points_cost: '250',
      reward_type: 'discount', reward_value: ''
    });
  }

  async function saveReward(e) {
    e.preventDefault();
    setError('');
    setNotice('');

    const pointsCost = Number(form.points_cost);
    const rewardValue = form.reward_value === '' ? null : Number(form.reward_value);

    if (!form.name.trim() || !Number.isSafeInteger(pointsCost) || pointsCost < 1) {
      setError('Enter a reward name and a valid positive points cost.');
      return;
    }
    if (rewardValue !== null && (!Number.isFinite(rewardValue) || rewardValue < 0)) {
      setError('Enter a valid reward value.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        points_cost: pointsCost,
        reward_type: form.reward_type,
        reward_value: rewardValue
      };

      await request(
        editingId ? `/loyalty-rewards/${editingId}` : '/loyalty-rewards',
        token,
        {
          method: editingId ? 'PATCH' : 'POST',
          body: JSON.stringify(payload)
        }
      );

      setNotice(editingId ? 'Reward updated successfully.' : 'Reward created successfully.');
      resetForm();
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  function startEdit(reward) {
    setEditingId(reward.id);
    setForm({
      name: reward.name || '',
      description: reward.description || '',
      points_cost: String(reward.points_cost),
      reward_type: reward.reward_type || 'custom',
      reward_value: reward.reward_value == null ? '' : String(reward.reward_value)
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function toggleReward(reward) {
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await request(`/loyalty-rewards/${reward.id}`, token, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !reward.is_active })
      });
      setNotice(reward.is_active ? 'Reward deactivated.' : 'Reward activated.');
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function redeemReward(e) {
    e.preventDefault();
    setError('');
    setNotice('');

    if (!phone.trim() || !rewardId) {
      setError('Enter customer phone and select a reward.');
      return;
    }

    if (!window.confirm(`Redeem selected reward for customer ${phone.trim()}? Points will be deducted immediately.`)) {
      return;
    }

    setLoading(true);
    try {
      const result = await request(`/loyalty-rewards/${rewardId}/redeem`, token, {
        method: 'POST',
        body: JSON.stringify({ phone: phone.trim() })
      });
      setNotice(
        `${result.reward_name} redeemed successfully. Remaining points: ${result.balance}`
      );
      setPhone('');
      setRewardId('');
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  const activeCount = rewards.filter(r => r.is_active).length;
  const totalRedemptions = redemptions.length;
  const pointsIssued = rewards.reduce((sum, r) => sum + Number(r.points_cost || 0), 0);

  return (
    <div style={{ padding: 'clamp(4px, 1vw, 10px) 0', maxWidth: 1400, margin: '0 auto', color: '#172033', minWidth: 0 }}>
      <div style={{
        display: 'flex', justifyContent: 'space-between',
        alignItems: 'center', flexWrap: 'wrap', gap: 12
      }}>
        <div>
          <h1 style={{ margin: 0 }}>Loyalty Rewards</h1>
          <p style={{ color: '#64748b' }}>
            Create rewards, manage points and track customer redemptions
          </p>
        </div>
        <button style={primary} onClick={load} disabled={loading}>Refresh</button>
      </div>

      {error && <p role="alert" style={{ color: '#b42318' }}>{error}</p>}
      {notice && <p role="status" style={{ color: '#087443' }}>{notice}</p>}

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit,minmax(min(180px,100%),1fr))',
        gap: 12, margin: '20px 0'
      }}>
        {[
          ['Total Rewards', rewards.length],
          ['Active Rewards', activeCount],
          ['Redemptions', totalRedemptions],
          ['Points per Reward Total', pointsIssued.toLocaleString('en-IN')]
        ].map(([label, value]) => (
          <div key={label} style={panel}>
            <div style={{ color: '#64748b', fontSize: 13 }}>{label}</div>
            <strong style={{ display: 'block', fontSize: 'clamp(19px, 2.5vw, 25px)', marginTop: 9 }}>{value}</strong>
          </div>
        ))}
      </div>

      <div style={panel}>
        <h3 style={{ marginTop: 0 }}>{editingId ? 'Edit Reward' : 'Create New Reward'}</h3>
        <form onSubmit={saveReward}>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit,minmax(min(190px,100%),1fr))',
            gap: 12
          }}>
            <label>
              <span>Reward Name *</span>
              <input style={input} value={form.name}
                onChange={e => updateForm('name', e.target.value)}
                maxLength={120} placeholder="e.g. Free Haircut" required />
            </label>

            <label>
              <span>Points Required *</span>
              <input style={input} type="number" min="1" max="1000000"
                value={form.points_cost}
                onChange={e => updateForm('points_cost', e.target.value)} required />
            </label>

            <label>
              <span>Reward Type</span>
              <select style={input} value={form.reward_type}
                onChange={e => updateForm('reward_type', e.target.value)}>
                <option value="discount">Discount</option>
                <option value="service">Service</option>
                <option value="product">Product</option>
                <option value="custom">Custom</option>
              </select>
            </label>

            <label>
              <span>Value (₹, optional)</span>
              <input style={input} type="number" min="0" step="0.01"
                value={form.reward_value}
                onChange={e => updateForm('reward_value', e.target.value)}
                placeholder="e.g. 50" />
            </label>
          </div>

          <label style={{ display: 'block', marginTop: 12 }}>
            <span>Description</span>
            <textarea style={{ ...input, minHeight: 75, marginTop: 5 }}
              value={form.description}
              onChange={e => updateForm('description', e.target.value)}
              placeholder="Describe the reward and its conditions..." />
          </label>

          <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
            <button style={primary} disabled={loading} type="submit">
              {loading ? 'Please wait...' : editingId ? 'Save Changes' : 'Create Reward'}
            </button>
            {editingId && (
              <button style={secondary} type="button" onClick={resetForm}>Cancel Edit</button>
            )}
          </div>
        </form>
      </div>

      <div style={panel}>
        <h3 style={{ marginTop: 0 }}>Rewards Catalog</h3>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit,minmax(min(230px,100%),1fr))',
          gap: 12
        }}>
          {rewards.map(reward => (
            <div key={reward.id} style={{
              border: '1px solid #e8ebf0', borderRadius: 12,
              padding: 15, opacity: reward.is_active ? 1 : 0.65
            }}>
              <div style={{
                display: 'flex', justifyContent: 'space-between',
                alignItems: 'center', gap: 8
              }}>
                <strong>{reward.name}</strong>
                <span style={{
                  fontSize: 11, padding: '4px 8px', borderRadius: 20,
                  background: reward.is_active ? '#dcfce7' : '#eef0f3',
                  color: reward.is_active ? '#166534' : '#475569'
                }}>
                  {reward.is_active ? 'Active' : 'Inactive'}
                </span>
              </div>
              <div style={{ fontSize: 25, fontWeight: 800, margin: '12px 0' }}>
                {Number(reward.points_cost).toLocaleString('en-IN')} pts
              </div>
              <div style={{ color: '#64748b', fontSize: 13 }}>
                {reward.reward_type} {reward.reward_value != null ? `• ${money(reward.reward_value)}` : ''}
              </div>
              <p style={{ color: '#64748b', minHeight: 36, fontSize: 13 }}>
                {reward.description || 'No description provided.'}
              </p>
              <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
                <button style={secondary} disabled={loading}
                  onClick={() => startEdit(reward)}>Edit</button>
                <button style={primary} disabled={loading}
                  onClick={() => toggleReward(reward)}>
                  {reward.is_active ? 'Disable' : 'Activate'}
                </button>
              </div>
            </div>
          ))}
          {!rewards.length && (
            <p style={{ color: '#64748b' }}>
              {loading ? 'Loading rewards...' : 'No rewards created yet. Create your first reward above.'}
            </p>
          )}
        </div>
      </div>

      <div style={panel}>
        <h3 style={{ marginTop: 0 }}>Redeem Customer Reward</h3>
        <form onSubmit={redeemReward}>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit,minmax(min(200px,100%),1fr))',
            gap: 12
          }}>
            <label>
              <span>Customer Phone</span>
              <input style={input} value={phone}
                onChange={e => setPhone(e.target.value)}
                placeholder="Enter registered customer phone" required />
            </label>
            <label>
              <span>Select Active Reward</span>
              <select style={input} value={rewardId}
                onChange={e => setRewardId(e.target.value)} required>
                <option value="">Choose reward</option>
                {rewards.filter(r => r.is_active).map(r => (
                  <option key={r.id} value={r.id}>
                    {r.name} — {r.points_cost} points
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button style={{ ...primary, marginTop: 14 }}
            disabled={loading || !rewards.some(r => r.is_active)}>
            Redeem Reward
          </button>
        </form>
        <p style={{ color: '#64748b', fontSize: 12 }}>
          Redemption deducts points immediately and records the transaction.
          The server checks the current balance before completing redemption.
        </p>
      </div>

      <div style={panel}>
        <h3 style={{ marginTop: 0 }}>Redemption History</h3>
        <div style={{ overflowX: 'auto', maxWidth: '100%', WebkitOverflowScrolling: 'touch' }}>
          <table style={{ width: '100%', minWidth: 650, borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr>
                {['Date', 'Customer Phone', 'Reward', 'Points Used', 'Status'].map(x => (
                  <th key={x} style={{ padding: 11, borderBottom: '1px solid #e8ebf0' }}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {redemptions.map(item => (
                <tr key={item.id}>
                  <td style={{ padding: 11, borderBottom: '1px solid #edf0f4' }}>
                    {new Date(item.created_at).toLocaleString('en-IN')}
                  </td>
                  <td style={{ padding: 11, borderBottom: '1px solid #edf0f4' }}>{item.customer_phone}</td>
                  <td style={{ padding: 11, borderBottom: '1px solid #edf0f4' }}>{item.reward_name}</td>
                  <td style={{ padding: 11, borderBottom: '1px solid #edf0f4' }}>{item.points_spent}</td>
                  <td style={{ padding: 11, borderBottom: '1px solid #edf0f4' }}>{item.status}</td>
                </tr>
              ))}
              {!redemptions.length && (
                <tr>
                  <td colSpan="5" style={{ padding: 16, color: '#64748b' }}>
                    No redemptions yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
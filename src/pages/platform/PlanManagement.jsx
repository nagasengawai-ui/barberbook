import React, { useEffect, useState } from 'react';
import { apiRequest as call } from '@/config/api';

const emptyPlan = {
  name: '',
  description: '',
  pricePaise: 29900,
  durationDays: 30,
  trialDays: 0,
  sortOrder: 0,
  billingInterval: 'monthly',
  isPublic: true,
  active: true,
  featuresText: '{}',
  limitsText: '{"branches":1,"staff":3,"monthly_bookings":300}'
};

function PlanManagement({ token, loading, setLoading, setError, setNotice }) {
  const [plans, setPlans] = useState([]);
  const [form, setForm] = useState(emptyPlan);
  const [editingId, setEditingId] = useState('');

  const load = async () => {
    const data = await call('/platform/plans', token);
    setPlans(data.plans || []);
  };

  useEffect(() => {
    load().catch((error) => setError(error.message));
  }, [token]);

  const update = (key, value) => setForm((old) => ({ ...old, [key]: value }));

  const edit = (plan) => {
    setEditingId(plan.id);
    setForm({
      name: plan.name || '',
      description: plan.description || '',
      pricePaise: plan.price_paise,
      durationDays: plan.duration_days,
      trialDays: plan.trial_days || 0,
      sortOrder: plan.sort_order || 0,
      billingInterval: plan.billing_interval || 'monthly',
      isPublic: plan.is_public,
      active: plan.active,
      featuresText: JSON.stringify(plan.features || {}, null, 2),
      limitsText: JSON.stringify(plan.limits || {}, null, 2)
    });
  };

  const reset = () => {
    setEditingId('');
    setForm(emptyPlan);
  };

  const save = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    setNotice('');

    try {
      const payload = {
        name: form.name,
        description: form.description,
        pricePaise: Number(form.pricePaise),
        durationDays: Number(form.durationDays),
        trialDays: Number(form.trialDays),
        sortOrder: Number(form.sortOrder),
        billingInterval: form.billingInterval,
        isPublic: form.isPublic,
        active: form.active,
        features: JSON.parse(form.featuresText),
        limits: JSON.parse(form.limitsText)
      };

      if (editingId) {
        await call(`/platform/plans/${editingId}`, token, {
          method: 'PATCH',
          body: JSON.stringify(payload)
        });
        setNotice('Plan updated successfully.');
      } else {
        await call('/platform/plans', token, {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        setNotice('Plan created successfully.');
      }

      reset();
      await load();
    } catch (error) {
      setError(error.message);
    } finally {
      setLoading(false);
    }
  };

  const toggle = async (plan) => {
    setLoading(true);
    setError('');
    try {
      await call(`/platform/plans/${plan.id}`, token, {
        method: 'PATCH',
        body: JSON.stringify({ active: !plan.active })
      });
      await load();
      setNotice(`Plan ${plan.active ? 'deactivated' : 'activated'}.`);
    } catch (error) {
      setError(error.message);
    } finally {
      setLoading(false);
    }
  };

  const rupees = (paise) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2
    }).format(Number(paise || 0) / 100);

  return (
    <>
      <section className="pa-panel">
        <div className="pa-panel-heading">
          <div>
            <h2>{editingId ? 'Edit Subscription Plan' : 'Create Subscription Plan'}</h2>
            <p>Configure pricing, features, usage limits and availability.</p>
          </div>
        </div>

        <form onSubmit={save} className="pa-plan-form">
          <label>Plan name</label>
          <input required value={form.name} onChange={(e) => update('name', e.target.value)} />

          <label>Description</label>
          <textarea value={form.description} onChange={(e) => update('description', e.target.value)} />

          <div className="pa-plan-grid">
            <div>
              <label>Price (paise)</label>
              <input type="number" min="0" required value={form.pricePaise}
                onChange={(e) => update('pricePaise', e.target.value)} />
            </div>
            <div>
              <label>Duration (days)</label>
              <input type="number" min="1" max="3660" required value={form.durationDays}
                onChange={(e) => update('durationDays', e.target.value)} />
            </div>
            <div>
              <label>Trial days</label>
              <input type="number" min="0" max="365" value={form.trialDays}
                onChange={(e) => update('trialDays', e.target.value)} />
            </div>
            <div>
              <label>Display order</label>
              <input type="number" min="0" value={form.sortOrder}
                onChange={(e) => update('sortOrder', e.target.value)} />
            </div>
          </div>

          <label>Billing interval</label>
          <select value={form.billingInterval}
            onChange={(e) => update('billingInterval', e.target.value)}>
            <option value="monthly">Monthly</option>
            <option value="yearly">Yearly</option>
            <option value="one_time">One time</option>
            <option value="custom">Custom</option>
          </select>

          <label>Features JSON</label>
          <textarea rows="5" value={form.featuresText}
            onChange={(e) => update('featuresText', e.target.value)} />

          <label>Usage limits JSON</label>
          <textarea rows="5" value={form.limitsText}
            onChange={(e) => update('limitsText', e.target.value)} />

          <label>
            <input type="checkbox" checked={form.isPublic}
              onChange={(e) => update('isPublic', e.target.checked)} />
            Show on owner subscription page
          </label>
          <label>
            <input type="checkbox" checked={form.active}
              onChange={(e) => update('active', e.target.checked)} />
            Plan active
          </label>

          <button className="pa-primary-btn" disabled={loading}>
            {loading ? 'Saving...' : editingId ? 'Update Plan' : 'Create Plan'}
          </button>
          {editingId && (
            <button type="button" className="pa-refresh-btn" onClick={reset}>
              Cancel edit
            </button>
          )}
        </form>
      </section>

      <section className="pa-panel">
        <div className="pa-panel-heading">
          <div><h2>Available Plans</h2><p>{plans.length} configured plans</p></div>
        </div>
        <div className="pa-table-wrap">
          <table>
            <thead>
              <tr><th>Plan</th><th>Price</th><th>Duration</th><th>Trial</th><th>Visibility</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {plans.map((plan) => (
                <tr key={plan.id}>
                  <td><strong>{plan.name}</strong><small className="pa-cell-sub">{plan.description}</small></td>
                  <td>{rupees(plan.price_paise)}</td>
                  <td>{plan.duration_days} days</td>
                  <td>{plan.trial_days || 0} days</td>
                  <td>{plan.is_public ? 'Public' : 'Hidden'}</td>
                  <td>{plan.active ? 'Active' : 'Inactive'}</td>
                  <td>
                    <button className="pa-action-btn" onClick={() => edit(plan)}>Edit</button>
                    <button className="pa-action-btn" onClick={() => toggle(plan)}>
                      {plan.active ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
              {!plans.length && <tr><td colSpan="7" className="pa-empty">No plans configured.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

export default PlanManagement;

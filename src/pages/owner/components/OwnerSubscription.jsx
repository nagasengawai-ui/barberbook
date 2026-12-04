import React from 'react';
import { Check } from 'lucide-react';
import StatusBadge from '@/components/common/StatusBadge.jsx';
import { formatDate, money, remainingDays } from '@/utils/format';

export default function OwnerSubscription({
  subscription,
  plans,
  loading,
  onPaySubscription,
}) {
  const trialAlert = (() => {
    if (!subscription?.isTrial || !subscription?.active || !subscription?.endAt) {
      return null;
    }

    const timeLeft = new Date(subscription.endAt).getTime() - Date.now();
    if (!Number.isFinite(timeLeft) || timeLeft <= 0 || timeLeft > 3 * 86400000) {
      return null;
    }

    const daysLeft = Math.ceil(timeLeft / 86400000);

    return (
      <div className="oa-alert error" style={{ marginTop: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <strong>
            {timeLeft <= 86400000
              ? 'Your free trial expires within 1 day'
              : 'Your free trial expires within 3 days'}
          </strong>
          <div style={{ marginTop: 4, fontSize: 12 }}>
            {daysLeft} day{daysLeft === 1 ? '' : 's'} remaining. Choose a subscription plan before expiry to avoid interruption.
          </div>
        </div>
        <button
          type="button"
          className="saas-btn saas-btn-primary saas-btn-sm"
          onClick={() => document.getElementById('subscription-plans')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
        >
          Choose Plan
        </button>
      </div>
    );
  })();

  return (
    <section className="oa-panel">
      <h2>Subscription & Billing</h2>
      <p className="oa-muted">Manage your active plan, trial window, and billing upgrades.</p>

      {subscription?.active === false && (
        <div className="oa-alert error" style={{ marginTop: 12 }}>
          <strong>Subscription expired:</strong> Your {subscription?.isTrial ? 'free trial' : 'subscription'} has expired.
          Choose a plan below and complete payment to restore access.
        </div>
      )}

      {subscription?.isTrial && subscription?.active && (
        <p className="oa-muted" style={{ marginTop: 10 }}>
          Your 15-day free trial is active. No automatic payment will be taken.
        </p>
      )}

      {trialAlert}

      <div className="oa-stats" style={{ marginTop: 18 }}>
        <div>
          <span>Current Plan</span>
          <strong>{subscription?.plan || 'No plan'}</strong>
        </div>

        <div>
          <span>Status</span>
          <div style={{ marginTop: 12 }}>
            <StatusBadge
              value={
                subscription?.isTrial
                  ? (subscription?.active ? 'Free Trial' : 'Trial Expired')
                  : (subscription?.status || 'inactive')
              }
            />
          </div>
        </div>

        <div>
          <span>Expiry Date</span>
          <strong style={{ fontSize: 18 }}>{formatDate(subscription?.endAt)}</strong>
        </div>

        <div>
          <span>Remaining Days</span>
          <strong>{subscription?.active ? remainingDays(subscription.endAt) : 0}</strong>
        </div>
      </div>

      <div id="subscription-plans" style={{ marginTop: 28 }}>
        <h3 style={{ margin: '0 0 4px', fontSize: 16 }}>Choose Your Subscription Plan</h3>
        <p className="oa-muted">Select a plan based on your business requirements.</p>

        <div className="oa-plan-grid">
          {plans.filter((plan) => plan.active !== false).map((plan) => (
            <div key={plan.id} className="oa-plan-card">
              <div>
                <h3>{plan.name}</h3>
                <p className="oa-muted" style={{ marginTop: 2 }}>
                  {plan.billing_interval || 'monthly'} · {plan.duration_days} days
                </p>
              </div>
              <div className="oa-plan-price">
                {money(Number(plan.price_paise || 0) / 100)}
              </div>
              {plan.description && <p className="oa-muted">{plan.description}</p>}
              {plan.features && (
                <div style={{ display: 'grid', gap: 6, margin: '6px 0 10px' }}>
                  {Object.entries(plan.features).map(([key, value]) => (
                    <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, color: 'var(--saas-ink-secondary)' }}>
                      <Check size={13} color="var(--saas-success-fg)" />
                      <span>{key.replaceAll('_', ' ')}: <strong>{String(value)}</strong></span>
                    </div>
                  ))}
                </div>
              )}
              <button
                className="saas-btn saas-btn-primary"
                style={{ marginTop: 'auto', width: '100%' }}
                type="button"
                onClick={() => onPaySubscription(plan)}
                disabled={loading}
              >
                {loading ? 'Please wait...' : `Choose ${plan.name}`}
              </button>
            </div>
          ))}
        </div>

        {!plans.length && (
          <p className="oa-muted" style={{ marginTop: 12 }}>No subscription plans are currently available.</p>
        )}

        <p className="oa-muted" style={{ marginTop: 14 }}>
          Secure payment powered by Razorpay. Your subscription is activated only after successful server-side payment verification.
        </p>
      </div>
    </section>
  );
}

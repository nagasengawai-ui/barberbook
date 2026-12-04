import React from 'react';

export default function OwnerOnboarding({
  settings,
  setSettings,
  onboardingStep,
  setOnboardingStep,
  loading,
  setError,
  onComplete,
}) {
  const effectivePaymentMode =
    settings.paymentMode === 'both' && !String(settings.upiId || '').trim()
      ? 'shop'
      : (settings.paymentMode || 'shop');

  return (
    <section className="oa-panel" style={{ maxWidth: 720, margin: '28px auto', padding: 28 }}>
      <div style={{ marginBottom: 22 }}>
        <p className="oa-eyebrow">Welcome to Bookier</p>
        <h1 style={{ fontSize: 24, fontWeight: 700, margin: '6px 0', letterSpacing: '-0.02em' }}>
          Set up your business
        </h1>
        <p className="oa-muted">Complete these steps to launch your online booking page.</p>
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 24 }}>
        {[1, 2, 3].map((step) => (
          <div
            key={step}
            style={{
              flex: 1,
              height: 5,
              borderRadius: 9999,
              background: onboardingStep >= step ? 'var(--saas-primary)' : 'var(--saas-border)',
              transition: 'background-color 0.2s ease'
            }}
          />
        ))}
      </div>

      <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--saas-primary)', margin: '0 0 12px' }}>
        STEP {onboardingStep} OF 3
      </p>

      {onboardingStep === 1 && (
        <div className="oa-field-grid">
          <div>
            <h2 style={{ margin: '0 0 4px' }}>Business details</h2>
            <p className="oa-muted">How should customers identify your business?</p>
          </div>

          <label className="oa-field">
            Business name *
            <input
              value={settings.shopName || ''}
              onChange={(e) => setSettings({ ...settings, shopName: e.target.value })}
              placeholder="e.g. Fade & Blade Barbershop"
            />
          </label>

          <label className="oa-field">
            Short tagline
            <input
              value={settings.tagline || ''}
              onChange={(e) => setSettings({ ...settings, tagline: e.target.value })}
              placeholder="e.g. Sharp cuts, effortless booking"
            />
          </label>
        </div>
      )}

      {onboardingStep === 2 && (
        <div className="oa-field-grid">
          <div>
            <h2 style={{ margin: '0 0 4px' }}>Location and contact</h2>
            <p className="oa-muted">Customers use this address to find your business on Google Maps.</p>
          </div>

          <label className="oa-field">
            Complete business address *
            <textarea
              rows={3}
              value={settings.address || ''}
              onChange={(e) => setSettings({ ...settings, address: e.target.value })}
              placeholder="Shop/office number, building, street, area, city, state and PIN code"
            />
          </label>

          <label className="oa-field">
            Contact phone
            <input
              value={settings.phone || ''}
              onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
              placeholder="Business contact number"
            />
          </label>

          <label className="oa-field">
            WhatsApp number
            <input
              value={settings.whatsapp || ''}
              onChange={(e) => setSettings({ ...settings, whatsapp: e.target.value })}
              placeholder="WhatsApp number (optional)"
            />
          </label>

          <label className="oa-field">
            Opening hours
            <input
              value={settings.openingHours || ''}
              onChange={(e) => setSettings({ ...settings, openingHours: e.target.value })}
              placeholder="e.g. 10:00 AM - 9:00 PM"
            />
          </label>
        </div>
      )}

      {onboardingStep === 3 && (
        <div className="oa-field-grid">
          <div>
            <h2 style={{ margin: '0 0 4px' }}>Review & payment setup</h2>
            <p className="oa-muted">Confirm these details before publishing your booking page.</p>
          </div>

          <div style={{ padding: 16, background: 'var(--saas-bg)', border: '1px solid var(--saas-border)', borderRadius: 10, lineHeight: 1.8, fontSize: 13 }}>
            <p style={{ margin: 0 }}><strong>Business:</strong> {settings.shopName || '-'}</p>
            <p style={{ margin: 0 }}><strong>Tagline:</strong> {settings.tagline || '-'}</p>
            <p style={{ margin: 0 }}><strong>Address:</strong> {settings.address || '-'}</p>
            <p style={{ margin: 0 }}><strong>Phone:</strong> {settings.phone || '-'}</p>
            <p style={{ margin: 0 }}><strong>WhatsApp:</strong> {settings.whatsapp || '-'}</p>
            <p style={{ margin: 0 }}><strong>Opening hours:</strong> {settings.openingHours || '-'}</p>
          </div>

          <label className="oa-field">
            Customer payment mode
            <select
              value={effectivePaymentMode}
              onChange={(e) => setSettings({ ...settings, paymentMode: e.target.value })}
            >
              <option value="shop">Pay at Shop</option>
              <option value="upi">Direct UPI</option>
              <option value="both">UPI and Pay at Shop</option>
              <option value="razorpay">Razorpay</option>
            </select>
          </label>

          {['upi', 'both'].includes(effectivePaymentMode) && (
            <label className="oa-field">
              Business UPI ID *
              <input
                type="text"
                value={settings.upiId || ''}
                onChange={(e) => setSettings({ ...settings, upiId: e.target.value })}
                placeholder="yourname@bank"
              />
            </label>
          )}

          <p className="oa-muted">After setup, add your services, prices and availability from the dashboard.</p>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginTop: 26 }}>
        <button
          type="button"
          className="saas-btn"
          disabled={loading || onboardingStep === 1}
          onClick={() => setOnboardingStep((step) => Math.max(1, step - 1))}
        >
          Back
        </button>

        {onboardingStep < 3 ? (
          <button
            type="button"
            className="saas-btn saas-btn-primary"
            onClick={() => {
              setError('');
              if (onboardingStep === 1 && !String(settings.shopName || '').trim()) {
                setError('Please enter your business name.');
                return;
              }
              if (onboardingStep === 2 && !String(settings.address || '').trim()) {
                setError('Please enter your complete business address.');
                return;
              }
              setOnboardingStep((step) => Math.min(3, step + 1));
            }}
          >
            Continue
          </button>
        ) : (
          <button
            type="button"
            className="saas-btn saas-btn-primary"
            onClick={onComplete}
            disabled={loading}
          >
            {loading ? 'Saving...' : 'Complete Business Setup'}
          </button>
        )}
      </div>
    </section>
  );
}

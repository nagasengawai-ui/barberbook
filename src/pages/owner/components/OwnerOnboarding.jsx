import React from 'react';
import { apiRequest } from '../../../config/api.js';

export default function OwnerOnboarding({
  settings,
  setSettings,
  onboardingStep,
  setOnboardingStep,
  loading,
  setError,
  onComplete,
  token,
}) {
  const isIndividual = settings.accountType === 'individual_professional';
  const [qrUploading, setQrUploading] = React.useState(false);
  const [qrError, setQrError] = React.useState('');

  const uploadUpiQr = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';

    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setQrError('Please select a JPG, PNG or WebP image.');
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setQrError('QR image must be 2 MB or smaller.');
      return;
    }

    setQrUploading(true);
    setQrError('');
    setError('');

    try {
      const formData = new FormData();
      formData.append('file', file);

      const result = await apiRequest('/owner/profile/upi-qr', token, {
        method: 'POST',
        body: formData
      });

      if (!result.url) {
        throw new Error('Upload succeeded but QR URL was not returned.');
      }

      setSettings((current) => ({
        ...current,
        upiQrUrl: result.url
      }));
    } catch (error) {
      setQrError(error.message || 'Unable to upload QR image.');
    } finally {
      setQrUploading(false);
    }
  };


  const effectivePaymentMode =
    settings.paymentMode === 'both' && !String(settings.upiId || '').trim()
      ? 'shop'
      : (settings.paymentMode || 'shop');

  return (
    <section className="oa-panel" style={{ maxWidth: 720, margin: '28px auto', padding: 28 }}>
      <div style={{ marginBottom: 22 }}>
        <p className="oa-eyebrow">Welcome to Bookier</p>
        <h1 style={{ fontSize: 24, fontWeight: 700, margin: '6px 0', letterSpacing: '-0.02em' }}>
          {isIndividual ? 'Set up your professional profile' : 'Set up your business'}
        </h1>
        <p className="oa-muted">
          {isIndividual
            ? 'Complete these steps to launch your professional booking page.'
            : 'Complete these steps to launch your online booking page.'}
        </p>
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
            <h2 style={{ margin: '0 0 4px' }}>
              {isIndividual ? 'Professional details' : 'Business details'}
            </h2>
            <p className="oa-muted">
              {isIndividual
                ? 'How should clients identify your professional practice?'
                : 'How should customers identify your business?'}
            </p>
          </div>

          <label className="oa-field">
            {isIndividual ? 'Professional / practice name *' : 'Business name *'}
            <input
              value={settings.shopName || ''}
              onChange={(e) => setSettings({ ...settings, shopName: e.target.value })}
              placeholder={isIndividual
                ? 'e.g. Your Professional Practice'
                : 'e.g. Fade & Blade Barbershop'}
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
            <h2 style={{ margin: '0 0 4px' }}>
              {isIndividual ? 'Practice location and contact' : 'Location and contact'}
            </h2>
            <p className="oa-muted">
              {isIndividual
                ? 'Add your practice address if you meet clients at a fixed location. This is optional.'
                : 'Customers use this address to find your business on Google Maps.'}
            </p>
          </div>

          <label className="oa-field">
            {isIndividual ? 'Practice address (optional)' : 'Complete business address *'}
            <textarea
              rows={3}
              value={settings.address || ''}
              onChange={(e) => setSettings({ ...settings, address: e.target.value })}
              placeholder={isIndividual
                ? 'Office / practice address (optional)'
                : 'Shop/office number, building, street, area, city, state and PIN code'}
            />
          </label>

          <label className="oa-field">
            {isIndividual ? 'Professional contact phone' : 'Contact phone'}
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
            {isIndividual ? 'Availability hours' : 'Opening hours'}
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
            <p style={{ margin: 0 }}>
              <strong>{isIndividual ? 'Professional / Practice:' : 'Business:'}</strong> {settings.shopName || '-'}
            </p>
            <p style={{ margin: 0 }}><strong>Tagline:</strong> {settings.tagline || '-'}</p>
            <p style={{ margin: 0 }}>
              <strong>{isIndividual ? 'Practice address:' : 'Address:'}</strong> {settings.address || (isIndividual ? 'Not provided' : '-')}
            </p>
            <p style={{ margin: 0 }}><strong>Phone:</strong> {settings.phone || '-'}</p>
            <p style={{ margin: 0 }}><strong>WhatsApp:</strong> {settings.whatsapp || '-'}</p>
            <p style={{ margin: 0 }}>
              <strong>{isIndividual ? 'Availability hours:' : 'Opening hours:'}</strong> {settings.openingHours || '-'}
            </p>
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
              UPI ID *
              <input
                type="text"
                value={settings.upiId || ''}
                onChange={(e) => setSettings({ ...settings, upiId: e.target.value })}
                placeholder="yourname@bank"
              />
            </label>
          )}

          {['upi', 'both'].includes(effectivePaymentMode) && (
            <div className="oa-gst-settings" style={{ gridColumn: '1 / -1' }}>
              <h3>Customer UPI QR Code</h3>
              <p className="oa-muted">
                Upload your official UPI QR code so customers can scan and pay directly.
              </p>

              {settings.upiQrUrl && (
                <div style={{ marginBottom: 16 }}>
                  <img
                    src={settings.upiQrUrl}
                    alt="Shop UPI payment QR code"
                    style={{
                      display: 'block',
                      width: 220,
                      maxWidth: '100%',
                      height: 'auto',
                      background: '#fff',
                      padding: 12,
                      borderRadius: 8,
                      border: '1px solid #ddd'
                    }}
                  />
                  <button
                    type="button"
                    className="saas-btn"
                    disabled={qrUploading || loading}
                    onClick={() => {
                      setSettings((current) => ({
                        ...current,
                        upiQrUrl: ''
                      }));
                      setQrError('');
                    }}
                    style={{ marginTop: 10 }}
                  >
                    Remove QR
                  </button>
                </div>
              )}

              <label className="oa-field">
                {settings.upiQrUrl ? 'Replace UPI QR image' : 'Upload UPI QR image (optional)'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={uploadUpiQr}
                  disabled={qrUploading || loading}
                />
              </label>

              {qrUploading && (
                <p className="oa-muted">Uploading QR image...</p>
              )}

              {qrError && (
                <p role="alert" style={{ color: '#c0392b' }}>{qrError}</p>
              )}

              <p className="oa-muted">
                Accepted formats: JPG, PNG and WebP. Maximum size: 2 MB.
              </p>
            </div>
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
              if (
                onboardingStep === 2 &&
                !isIndividual &&
                !String(settings.address || '').trim()
              ) {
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
            disabled={loading || qrUploading}
          >
            {loading
              ? 'Saving...'
              : (isIndividual ? 'Complete Professional Setup' : 'Complete Business Setup')}
          </button>
        )}
      </div>
    </section>
  );
}

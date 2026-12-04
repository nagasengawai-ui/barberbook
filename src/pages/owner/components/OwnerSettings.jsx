import React from 'react';

export default function OwnerSettings({
  settings,
  setSettings,
  loading,
  onSave,
}) {
  const updateField = (key, value) =>
    setSettings((current) => ({ ...current, [key]: value }));

  return (
    <section className="oa-panel">
      <h2>Shop Settings</h2>
      <p className="oa-muted">
        Manage your shop information, booking fee, customer payment options, and GST billing preferences.
      </p>

      <form onSubmit={onSave} className="oa-settings-form">
        <label>
          Shop Name
          <input
            type="text"
            value={settings.shopName ?? ''}
            onChange={(e) => updateField('shopName', e.target.value)}
            required
          />
        </label>

        <label>
          Tagline
          <input
            type="text"
            value={settings.tagline ?? ''}
            onChange={(e) => updateField('tagline', e.target.value)}
          />
        </label>

        <label style={{ gridColumn: '1 / -1' }}>
          Shop Address
          <textarea
            value={settings.address ?? ''}
            onChange={(e) => updateField('address', e.target.value)}
            rows={3}
          />
        </label>

        <label>
          Phone Number
          <input
            type="tel"
            value={settings.phone ?? ''}
            onChange={(e) => updateField('phone', e.target.value)}
          />
        </label>

        <label>
          WhatsApp Number
          <input
            type="tel"
            value={settings.whatsapp ?? ''}
            onChange={(e) => updateField('whatsapp', e.target.value)}
          />
        </label>

        <label>
          Opening Hours
          <input
            type="text"
            value={settings.openingHours ?? ''}
            onChange={(e) => updateField('openingHours', e.target.value)}
            placeholder="10:00 AM - 9:00 PM"
          />
        </label>

        <label>
          Booking Fee (INR)
          <input
            type="number"
            min="0"
            step="0.01"
            value={settings.bookingFee ?? 50}
            onChange={(e) => updateField('bookingFee', e.target.value)}
            required
          />
        </label>

        <label>
          Maximum Bookings Per Slot
          <input
            type="number"
            min="1"
            max="20"
            value={settings.maxBookingsPerSlot ?? 3}
            onChange={(e) => updateField('maxBookingsPerSlot', e.target.value)}
            required
          />
        </label>

        <label>
          Customer Payment Mode
          <select
            value={settings.paymentMode || 'upi'}
            onChange={(e) => updateField('paymentMode', e.target.value)}
          >
            <option value="razorpay">Razorpay</option>
            <option value="upi">Direct UPI / QR</option>
            <option value="shop">Pay at Shop</option>
            <option value="both">Razorpay + Direct UPI</option>
          </select>
        </label>

        {['upi', 'both'].includes(settings.paymentMode || 'upi') && (
          <label>
            Shop UPI ID
            <input
              type="text"
              value={settings.upiId ?? ''}
              onChange={(e) => updateField('upiId', e.target.value)}
              placeholder="yourname@bank"
              required
            />
          </label>
        )}

        <div className="oa-gst-settings">
          <h3>GST & Tax Invoice Settings</h3>
          <label className="oa-gst-toggle">
            <input
              type="checkbox"
              checked={settings.gstEnabled === true}
              onChange={(e) => updateField('gstEnabled', e.target.checked)}
            />
            Enable GST billing
          </label>

          <label>
            Legal Business Name
            <input
              value={settings.sellerLegalName ?? ''}
              onChange={(e) => updateField('sellerLegalName', e.target.value)}
            />
          </label>

          <label>
            Seller GSTIN
            <input
              value={settings.sellerGstin ?? ''}
              maxLength={15}
              onChange={(e) => updateField('sellerGstin', e.target.value.toUpperCase())}
              placeholder="15-character GSTIN"
            />
          </label>

          <label>
            GST State Code
            <input
              value={settings.gstStateCode ?? ''}
              maxLength={2}
              onChange={(e) => updateField('gstStateCode', e.target.value)}
              placeholder="Example: 27 for Maharashtra"
            />
          </label>

          <label>
            GST Billing Address
            <textarea
              value={settings.gstAddress ?? ''}
              onChange={(e) => updateField('gstAddress', e.target.value)}
            />
          </label>

          <label>
            GST Rate
            <select
              value={String(settings.gstRate ?? '18')}
              onChange={(e) => updateField('gstRate', e.target.value)}
            >
              <option value="5">5%</option>
              <option value="12">12%</option>
              <option value="18">18%</option>
              <option value="custom">Custom rate</option>
            </select>
          </label>

          {String(settings.gstRate) === 'custom' && (
            <label>
              Custom GST Rate (%)
              <input
                type="number"
                min="0.01"
                max="28"
                step="0.01"
                value={settings.gstCustomRate ?? ''}
                onChange={(e) => updateField('gstCustomRate', e.target.value)}
              />
            </label>
          )}

          <label>
            Tax Calculation
            <select
              value={settings.gstMode || 'exclusive'}
              onChange={(e) => updateField('gstMode', e.target.value)}
            >
              <option value="exclusive">GST extra (exclusive)</option>
              <option value="inclusive">GST included in price (inclusive)</option>
            </select>
          </label>

          <label>
            Default HSN / SAC Code
            <input
              value={settings.defaultHsnSac ?? ''}
              onChange={(e) => updateField('defaultHsnSac', e.target.value)}
            />
          </label>

          <label>
            Invoice Prefix
            <input
              value={settings.invoicePrefix ?? 'BB'}
              onChange={(e) => updateField('invoicePrefix', e.target.value)}
            />
          </label>

          <label style={{ gridColumn: '1 / -1' }}>
            Invoice Footer
            <textarea
              value={settings.invoiceFooter ?? ''}
              onChange={(e) => updateField('invoiceFooter', e.target.value)}
              placeholder="Thank you for visiting!"
            />
          </label>

          <p className="oa-muted">
            GST is calculated by the server for new invoices. Existing invoices are not recalculated.
          </p>
        </div>

        <button type="submit" className="saas-btn saas-btn-primary" disabled={loading}>
          {loading ? 'Saving...' : 'Save Shop Settings'}
        </button>
      </form>
    </section>
  );
}

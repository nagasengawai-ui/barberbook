import React from 'react';
import { apiRequest } from '../../../config/api.js';

export default function OwnerSettings({
  settings,
  setSettings,
  loading,
  onSave,
  token,
}) {
  const updateField = (key, value) =>
    setSettings((current) => ({ ...current, [key]: value }));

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
      setQrError('QR image must be smaller than 2 MB.');
      return;
    }

    setQrUploading(true);
    setQrError('');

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

      updateField('upiQrUrl', result.url);
    } catch (error) {
      setQrError(error.message || 'Unable to upload QR image.');
    } finally {
      setQrUploading(false);
    }
  };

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
            <option value="both">Razorpay + Direct UPI + Pay at Shop</option>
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

        {['upi', 'both'].includes(settings.paymentMode || 'upi') && (
          <div className="oa-gst-settings" style={{ gridColumn: '1 / -1' }}>
            <h3>Customer UPI QR Code</h3>
            <p className="oa-muted">
              Upload your shop's official UPI QR code. Customers can scan it to pay the booking fee directly to your UPI account.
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
                  onClick={() => updateField('upiQrUrl', '')}
                  style={{ marginTop: 10 }}
                >
                  Remove QR
                </button>
              </div>
            )}

            <label>
              {settings.upiQrUrl ? 'Replace UPI QR image' : 'Upload UPI QR image'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={uploadUpiQr}
                disabled={qrUploading}
              />
            </label>

            {qrUploading && <p className="oa-muted">Uploading QR image...</p>}
            {qrError && <p role="alert" style={{ color: '#c0392b' }}>{qrError}</p>}

            <p className="oa-muted">
              Accepted formats: JPG, PNG and WebP. Maximum size: 2 MB. Save Shop Settings after uploading or removing the QR.
            </p>
          </div>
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

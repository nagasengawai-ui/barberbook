import { query } from '../../db/index.js';
import { asyncRoute } from '../../middleware/asyncRoute.js';
import { tenantMemberGuard, tenantOwnerGuard } from '../../middleware/auth.js';
import { validPhone, validPrice } from '../../utils/validation.js';

export function registerAdminSettingsRoutes(app) {
  app.get('/api/admin/settings', ...tenantMemberGuard, asyncRoute(async (req, res) => {
    const result = await query(
      `SELECT settings FROM shop_settings WHERE tenant_id = $1`,
      [req.auth.tenantId]
    );

    const settings = result.rows[0]?.settings || {};
    res.json({
      ...settings,
      accountType: settings.accountType === 'individual_professional'
        ? 'individual_professional'
        : 'business'
    });
  }));

  app.put('/api/admin/settings', ...tenantOwnerGuard, asyncRoute(async (req, res) => {
    const allowed = [
      'shopName',
      'tagline',
      'address',
      'phone',
      'whatsapp',
      'openingHours',
      'accountType',
      'onboardingCompleted',
      'upiId',
      'upiQrUrl',
      'bookingFee',
      'paymentMode',
      'maxBookingsPerSlot',
      'gstEnabled',
      'gstRate',
      'gstCustomRate',
      'gstMode',
      'sellerLegalName',
      'sellerGstin',
      'gstStateCode',
      'gstAddress',
      'defaultHsnSac',
      'invoicePrefix',
      'invoiceFooter'
    ];

    const settingsResult = await query(
      `SELECT settings FROM shop_settings WHERE tenant_id = $1`,
      [req.auth.tenantId]
    );

    const settings = settingsResult.rows[0]?.settings || {};

    if (
      Object.hasOwn(req.body, 'accountType') &&
      !['business', 'individual_professional'].includes(req.body.accountType)
    ) {
      return res.status(400).json({ error: 'Invalid account type' });
    }

    if (
      Object.hasOwn(req.body, 'onboardingCompleted') &&
      typeof req.body.onboardingCompleted !== 'boolean'
    ) {
      return res.status(400).json({
        error: 'Invalid onboarding completion value'
      });
    }

    for (const key of allowed) {
      if (Object.hasOwn(req.body, key)) {
        settings[key] = req.body[key];
      }
    }

    if (Object.hasOwn(settings, 'bookingFee') && !validPrice(settings.bookingFee)) {
      return res.status(400).json({ error: 'Invalid booking fee' });
    }

    if (
      Object.hasOwn(settings, 'maxBookingsPerSlot') &&
      (
        !Number.isInteger(Number(settings.maxBookingsPerSlot)) ||
        Number(settings.maxBookingsPerSlot) < 1 ||
        Number(settings.maxBookingsPerSlot) > 20
      )
    ) {
      return res.status(400).json({
        error: 'Maximum bookings per slot must be between 1 and 20'
      });
    }

    if (settings.phone && !validPhone(settings.phone)) {
      return res.status(400).json({ error: 'Invalid phone number' });
    }

    const allowedPaymentModes = ['razorpay', 'upi', 'shop', 'both'];

    if (!allowedPaymentModes.includes(settings.paymentMode || 'upi')) {
      return res.status(400).json({ error: 'Invalid payment mode' });
    }

    if (
      ['upi', 'both'].includes(settings.paymentMode || 'upi') &&
      (
        typeof settings.upiId !== 'string' ||
        !/^[A-Za-z0-9._-]{2,100}@[A-Za-z0-9.-]{2,50}$/.test(settings.upiId.trim())
      )
    ) {
      return res.status(400).json({ error: 'Enter a valid UPI ID' });
    }

    if (settings.upiId) {
      settings.upiId = String(settings.upiId).trim();
    }

    if (Object.hasOwn(settings, 'upiQrUrl')) {
      const qrUrl = String(settings.upiQrUrl || '').trim();
      const storageBase =
        `${String(process.env.SUPABASE_URL || '').replace(/\/+$/, '')}/storage/v1/object/public/business-media/${req.auth.tenantId}/upi-qr/`;

      if (qrUrl && (!storageBase.startsWith('https://') || !qrUrl.startsWith(storageBase))) {
        return res.status(400).json({ error: 'Invalid UPI QR image URL' });
      }

      settings.upiQrUrl = qrUrl;
    }

    if (settings.gstEnabled === true) {
      const gstin = String(settings.sellerGstin || '').trim().toUpperCase();
      const stateCode = String(settings.gstStateCode || '').trim();
      const gstinPattern = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

      if (!gstinPattern.test(gstin)) {
        return res.status(400).json({ error: 'Enter a valid seller GSTIN' });
      }

      if (
        !/^(0[1-9]|[12][0-9]|3[0-8]|97)$/.test(stateCode) ||
        !gstin.startsWith(stateCode)
      ) {
        return res.status(400).json({
          error: 'GST state code must match the first two digits of GSTIN'
        });
      }

      if (!String(settings.sellerLegalName || '').trim()) {
        return res.status(400).json({
          error: 'Enter the legal business name for GST invoices'
        });
      }

      if (!['5', '12', '18', 'custom'].includes(String(settings.gstRate || '18'))) {
        return res.status(400).json({ error: 'Select a valid GST rate' });
      }

      if (String(settings.gstRate) === 'custom') {
        const customRate = Number(settings.gstCustomRate);
        if (!Number.isFinite(customRate) || customRate <= 0 || customRate > 28) {
          return res.status(400).json({
            error: 'Custom GST rate must be greater than 0 and not above 28'
          });
        }
      }

      if (!['inclusive', 'exclusive'].includes(settings.gstMode || 'exclusive')) {
        return res.status(400).json({ error: 'Invalid GST tax mode' });
      }

      settings.sellerGstin = gstin;
      settings.gstStateCode = stateCode;
      settings.sellerLegalName = String(settings.sellerLegalName).trim();
    }

    await query(
      `UPDATE shop_settings
       SET settings = $2::jsonb, updated_at = NOW()
       WHERE tenant_id = $1`,
      [req.auth.tenantId, JSON.stringify(settings)]
    );

    res.json({ success: true, settings });
  }));
}

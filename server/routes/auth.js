import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { frontendOrigin } from '../config/env.js';
import { query, transaction } from '../db/index.js';
import { asyncRoute, httpError } from '../middleware/asyncRoute.js';
import { authenticate, makeToken } from '../middleware/auth.js';
import { loginLimiter } from '../middleware/rateLimiters.js';
import { checkSubscription } from '../services/subscriptionService.js';
import { slugify, validEmail, validPhone } from '../utils/validation.js';
import { getBusinessPreset } from './admin/universal.js';

export function registerAuthRoutes(app) {
  app.post('/api/auth/register', loginLimiter, asyncRoute(async (req, res) => {
    const {
      shopName,
      name,
      email,
      password,
      phone,
      businessType,
      accountType = 'business',
      slug: requestedSlug
    } = req.body;

    if (!['business', 'individual_professional'].includes(accountType)) {
      return res.status(400).json({
        error: 'Please select a valid account type.'
      });
    }

    const businessPreset = getBusinessPreset(businessType);

    if (!businessPreset) {
      return res.status(400).json({
        error: 'Please select a valid business category.'
      });
    }

    if (
      typeof shopName !== 'string' ||
      !shopName.trim() ||
      typeof name !== 'string' ||
      !name.trim() ||
      !validEmail(email) ||
      typeof password !== 'string' ||
      password.length < 10 ||
      password.length > 100 ||
      (phone && !validPhone(phone))
    ) {
      return res.status(400).json({
        error: 'Enter valid shop name, owner name, email, phone and password of at least 10 characters'
      });
    }

    const baseSlug = slugify(requestedSlug || shopName);

    if (!baseSlug) {
      return res.status(400).json({ error: 'Invalid shop URL' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const trimmedPhone = String(phone || '').trim();

    const result = await transaction(async client => {
      const existing = await client.query(
        'SELECT id FROM users WHERE email = $1',
        [email.toLowerCase()]
      );

      if (existing.rowCount) {
        throw httpError(409, 'Email already registered');
      }

      let slug = '';

      for (let attempt = 0; attempt < 5; attempt++) {
        const suffix = attempt === 0
          ? ''
          : '-' + crypto.randomBytes(3).toString('hex');

        const candidate = (baseSlug + suffix).slice(0, 100);

        const found = await client.query(
          'SELECT id FROM tenants WHERE slug = $1',
          [candidate]
        );

        if (!found.rowCount) {
          slug = candidate;
          break;
        }
      }

      if (!slug) {
        throw new Error('Could not create unique shop URL');
      }

      const tenantResult = await client.query(
        `INSERT INTO tenants (name, slug, email, phone, status)
         VALUES ($1, $2, $3, $4, 'active')
         RETURNING id, name, slug, status`,
        [shopName.trim(), slug, email.toLowerCase(), phone || null]
      );

      const tenant = tenantResult.rows[0];

      await client.query(
        `INSERT INTO business_profiles
          (tenant_id, business_type, industry, display_name, timezone, currency)
         VALUES ($1, $2, $3, $4, 'Asia/Kolkata', 'INR')`,
        [
          tenant.id,
          businessType,
          businessPreset.industry,
          shopName.trim()
        ]
      );

      const userResult = await client.query(
        `INSERT INTO users
         (tenant_id, name, email, password_hash, role)
         VALUES ($1, $2, $3, $4, 'owner')
         RETURNING id, tenant_id, name, email, role`,
        [tenant.id, name.trim(), email.toLowerCase(), passwordHash]
      );

      const planResult = await client.query(
        `SELECT id FROM plans
         WHERE name = 'Starter' AND active = TRUE
         LIMIT 1`
      );

      if (!planResult.rowCount) {
        throw new Error('Starter subscription plan not configured');
      }

      await client.query(
        `INSERT INTO shop_settings (tenant_id, settings)
         VALUES ($1, $2::jsonb)`,
        [tenant.id, JSON.stringify({
          accountType,
          shopName: shopName.trim(),
          bookingFee: 50,
          paymentMode: 'both',
          currency: 'INR',
          openingHours: '10:00 AM - 9:00 PM',
          maxBookingsPerSlot: 3,
          phone: trimmedPhone,
          whatsapp: trimmedPhone,
          address: '',
          tagline: '',
          onboardingCompleted: false
        })]
      );

      // New registrations receive a 15-day Starter free trial.
      await client.query(
        `INSERT INTO subscriptions
         (tenant_id, plan_id, status, start_at, end_at, is_trial)
         VALUES ($1, $2, 'active', NOW(), NOW() + INTERVAL '15 days', TRUE)`,
        [tenant.id, planResult.rows[0].id]
      );

      return {
        tenant,
        user: userResult.rows[0]
      };
    });

    const subscription = result.tenant?.id
      ? await checkSubscription(result.tenant.id)
      : null;

    res.status(201).json({
      message: subscription?.active
        ? 'Registration successful. Your Starter trial is active.'
        : 'Registration successful. Please choose a subscription plan.',
      token: makeToken(result.user),
      user: result.user,
      shop: result.tenant,
      subscription
    });
  }));

  app.post('/api/auth/login', loginLimiter, asyncRoute(async (req, res) => {
    const { email, password } = req.body;

    if (!validEmail(email) || typeof password !== 'string') {
      return res.status(400).json({
        error: 'Valid email and password required'
      });
    }

    const result = await query(
      `SELECT id, tenant_id, name, email,
              password_hash, role, active
       FROM users WHERE email = $1`,
      [email.toLowerCase()]
    );

    if (!result.rowCount) {
      return res.status(401).json({
        error: 'Invalid email or password'
      });
    }

    const user = result.rows[0];
    const matches = await bcrypt.compare(password, user.password_hash);

    if (!matches || !user.active) {
      return res.status(401).json({
        error: 'Invalid email or password'
      });
    }

    if (user.tenant_id) {
      const tenant = await query(
        'SELECT status FROM tenants WHERE id = $1',
        [user.tenant_id]
      );

      if (!tenant.rowCount || tenant.rows[0].status !== 'active') {
        return res.status(403).json({
          error: 'Shop account is suspended'
        });
      }
    }

    res.json({
      token: makeToken(user),
      user: {
        id: user.id,
        tenantId: user.tenant_id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  }));

  app.post('/api/auth/forgot-password', loginLimiter, asyncRoute(async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();

    if (!validEmail(email)) {
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }

    if (!process.env.RESEND_API_KEY || !process.env.NOTIFICATION_FROM_EMAIL) {
      return res.status(503).json({
        error: 'Password reset email is not configured. Please contact support.'
      });
    }

    await query(`
      CREATE TABLE IF NOT EXISTS password_reset_tokens (
        token_hash TEXT PRIMARY KEY,
        email TEXT NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL,
        used_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    await query(`
      CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_email
      ON password_reset_tokens(email)
    `);

    const account = await query(
      `SELECT id FROM users
       WHERE LOWER(email) = $1 AND active = TRUE
       LIMIT 1`,
      [email]
    );

    const genericMessage =
      'If an active account exists for this email, a password reset link will be sent.';

    if (!account.rowCount) {
      return res.json({ message: genericMessage });
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    await query(
      `UPDATE password_reset_tokens
       SET used_at = NOW()
       WHERE LOWER(email) = $1 AND used_at IS NULL`,
      [email]
    );

    await query(
      `INSERT INTO password_reset_tokens (token_hash, email, expires_at)
       VALUES ($1, $2, NOW() + INTERVAL '30 minutes')`,
      [tokenHash, email]
    );

    let resetUrl;

    try {
      const parsed = new URL(frontendOrigin);

      if (!['http:', 'https:'].includes(parsed.protocol)) {
        throw new Error('Invalid URL');
      }

      resetUrl = `${parsed.origin}/owner?resetToken=${encodeURIComponent(rawToken)}`;
    } catch {
      await query(
        `DELETE FROM password_reset_tokens WHERE token_hash = $1`,
        [tokenHash]
      );

      return res.status(500).json({
        error: 'Password reset URL is not configured correctly.'
      });
    }

    try {
      const emailResponse = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: process.env.NOTIFICATION_FROM_EMAIL,
          to: [email],
          subject: 'Reset your BarberBook Pro password',
          html: `
            <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px">
              <h2>Reset your password</h2>
              <p>We received a request to reset your BarberBook Pro account password.</p>
              <p>
                <a href="${resetUrl}"
                   style="display:inline-block;padding:12px 20px;background:#171717;color:#fff;text-decoration:none;border-radius:6px">
                  Reset Password
                </a>
              </p>
              <p>This link expires in 30 minutes and can only be used once.</p>
              <p>If you did not request this, you can ignore this email.</p>
            </div>
          `
        })
      });

      if (!emailResponse.ok) {
        throw new Error(`Email provider returned HTTP ${emailResponse.status}`);
      }
    } catch (error) {
      await query(
        `DELETE FROM password_reset_tokens WHERE token_hash = $1`,
        [tokenHash]
      );

      console.error('Password reset email delivery failed:', error.message);

      return res.status(502).json({
        error: 'Could not send the reset email. Please try again later.'
      });
    }

    return res.json({ message: genericMessage });
  }));

  app.post('/api/auth/reset-password', loginLimiter, asyncRoute(async (req, res) => {
    const rawToken = String(req.body?.token || '').trim();
    const newPassword = String(req.body?.password || '');

    if (!/^[a-f0-9]{64}$/i.test(rawToken)) {
      return res.status(400).json({ error: 'Invalid or expired reset link.' });
    }

    if (newPassword.length < 10 || newPassword.length > 100) {
      return res.status(400).json({
        error: 'Password must be between 10 and 100 characters.'
      });
    }

    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const passwordHash = await bcrypt.hash(newPassword, 12);

    const changed = await transaction(async client => {
      const tokenResult = await client.query(
        `SELECT email FROM password_reset_tokens
         WHERE token_hash = $1
           AND used_at IS NULL
           AND expires_at > NOW()
         FOR UPDATE`,
        [tokenHash]
      );

      if (!tokenResult.rowCount) return false;

      const email = tokenResult.rows[0].email;

      const userResult = await client.query(
        `UPDATE users
         SET password_hash = $1
         WHERE LOWER(email) = LOWER($2)
           AND active = TRUE`,
        [passwordHash, email]
      );

      if (!userResult.rowCount) return false;

      await client.query(
        `UPDATE password_reset_tokens
         SET used_at = NOW()
         WHERE LOWER(email) = LOWER($1)
           AND used_at IS NULL`,
        [email]
      );

      return true;
    });

    if (!changed) {
      return res.status(400).json({ error: 'Invalid or expired reset link.' });
    }

    return res.json({
      message: 'Password changed successfully. Please log in with your new password.'
    });
  }));

  app.get('/api/auth/me', authenticate, asyncRoute(async (req, res) => {
    const result = await query(
      `SELECT u.id, u.tenant_id, u.name, u.email, u.role, u.active,
              t.name AS tenant_name,
              bp.business_type, bp.industry, bp.display_name,
              bp.timezone, bp.currency
       FROM users u
       LEFT JOIN tenants t ON t.id = u.tenant_id
       LEFT JOIN business_profiles bp ON bp.tenant_id = u.tenant_id
       WHERE u.id = $1`,
      [req.auth.sub]
    );

    if (!result.rowCount || !result.rows[0].active) {
      return res.status(401).json({ error: 'Account unavailable' });
    }

    const user = result.rows[0];
    const subscription = user.tenant_id
      ? await checkSubscription(user.tenant_id)
      : null;

    res.json({ user, subscription });
  }));
}

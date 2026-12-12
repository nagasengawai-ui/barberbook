import bcrypt from 'bcryptjs';
import multer from 'multer';
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { query, transaction } from '../../db/index.js';
import { asyncRoute } from '../../middleware/asyncRoute.js';

const text = (value, max = 500) => String(value ?? '').trim().slice(0, max);
const validUrl = (value) => {
  const candidate = text(value, 1000);
  if (!candidate) return null;
  try {
    const parsed = new URL(candidate);
    return ['http:', 'https:'].includes(parsed.protocol) ? parsed.href : null;
  } catch {
    return null;
  }
};
const validEmail = (value) => {
  const candidate = text(value, 180).toLowerCase();
  return !candidate || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidate);
};
const emptyHours = () => ({
  monday: { open: '09:00', close: '18:00', closed: false, breakStart: '', breakEnd: '' },
  tuesday: { open: '09:00', close: '18:00', closed: false, breakStart: '', breakEnd: '' },
  wednesday: { open: '09:00', close: '18:00', closed: false, breakStart: '', breakEnd: '' },
  thursday: { open: '09:00', close: '18:00', closed: false, breakStart: '', breakEnd: '' },
  friday: { open: '09:00', close: '18:00', closed: false, breakStart: '', breakEnd: '' },
  saturday: { open: '09:00', close: '18:00', closed: false, breakStart: '', breakEnd: '' },
  sunday: { open: '09:00', close: '18:00', closed: true, breakStart: '', breakEnd: '' }
});
const validTime = value => !value || /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
function normalizeHours(input) {
  const defaults = emptyHours();
  const result = {};
  for (const day of Object.keys(defaults)) {
    const row = input?.[day] || {};
    const open = text(row.open, 5);
    const close = text(row.close, 5);
    const breakStart = text(row.breakStart, 5);
    const breakEnd = text(row.breakEnd, 5);
    if (![open, close, breakStart, breakEnd].every(validTime)) {
      const error = new Error(`Invalid time in ${day}`);
      error.status = 400;
      throw error;
    }
    if (!row.closed && open && close && open >= close) {
      const error = new Error(`${day}: closing time must be after opening time`);
      error.status = 400;
      throw error;
    }
    if (!!breakStart !== !!breakEnd || (breakStart && (breakStart <= open || breakEnd >= close || breakStart >= breakEnd))) {
      const error = new Error(`Invalid break time in ${day}`);
      error.status = 400;
      throw error;
    }
    result[day] = { open, close, closed: Boolean(row.closed), breakStart, breakEnd };
  }
  return result;
}
const completion = ({ owner, tenant, business, hours, accountType = 'business' }) => {
  const checks = [
    Boolean(owner?.name), Boolean(owner?.email), Boolean(tenant?.phone),
    Boolean(tenant?.name), Boolean(business?.description),
    Boolean(tenant?.address) || accountType === 'individual_professional',
    Boolean(business?.business_email), Boolean(business?.website_url),
    Boolean(business?.city || business?.locality), Boolean(business?.cover_url),
    Boolean(business?.logo_url || tenant?.logo_url), Object.keys(hours || {}).length === 7
  ];
  const score = Math.round(checks.filter(Boolean).length / checks.length * 100);
  const labels = ['Owner name', 'Owner email', 'Business phone', 'Business name', 'Business description', 'Business address', 'Public email', 'Website', 'City or locality', 'Cover image', 'Business logo', 'Business hours'];
  return { score, missing: labels.filter((_, i) => !checks[i]) };
};

export function registerOwnerProfileRoutes(app, { authenticate, requireTenant, checkTenant, requireOwner }) {
  const guard = [authenticate, requireTenant, checkTenant, requireOwner];

  const imageTypes = new Map([
    ['image/jpeg', 'jpg'],
    ['image/png', 'png'],
    ['image/webp', 'webp'],
    ['image/avif', 'avif']
  ]);

  const mediaUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter(req, file, callback) {
      if (!imageTypes.has(file.mimetype)) {
        const error = new Error('Only JPEG, PNG, WebP and AVIF images are allowed');
        error.status = 400;
        return callback(error);
      }
      callback(null, true);
    }
  });

  app.post(
    '/api/owner/profile/upload',
    ...guard,
    (req, res, next) => {
      mediaUpload.single('file')(req, res, error => {
        if (error) {
          return res.status(error.status || 400).json({
            error: error.message || 'Image upload failed'
          });
        }
        next();
      });
    },
    asyncRoute(async (req, res) => {
      if (!req.file) {
        return res.status(400).json({ error: 'Please select an image' });
      }

      const type = String(req.body?.type || '');
      const validTypes = ['owner-avatar', 'business-logo', 'business-cover', 'gallery'];

      if (!validTypes.includes(type)) {
        return res.status(400).json({ error: 'Invalid image type' });
      }

      const url = process.env.SUPABASE_URL;
      const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

      if (!url || !key) {
        return res.status(503).json({ error: 'Image storage is not configured' });
      }

      const supabase = createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false }
      });

      const extension = imageTypes.get(req.file.mimetype);
      const objectPath = `${req.auth.tenantId}/${type}/${randomUUID()}.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from('business-media')
        .upload(objectPath, req.file.buffer, {
          contentType: req.file.mimetype,
          cacheControl: '31536000',
          upsert: false
        });

      if (uploadError) {
        console.error('[Business media upload]', uploadError.message);
        return res.status(502).json({ error: 'Image upload failed. Please try again.' });
      }

      const { data } = supabase.storage.from('business-media').getPublicUrl(objectPath);
      return res.status(201).json({ success: true, url: data.publicUrl, type });
    })
  );


  // Dedicated merchant UPI QR upload endpoint.
  const qrUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 2 * 1024 * 1024 },
    fileFilter(req, file, callback) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
        const error = new Error('UPI QR must be a JPEG, PNG or WebP image under 2 MB');
        error.status = 400;
        return callback(error);
      }
      callback(null, true);
    }
  });

  app.post(
    '/api/owner/profile/upi-qr',
    ...guard,
    (req, res, next) => {
      qrUpload.single('file')(req, res, error => {
        if (error) {
          return res.status(error.status || 400).json({
            error: error.message || 'UPI QR upload failed'
          });
        }
        next();
      });
    },
    asyncRoute(async (req, res) => {
      if (!req.file) {
        return res.status(400).json({ error: 'Please select your UPI QR image' });
      }

      const buffer = req.file.buffer;
      const mime = req.file.mimetype;

      const isPng = buffer.length >= 8 &&
        buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
      const isJpeg = buffer.length >= 3 &&
        buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
      const isWebp = buffer.length >= 12 &&
        buffer.toString('ascii', 0, 4) === 'RIFF' &&
        buffer.toString('ascii', 8, 12) === 'WEBP';

      if (
        (mime === 'image/png' && !isPng) ||
        (mime === 'image/jpeg' && !isJpeg) ||
        (mime === 'image/webp' && !isWebp)
      ) {
        return res.status(400).json({ error: 'The selected file is not a valid image' });
      }

      const supabaseUrl = process.env.SUPABASE_URL;
      const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

      if (!supabaseUrl || !serviceKey) {
        return res.status(503).json({ error: 'Image storage is not configured' });
      }

      const supabase = createClient(supabaseUrl, serviceKey, {
        auth: { persistSession: false, autoRefreshToken: false }
      });

      const extension = {
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp'
      }[mime];

      const objectPath = `${req.auth.tenantId}/upi-qr/${randomUUID()}.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from('business-media')
        .upload(objectPath, buffer, {
          contentType: mime,
          cacheControl: '31536000',
          upsert: false
        });

      if (uploadError) {
        console.error('[UPI QR upload]', uploadError.message);
        return res.status(502).json({ error: 'UPI QR upload failed. Please try again.' });
      }

      const { data } = supabase.storage
        .from('business-media')
        .getPublicUrl(objectPath);

      return res.status(201).json({
        success: true,
        url: data.publicUrl
      });
    })
  );

  app.get('/api/owner/profile', ...guard, asyncRoute(async (req, res) => {
    const tenantId = req.auth.tenantId;
    const userId = req.auth.sub;
    const [ownerResult, tenantResult, businessResult, publicResult, branchesResult, settingsResult] = await Promise.all([
      query(`SELECT u.id, u.name, u.email, u.role, u.created_at,
                    opd.avatar_url, opd.designation, opd.preferred_language
             FROM users u LEFT JOIN owner_profile_details opd
               ON opd.user_id=u.id AND opd.tenant_id=u.tenant_id
             WHERE u.id=$1 AND u.tenant_id=$2`, [userId, tenantId]),
      query(`SELECT id, name, slug, phone, address, logo_url FROM tenants WHERE id=$1`, [tenantId]),
      query(`SELECT business_type, industry, display_name, description, currency
             FROM business_profiles WHERE tenant_id=$1`, [tenantId]),
      query(`SELECT * FROM business_public_profiles WHERE tenant_id=$1`, [tenantId]),
      query(`SELECT id, name, phone, email, address, city, state, postal_code, active, is_default
             FROM business_branches WHERE tenant_id=$1 ORDER BY is_default DESC, name`, [tenantId]),
      query(`SELECT settings FROM shop_settings WHERE tenant_id=$1`, [tenantId])
    ]);
    if (!ownerResult.rowCount || !tenantResult.rowCount) return res.status(404).json({ error: 'Owner or business not found' });
    const owner = ownerResult.rows[0];
    const tenant = tenantResult.rows[0];
    const business = { ...(businessResult.rows[0] || {}), ...(publicResult.rows[0] || {}) };
    const hours = business.business_hours || emptyHours();
    const storedAccountType = settingsResult.rows[0]?.settings?.accountType;
    const accountType = storedAccountType === 'individual_professional'
      ? 'individual_professional'
      : 'business';

    res.json({
      owner, tenant, business, hours, branches: branchesResult.rows, accountType,
      completion: completion({
        owner, tenant, business: { ...business, logo_url: tenant.logo_url },
        hours, accountType
      })
    });
  }));

  app.put('/api/owner/profile', ...guard, asyncRoute(async (req, res) => {
    const tenantId = req.auth.tenantId;
    const userId = req.auth.sub;
    const body = req.body || {};
    const ownerName = text(body.owner?.name, 120);
    const ownerPhone = text(body.tenant?.phone, 30);
    const businessName = text(body.tenant?.name || body.business?.display_name, 180);
    const publicEmail = text(body.business?.business_email, 180).toLowerCase();
    const year = body.business?.established_year ? Number(body.business.established_year) : null;
    if (!ownerName || !businessName) return res.status(400).json({ error: 'Owner name and business name are required' });
    if (!validEmail(publicEmail)) return res.status(400).json({ error: 'Enter a valid public business email' });
    if (year && (!Number.isInteger(year) || year < 1800 || year > new Date().getFullYear())) {
      return res.status(400).json({ error: 'Established year is invalid' });
    }
    const gstin = text(body.business?.gstin, 15).toUpperCase();
    if (gstin && !/^[0-9A-Z]{15}$/.test(gstin)) {
      return res.status(400).json({ error: 'GSTIN must contain exactly 15 letters or numbers' });
    }
    const urlFields = ['website_url', 'maps_url', 'instagram_url', 'facebook_url', 'youtube_url', 'linkedin_url', 'x_url'];
    const urls = {};
    for (const field of urlFields) {
      const value = text(body.business?.[field], 1000);
      if (value && !validUrl(value)) return res.status(400).json({ error: `Enter a valid URL for ${field.replace('_url', '')}` });
      urls[field] = validUrl(value);
    }
    const hours = normalizeHours(body.hours);
    const gallery = Array.isArray(body.business?.gallery)
      ? body.business.gallery.slice(0, 20).map(item => validUrl(item)).filter(Boolean)
      : [];
    if (Array.isArray(body.business?.gallery) && gallery.length !== body.business.gallery.filter(Boolean).length) {
      return res.status(400).json({ error: 'Gallery entries must be valid HTTP or HTTPS image URLs' });
    }

    await transaction(async client => {
      await client.query(`UPDATE users SET name=$1 WHERE id=$2 AND tenant_id=$3`, [ownerName, userId, tenantId]);
      await client.query(`UPDATE tenants SET name=$1, phone=$2, address=$3, logo_url=COALESCE($4, logo_url) WHERE id=$5`,
        [businessName, ownerPhone || null, text(body.tenant?.address, 1000) || null,
         validUrl(body.business?.logo_url), tenantId]);
      await client.query(`UPDATE shop_settings
        SET settings = COALESCE(settings, '{}'::jsonb) ||
          jsonb_build_object('shopName',$1::text,'phone',$2::text,'whatsapp',$3::text,'address',$4::text)
        WHERE tenant_id=$5`,
        [businessName, ownerPhone, text(body.business?.whatsapp_number, 30), text(body.tenant?.address, 1000), tenantId]);
      await client.query(`INSERT INTO owner_profile_details (user_id, tenant_id, avatar_url, designation, preferred_language, updated_at)
        VALUES ($1,$2,$3,$4,$5,NOW())
        ON CONFLICT (user_id) DO UPDATE SET avatar_url=EXCLUDED.avatar_url,
          designation=EXCLUDED.designation, preferred_language=EXCLUDED.preferred_language, updated_at=NOW()`,
        [userId, tenantId, validUrl(body.owner?.avatar_url), text(body.owner?.designation, 120),
         text(body.owner?.preferred_language, 40) || 'English']);
      await client.query(`INSERT INTO business_profiles (tenant_id, display_name, description, currency)
        VALUES ($1,$2,$3,$4)
        ON CONFLICT (tenant_id) DO UPDATE SET display_name=EXCLUDED.display_name,
          description=EXCLUDED.description, currency=EXCLUDED.currency, updated_at=NOW()`,
        [tenantId, businessName, text(body.business?.description, 4000),
         /^[A-Z]{3}$/.test(text(body.business?.currency, 3)) ? text(body.business.currency, 3) : 'INR']);
      await client.query(`INSERT INTO business_public_profiles
        (tenant_id, cover_url, website_url, business_email, whatsapp_number, gstin, registration_number,
         established_year, locality, city, state, country, postal_code, maps_url,
         instagram_url, facebook_url, youtube_url, linkedin_url, x_url, business_hours, gallery,
         profile_visibility, updated_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20::jsonb,$21::jsonb,$22,NOW())
        ON CONFLICT (tenant_id) DO UPDATE SET cover_url=EXCLUDED.cover_url, website_url=EXCLUDED.website_url,
         business_email=EXCLUDED.business_email, whatsapp_number=EXCLUDED.whatsapp_number, gstin=EXCLUDED.gstin,
         registration_number=EXCLUDED.registration_number, established_year=EXCLUDED.established_year,
         locality=EXCLUDED.locality, city=EXCLUDED.city, state=EXCLUDED.state, country=EXCLUDED.country,
         postal_code=EXCLUDED.postal_code, maps_url=EXCLUDED.maps_url, instagram_url=EXCLUDED.instagram_url,
         facebook_url=EXCLUDED.facebook_url, youtube_url=EXCLUDED.youtube_url, linkedin_url=EXCLUDED.linkedin_url,
         x_url=EXCLUDED.x_url, business_hours=EXCLUDED.business_hours, gallery=EXCLUDED.gallery,
         profile_visibility=EXCLUDED.profile_visibility, updated_at=NOW()`,
        [tenantId, validUrl(body.business?.cover_url), urls.website_url, publicEmail || null,
         text(body.business?.whatsapp_number, 30), gstin || null,
         text(body.business?.registration_number, 100) || null, year,
         text(body.business?.locality, 160) || null, text(body.business?.city, 100) || null,
         text(body.business?.state, 100) || null, text(body.business?.country, 100) || 'India',
         text(body.business?.postal_code, 20) || null, urls.maps_url, urls.instagram_url,
         urls.facebook_url, urls.youtube_url, urls.linkedin_url, urls.x_url,
         JSON.stringify(hours), JSON.stringify(gallery), body.business?.profile_visibility !== false]);
    });
    res.json({ success: true, message: 'Profile saved successfully' });
  }));
  app.post('/api/owner/change-password', ...guard, asyncRoute(async (req, res) => {
    const currentPassword = req.body?.currentPassword;
    const newPassword = req.body?.newPassword;
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' ||
        newPassword.length < 10 || newPassword.length > 100) {
      return res.status(400).json({ error: 'Enter your current password and a new password of 10–100 characters' });
    }
    const result = await query(
      'SELECT password_hash FROM users WHERE id=$1 AND tenant_id=$2',
      [req.auth.sub, req.auth.tenantId]
    );
    if (!result.rowCount || !(await bcrypt.compare(currentPassword, result.rows[0].password_hash))) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }
    const passwordHash = await bcrypt.hash(newPassword, 12);
    await query(
      'UPDATE users SET password_hash=$1 WHERE id=$2 AND tenant_id=$3',
      [passwordHash, req.auth.sub, req.auth.tenantId]
    );
    res.json({ success: true, message: 'Password updated successfully' });
  }));

}

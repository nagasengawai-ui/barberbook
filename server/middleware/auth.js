import jwt from 'jsonwebtoken';
import { JWT_EXPIRES_IN, JWT_SECRET } from '../config/env.js';
import { query } from '../db/index.js';
import { checkSubscription } from '../services/subscriptionService.js';

export function makeToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      tenantId: user.tenant_id,
      role: user.role
    },
    JWT_SECRET,
    {
      algorithm: 'HS256',
      expiresIn: JWT_EXPIRES_IN,
      issuer: 'barberbook',
      audience: 'barberbook-users'
    }
  );
}

export function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  try {
    req.auth = jwt.verify(token, JWT_SECRET, {
      algorithms: ['HS256'],
      issuer: 'barberbook',
      audience: 'barberbook-users'
    });
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired session' });
  }
}

export function requireTenant(req, res, next) {
  if (!req.auth?.tenantId) {
    return res.status(403).json({ error: 'Shop account required' });
  }
  next();
}

export function requireOwner(req, res, next) {
  if (!['owner', 'manager'].includes(req.auth?.role)) {
    return res.status(403).json({ error: 'Owner permission required' });
  }
  next();
}

export function requirePlatformAdmin(req, res, next) {
  if (req.auth?.role !== 'platform_admin' || req.auth?.tenantId) {
    return res.status(403).json({
      error: 'Platform administrator permission required'
    });
  }
  next();
}

export async function checkTenant(req, res, next) {
  try {
    const result = await query(
      `SELECT id, name, slug, status
       FROM tenants WHERE id = $1`,
      [req.auth.tenantId]
    );

    if (!result.rowCount || result.rows[0].status !== 'active') {
      return res.status(403).json({
        error: 'Shop is inactive or suspended'
      });
    }

    req.tenant = result.rows[0];
    next();
  } catch (error) {
    next(error);
  }
}

export async function requireActiveSubscription(req, res, next) {
  try {
    const subscription = await checkSubscription(req.auth.tenantId);

    if (!subscription.active) {
      return res.status(402).json({
        error: 'Subscription required',
        subscription
      });
    }

    req.subscription = subscription;
    next();
  } catch (error) {
    next(error);
  }
}

export const tenantOwnerGuard = [
  authenticate,
  requireTenant,
  checkTenant,
  requireOwner,
  requireActiveSubscription
];

export const tenantMemberGuard = [
  authenticate,
  requireTenant,
  checkTenant,
  requireActiveSubscription
];

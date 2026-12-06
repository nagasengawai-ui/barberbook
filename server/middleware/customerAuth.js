import jwt from 'jsonwebtoken';
import { JWT_EXPIRES_IN, JWT_SECRET } from '../config/env.js';
import { query } from '../db/index.js';

export function makeCustomerToken(customer) {
  return jwt.sign(
    {
      sub: customer.id,
      role: 'marketplace_customer',
      tokenType: 'marketplace_customer'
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

export async function authenticateCustomer(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ')
    ? header.slice(7)
    : null;

  if (!token) {
    return res.status(401).json({
      error: 'Customer authentication required'
    });
  }

  let payload;

  try {
    payload = jwt.verify(token, JWT_SECRET, {
      algorithms: ['HS256'],
      issuer: 'barberbook',
      audience: 'barberbook-users'
    });
  } catch {
    return res.status(401).json({
      error: 'Invalid or expired customer session'
    });
  }

  if (
    payload.tokenType !== 'marketplace_customer' ||
    payload.role !== 'marketplace_customer' ||
    !payload.sub
  ) {
    return res.status(403).json({
      error: 'Customer account required'
    });
  }

  try {
    const result = await query(
      `SELECT id, name, email, phone, active
       FROM marketplace_customers
       WHERE id = $1`,
      [payload.sub]
    );

    if (!result.rowCount || !result.rows[0].active) {
      return res.status(401).json({
        error: 'Customer account unavailable'
      });
    }

    req.customer = result.rows[0];
    next();
  } catch (error) {
    next(error);
  }
}


export function optionalAuthenticateCustomer(req, res, next) {
  const header = req.headers.authorization || '';

  if (!header) {
    return next();
  }

  return authenticateCustomer(req, res, next);
}

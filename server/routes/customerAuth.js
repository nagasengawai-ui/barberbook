import bcrypt from 'bcryptjs';
import { query } from '../db/index.js';
import { asyncRoute, httpError } from '../middleware/asyncRoute.js';
import {
  authenticateCustomer,
  makeCustomerToken
} from '../middleware/customerAuth.js';
import { loginLimiter } from '../middleware/rateLimiters.js';
import { validEmail, validPhone } from '../utils/validation.js';

export function registerCustomerAuthRoutes(app) {
  app.post(
    '/api/customer/auth/register',
    loginLimiter,
    asyncRoute(async (req, res) => {
      const name = String(req.body?.name || '').trim();
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = req.body?.password;
      const phone = String(req.body?.phone || '').trim();

      if (
        name.length < 2 ||
        name.length > 120 ||
        !validEmail(email) ||
        typeof password !== 'string' ||
        password.length < 10 ||
        password.length > 100 ||
        (phone && !validPhone(phone))
      ) {
        return res.status(400).json({
          error: 'Enter a valid name, email, optional phone and password of 10-100 characters.'
        });
      }

      const passwordHash = await bcrypt.hash(password, 12);

      let result;

      try {
        result = await query(
          `INSERT INTO marketplace_customers
            (name, email, password_hash, phone)
           VALUES ($1, $2, $3, $4)
           RETURNING id, name, email, phone, active, created_at`,
          [name, email, passwordHash, phone || null]
        );
      } catch (error) {
        if (error.code === '23505') {
          throw httpError(409, 'This customer email is already registered.');
        }
        throw error;
      }

      const customer = result.rows[0];

      return res.status(201).json({
        message: 'Customer account created successfully.',
        token: makeCustomerToken(customer),
        customer
      });
    })
  );

  app.post(
    '/api/customer/auth/login',
    loginLimiter,
    asyncRoute(async (req, res) => {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = req.body?.password;

      if (!validEmail(email) || typeof password !== 'string') {
        return res.status(400).json({
          error: 'Valid email and password required.'
        });
      }

      const result = await query(
        `SELECT id, name, email, phone, password_hash, active
         FROM marketplace_customers
         WHERE LOWER(email) = $1
         LIMIT 1`,
        [email]
      );

      if (!result.rowCount) {
        return res.status(401).json({
          error: 'Invalid email or password.'
        });
      }

      const customer = result.rows[0];
      const matches = await bcrypt.compare(
        password,
        customer.password_hash
      );

      if (!matches || !customer.active) {
        return res.status(401).json({
          error: 'Invalid email or password.'
        });
      }

      const { password_hash, ...safeCustomer } = customer;

      return res.json({
        message: 'Customer login successful.',
        token: makeCustomerToken(customer),
        customer: safeCustomer
      });
    })
  );

  app.get(
    '/api/customer/auth/me',
    authenticateCustomer,
    asyncRoute(async (req, res) => {
      const { id, name, email, phone, active } = req.customer;

      return res.json({
        customer: { id, name, email, phone, active }
      });
    })
  );
}

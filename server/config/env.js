import 'dotenv/config';

export const PORT = Number(process.env.PORT || 4000);
export const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must contain at least 32 characters');
}

export const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1d';

export const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:5173')
  .split(',')
  .map(value => value.trim())
  .filter(Boolean);

export const frontendOrigin = (allowedOrigins[0] || 'http://localhost:5173').replace(/\/+$/, '');

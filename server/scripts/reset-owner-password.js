
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { query, closeDatabase } from '../db/index.js';

async function resetOwnerPassword() {
  const email = process.env.OWNER_RESET_EMAIL?.trim().toLowerCase();
  const password = process.env.OWNER_RESET_PASSWORD;

  if (!email || !password || password.length < 14) {
    throw new Error('Owner email and a password of at least 14 characters are required.');
  }

  const existing = await query(
    `SELECT id, email, role, tenant_id
     FROM users
     WHERE email = $1
     LIMIT 1`,
    [email]
  );

  if (!existing.rowCount) {
    throw new Error('No account found with this email.');
  }

  const user = existing.rows[0];

  if (!['owner', 'manager'].includes(user.role) || !user.tenant_id) {
    throw new Error('This email does not belong to a shop owner or manager.');
  }

  const passwordHash = await bcrypt.hash(password, 12);

  await query(
    `UPDATE users
     SET password_hash = $1
     WHERE id = $2`,
    [passwordHash, user.id]
  );

  console.log('Owner password reset successfully.');
  console.log('Account:', user.email);
  console.log('Role:', user.role);
}

try {
  await resetOwnerPassword();
} catch (error) {
  console.error('Password reset failed:', error.message);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}

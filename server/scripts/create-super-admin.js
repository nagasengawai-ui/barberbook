
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { query, closeDatabase } from '../db/index.js';

async function createSuperAdmin() {
  const email = process.env.SUPER_ADMIN_EMAIL?.toLowerCase().trim();
  const password = process.env.SUPER_ADMIN_PASSWORD;
  const name = process.env.SUPER_ADMIN_NAME || 'Kasturag Tech Admin';

  if (!email || !password || password.length < 14) {
    throw new Error(
      'Set SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD (minimum 14 characters) in .env'
    );
  }

  const existing = await query(
    'SELECT id FROM users WHERE email = $1',
    [email]
  );

  if (existing.rowCount) {
    throw new Error(
      'This email already exists. Use a new email for the initial Super Admin account.'
    );
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const result = await query(
    `INSERT INTO users
      (tenant_id, name, email, password_hash, role, active)
     VALUES (NULL, $1, $2, $3, 'platform_admin', TRUE)
     RETURNING id, name, email, role`,
    [name, email, passwordHash]
  );

  console.log('Super Admin created successfully:');
  console.log(result.rows[0]);
}

try {
  await createSuperAdmin();
} catch (error) {
  console.error('Super Admin setup failed:', error.message);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}

import 'dotenv/config';
import { query, closeDatabase } from '../index.js';

const statements = [
`CREATE TABLE IF NOT EXISTS business_workspace_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  record_type VARCHAR(50) NOT NULL,
  title VARCHAR(180) NOT NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'open',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by UUID NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT business_workspace_records_type_check
  CHECK (record_type IN (
    'patient','consultation','prescription',
    'fitness_member','workout_plan','class_session',
    'student','course_batch','assessment',
    'professional_client','project','deliverable',
    'repair_job','job_part','warranty',
    'pet_profile','intake_form','virtual_meeting','custom'
  ))
)`,
`CREATE INDEX IF NOT EXISTS
idx_workspace_records_tenant_type_updated
ON business_workspace_records(tenant_id, record_type, updated_at DESC)`,
`CREATE INDEX IF NOT EXISTS
idx_workspace_records_payload_gin
ON business_workspace_records USING GIN(payload)`
];

let failed = false;

try {
  for (let i = 0; i < statements.length; i++) {
    await query(statements[i]);
    console.log(`Migration statement ${i + 1}/${statements.length}: PASS`);
  }

  console.log('BUSINESS WORKSPACE MIGRATION: PASS');
} catch (error) {
  failed = true;
  console.error('Migration failed:', error.message);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}

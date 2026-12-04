import { query, closeDatabase } from '../db/index.js';

async function runAudit() {
  try {
    console.log('\n===== 1. CURRENT DATABASE ROLE =====');

    const role = await query(`
      SELECT
        current_user AS current_role,
        session_user AS session_role,
        current_setting('row_security') AS row_security_setting
    `);
    console.table(role.rows);

    console.log('\n===== 2. DATABASE ROLE PRIVILEGES =====');

    const roles = await query(`
      SELECT
        rolname,
        rolsuper,
        rolbypassrls,
        rolcanlogin
      FROM pg_roles
      WHERE rolname IN (current_user, session_user)
      ORDER BY rolname
    `);
    console.table(roles.rows);

    console.log('\n===== 3. TABLES WITH TENANT_ID =====');

    const tables = await query(`
      SELECT
        c.table_schema,
        c.table_name,
        cls.relrowsecurity AS rls_enabled,
        cls.relforcerowsecurity AS force_rls
      FROM information_schema.columns c
      JOIN pg_namespace ns
        ON ns.nspname = c.table_schema
      JOIN pg_class cls
        ON cls.relnamespace = ns.oid
       AND cls.relname = c.table_name
      WHERE c.column_name = 'tenant_id'
        AND c.table_schema NOT IN ('pg_catalog', 'information_schema')
        AND cls.relkind IN ('r', 'p')
      GROUP BY
        c.table_schema,
        c.table_name,
        cls.relrowsecurity,
        cls.relforcerowsecurity
      ORDER BY c.table_schema, c.table_name
    `);

    console.table(tables.rows);

    console.log('\n===== 4. EXISTING RLS POLICIES =====');

    const policies = await query(`
      SELECT
        schemaname,
        tablename,
        policyname,
        permissive,
        roles,
        cmd,
        qual,
        with_check
      FROM pg_policies
      WHERE schemaname NOT IN ('pg_catalog', 'information_schema')
      ORDER BY schemaname, tablename, policyname
    `);

    console.table(policies.rows);

    console.log('\n===== 5. TENANT TABLE SECURITY SUMMARY =====');

    const total = tables.rows.length;
    const enabled = tables.rows.filter(t => t.rls_enabled).length;
    const forced = tables.rows.filter(t => t.force_rls).length;
    const disabled = total - enabled;

    console.log({
      tenantTables: total,
      rlsEnabled: enabled,
      rlsDisabled: disabled,
      forceRlsEnabled: forced,
      policyCount: policies.rows.length
    });

    console.log('\nREAD-ONLY SECURITY AUDIT COMPLETED.');
  } catch (error) {
    console.error('\nAUDIT FAILED:', error.message);
    process.exitCode = 1;
  } finally {
    await closeDatabase();
  }
}

await runAudit();

import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'

/**
 * Minimal stand-in for the parts of Supabase the migrations depend on:
 * the anon/authenticated roles, auth.users and auth.uid() (which reads the
 * JWT claims exactly like Supabase does). Storage is Supabase-specific and
 * is not loaded here.
 */
const SUPABASE_STUB = `
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  raw_user_meta_data jsonb not null default '{}'::jsonb
);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid
$$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
grant usage on schema public to anon, authenticated;
`

const MIGRATIONS_DIR = join(import.meta.dirname, '..', '..', 'supabase', 'migrations')

export async function createDb(): Promise<PGlite> {
  const db = new PGlite()
  await db.exec(SUPABASE_STUB)
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql') && !f.includes('storage'))
    .sort()
  for (const f of files) {
    try {
      await db.exec(readFileSync(join(MIGRATIONS_DIR, f), 'utf8'))
    } catch (e) {
      throw new Error(`Migration ${f} failed: ${(e as Error).message}`, { cause: e })
    }
  }
  return db
}

/** Create an auth user as the Supabase auth service would (superuser context). */
export async function createAuthUser(db: PGlite, email: string): Promise<string> {
  await db.exec('reset role')
  const r = await db.query<{ id: string }>('insert into auth.users (email) values ($1) returning id', [email])
  return r.rows[0].id
}

/** Switch the session to "authenticated" with the given user id, like a request with a JWT. */
export async function actAs(db: PGlite, userId: string | null) {
  await db.exec('reset role')
  await db.query(`select set_config('request.jwt.claims', $1, false)`, [userId ? JSON.stringify({ sub: userId, role: 'authenticated' }) : ''])
  await db.exec(userId ? 'set role authenticated' : 'set role anon')
}

export async function asSuper(db: PGlite) {
  await db.exec('reset role')
}

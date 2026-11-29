// Shared PGlite (Postgres in WASM) setup for database tests — no Docker.
// Stands in for the parts of Supabase the migrations use: auth.users,
// auth.uid(), the anon/authenticated roles and the storage schema.

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const root = join(__dirname, "..");

const SUPABASE_STUB = `
  create schema auth;
  create table auth.users (
    id uuid primary key,
    instance_id uuid,
    aud text,
    role text,
    email text,
    encrypted_password text,
    email_confirmed_at timestamptz,
    raw_app_meta_data jsonb not null default '{}',
    raw_user_meta_data jsonb not null default '{}',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    confirmation_token text,
    recovery_token text,
    email_change_token_new text,
    email_change text
  );
  -- Like Supabase: the signed-in user's id comes from the request's JWT.
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;

  do $$ begin
    create role anon nologin;
    create role authenticated nologin;
  exception when duplicate_object then null;
  end $$;
  grant usage on schema auth to anon, authenticated;

  create schema storage;
  create table storage.buckets (
    id text primary key,
    name text not null,
    public boolean not null default false,
    file_size_limit bigint,
    allowed_mime_types text[]
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets (id),
    name text not null
  );
  alter table storage.objects enable row level security;
  -- "a/b/c.png" → {a,b}
  create function storage.foldername(name text) returns text[] language sql immutable as $$
    select (string_to_array(name, '/'))[1:greatest(array_length(string_to_array(name, '/'), 1) - 1, 0)]
  $$;
  grant usage on schema storage to anon, authenticated;
  grant select, insert, delete on storage.objects to authenticated;
`;

export type Envelope<T = Record<string, unknown>> = {
  status: number;
  body: { data?: T; error?: { code: string; message: string } };
};

/**
 * A fresh database with every migration applied, optionally with the demo
 * designers (`seed`) and the demo companies and roles (`roles`).
 */
export async function createDb({ seed = false, roles = false }: { seed?: boolean; roles?: boolean } = {}) {
  const db = new PGlite();
  await db.exec(SUPABASE_STUB);
  const migrations = join(root, "migrations");
  for (const file of readdirSync(migrations).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(join(migrations, file), "utf8"));
  }
  if (seed) {
    await db.exec(readFileSync(join(root, "seed", "demo_accounts.sql"), "utf8"));
  }
  if (roles) {
    await db.exec(readFileSync(join(root, "seed", "demo_roles.sql"), "utf8"));
  }
  return db;
}

export function apiCaller(db: PGlite) {
  return async function call<T = Record<string, unknown>>(
    fn: string,
    ...args: unknown[]
  ): Promise<Envelope<T>> {
    const params = args.map((_, i) => `$${i + 1}`).join(", ");
    const res = await db.query<{ r: Envelope<T> }>(`select api.${fn}(${params}) as r`, args);
    return res.rows[0].r;
  };
}

export async function addUser(db: PGlite, id: string, email: string, displayName?: string) {
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [
    id,
    email,
    displayName ? { display_name: displayName } : {},
  ]);
}

/** Run statements as a signed-in Supabase user (role authenticated + JWT sub). */
export async function asUser<T>(db: PGlite, userId: string, fn: () => Promise<T>): Promise<T> {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${userId}', false);`);
  try {
    return await fn();
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
  }
}

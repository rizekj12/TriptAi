// An in-memory Postgres (PGlite) with every migration in supabase/migrations applied, for
// testing row-level security and grants without Docker or the live project (issue #130).
//
// Supabase's own pieces the migrations rely on are stubbed: the anon/authenticated/service_role
// roles, auth.users and auth.uid() (which reads the user id set by `actAs`), and a minimal
// storage schema. Extensions and the realtime publication are skipped.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const MIGRATIONS = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "migrations");

const SUPABASE_STUBS = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth; create schema extensions; create schema storage;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create function extensions.uuid_generate_v4() returns uuid language sql as $$ select gen_random_uuid() $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as $$
    select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  grant usage on schema auth, storage, extensions to anon, authenticated;
  grant all on storage.objects to anon, authenticated;
`;

export async function localDatabase() {
  const db = new PGlite();
  await db.exec(SUPABASE_STUBS);
  const files = fs.readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort();
  for (const file of files) {
    const sql = fs
      .readFileSync(path.join(MIGRATIONS, file), "utf8")
      .replace(/^(CREATE EXTENSION|COMMENT ON EXTENSION|ALTER PUBLICATION).*$/gim, "");
    try {
      await db.exec(sql);
    } catch (err) {
      throw new Error(`${file}: ${err.message}`);
    }
  }
  // The baseline dump turns these off for the session
  await db.exec(`set row_security = on; select set_config('search_path', 'public', false);`);
  return db;
}

// Runs `fn` as a browser request: role "anon" (signed out) or "authenticated" with `userId`.
// Everything runs in a transaction that is rolled back, so each check starts from the seed.
export async function actAs(db, { role, userId = "" }, fn) {
  await db.exec(`begin; select set_config('request.jwt.claim.sub', '${userId}', true); set local role ${role};`);
  try {
    return await fn();
  } finally {
    await db.exec("rollback");
  }
}

// The outcome of one statement: "denied" (no privilege, or blocked by a policy), or the number
// of rows it read or changed. Any other error is thrown, so a check can't pass by accident
// (e.g. a NOT NULL violation). Call it inside actAs: a savepoint keeps one denial from
// aborting the rest of the transaction.
export async function attempt(db, sql) {
  await db.exec("savepoint attempt");
  try {
    const result = await db.query(sql);
    return result.rows.length || result.affectedRows || 0;
  } catch (err) {
    await db.exec("rollback to savepoint attempt");
    if (err.code === "42501") return "denied"; // insufficient_privilege, which RLS also raises
    throw err;
  }
}

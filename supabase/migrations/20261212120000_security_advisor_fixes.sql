-- Fixes from Supabase's security advisor (`npx supabase db advisors --linked --type security`)
-- during the RLS audit (issue #130).

-- 1. A second "create a profile row on sign-up" trigger existed only on the live database
--    (made by hand before 20261130120000_profile_row_per_user.sql did the same thing). Its
--    function was SECURITY DEFINER and callable by anyone through /rest/v1/rpc/handle_new_user.
--    Trigger functions can't do anything when called that way, but it doesn't belong there.
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user();

-- 2. A fixed search_path, so the function can't be pointed at look-alike objects. It only
--    uses built-ins, which are always found.
alter function public.trips_before_write() set search_path = '';
-- It's a trigger function: nobody needs to call it
revoke all on function public.trips_before_write() from public, anon, authenticated;

-- 3. The app reads data through the REST API only. GraphQL let any visitor list the names of
--    tables and columns (never their rows, which RLS still protects); now it's closed to them.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'graphql_public') then
    revoke usage on schema graphql_public from anon, authenticated;
  end if;
  if exists (select 1 from pg_namespace where nspname = 'graphql') then
    revoke usage on schema graphql from anon, authenticated;
  end if;
end $$;

-- 4. New functions start with no browser access, like new tables
--    (20261201120000_tighten_browser_grants.sql). A function the browser should call through
--    /rest/v1/rpc must be granted in its own migration.
alter default privileges for role postgres in schema public revoke execute on functions from public, anon, authenticated;

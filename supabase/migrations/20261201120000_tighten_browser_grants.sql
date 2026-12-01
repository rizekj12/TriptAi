-- Tighter table privileges for the browser roles (issue #130, RLS audit before the beta).
--
-- The audit found no way for one user to read or change another user's rows: every table has
-- row-level security, and its policies only ever match the signed-in user's own rows (or none).
-- But the baseline still granted `anon` and `authenticated` ALL privileges on most tables, so
-- RLS was the only thing in the way. This takes the grants down to what the app actually uses,
-- so a policy added by mistake later, or RLS switched off on a table, can't open it up.
--
-- What uses the browser roles:
--   * the browser (src/utils/*.js), always signed in, so `authenticated`
--   * the server's supabaseAsUser client (server/index.js), also `authenticated`: it reads and
--     writes the user's own trips and trip_food_spots, and reads their profile
-- Nothing uses `anon` for data: guests see shared trips through the server.
-- Everything else goes through the server's service-role client, which isn't affected.

-- Signed-out visitors: nothing
revoke all on table
  public.trips, public.profiles, public.saved_travelers, public.notifications,
  public.trip_members, public.trip_food_spots, public.trip_invites,
  public.generation_jobs, public.trip_generations
from anon;

-- Server-only tables (RLS on, no policies): no browser access at all, like travel_documents
revoke all on table public.trip_invites, public.generation_jobs, public.trip_generations from authenticated;
revoke all on sequence public.trip_generations_id_seq from anon, authenticated;

-- Signed-in users, per table: exactly what the app does (RLS still limits it to their rows)
revoke all on table
  public.trips, public.profiles, public.saved_travelers, public.notifications,
  public.trip_members, public.trip_food_spots
from authenticated;

grant select, insert, update, delete on table public.trips to authenticated;
-- profile page: read, and upsert (insert + update)
grant select, insert, update on table public.profiles to authenticated;
-- Saved travelers: only the server sets linked_user_id (20261019120000_saved_traveler_accounts.sql)
grant select, delete on table public.saved_travelers to authenticated;
grant insert (owner_id, name, email, relation) on table public.saved_travelers to authenticated;
grant update (owner_id, name, email, relation) on table public.saved_travelers to authenticated;
-- The server creates notifications; the user can only mark theirs read
grant select on table public.notifications to authenticated;
grant update (read_at) on table public.notifications to authenticated;
-- The dashboard lists the trips you've joined; joining, approving and roles go through the server
grant select on table public.trip_members to authenticated;
-- Food spots are saved by the server acting as the trip's owner
grant select, insert, update on table public.trip_food_spots to authenticated;

-- New tables start with no browser access: grant what a feature needs in its own migration.
-- (Supabase's default gives anon and authenticated ALL on every new table.)
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;

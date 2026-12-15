-- Comments on itinerary stops (and food spots). Anyone signed in on the trip (the organizer
-- and approved crew) can comment; the author or the organizer can delete one. Like trip_votes,
-- `target_key` is a stop's spot key, or "<city>|<food spot name>" for a food spot.
--
-- Server-only (server/collaboration.js checks who is on the trip), so no browser access.
create table if not exists public.trip_comments (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  target text not null check (target in ('stop', 'food')),
  target_key text not null check (char_length(target_key) between 1 and 300),
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index if not exists trip_comments_trip_id_idx on public.trip_comments (trip_id, created_at);

alter table public.trip_comments enable row level security;
revoke all on table public.trip_comments from anon, authenticated;

-- Like the other server-only tables (20261215145224_server_only_tables.sql)
create policy "Server only: no browser access" on public.trip_comments
  as restrictive for all to anon, authenticated using (false) with check (false);

-- A log of Claude calls other than new itineraries (issue #132): re-planning a day, more food
-- spots, refreshing events. The server counts a user's rows from the last 24 hours to enforce
-- a daily allowance (server/limits.js, dailyAi); new itineraries keep their own cap in
-- trip_generations. Server only: no browser access.
create table if not exists public.ai_calls (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('regenerate_day', 'food_spots', 'events')),
  trip_id text,
  created_at timestamptz not null default now()
);
create index if not exists ai_calls_user_created_idx on public.ai_calls (user_id, created_at);

alter table public.ai_calls enable row level security;
revoke all on table public.ai_calls from anon, authenticated;

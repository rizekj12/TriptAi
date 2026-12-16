-- The AI trip-planning chat (issue #113). Server only: no browser access.
--
-- intake_chats: one per trip being planned. The transcript (for the trip's generation log)
-- and the counts the server enforces: typed messages answered, off-topic messages in a row,
-- tokens used.
-- intake_turns: one row per typed message the AI answered, for the daily allowance per
-- account (server/intakeChat.js).
create table if not exists public.intake_chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  trip_id text,
  transcript jsonb not null default '[]'::jsonb,
  user_turns integer not null default 0,
  off_topic_streak integer not null default 0,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists intake_chats_user_idx on public.intake_chats (user_id, created_at);

create table if not exists public.intake_turns (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  chat_id uuid references public.intake_chats (id) on delete set null,
  tokens integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists intake_turns_user_created_idx on public.intake_turns (user_id, created_at);

alter table public.intake_chats enable row level security;
alter table public.intake_turns enable row level security;
revoke all on table public.intake_chats from anon, authenticated;
revoke all on table public.intake_turns from anon, authenticated;
create policy "Server only: no browser access" on public.intake_chats as restrictive for all to anon, authenticated using (false) with check (false);
create policy "Server only: no browser access" on public.intake_turns as restrictive for all to anon, authenticated using (false) with check (false);

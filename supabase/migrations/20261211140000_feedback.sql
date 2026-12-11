-- Feedback from testers (issue #138): a bug, an idea or anything else, sent from the app's
-- "Send feedback" form. Read it in Supabase > Table Editor > feedback, newest first.
--
-- The browser inserts directly, only as itself; nobody can read feedback from the browser,
-- not even their own (they don't need to).
create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null default 'other' check (kind in ('bug', 'idea', 'other')),
  message text not null check (char_length(btrim(message)) between 1 and 2000),
  page text check (char_length(page) <= 300),
  user_agent text check (char_length(user_agent) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists feedback_created_at_idx on public.feedback (created_at desc);

alter table public.feedback enable row level security;
revoke all on table public.feedback from anon, authenticated;
grant insert (user_id, kind, message, page, user_agent) on table public.feedback to authenticated;

drop policy if exists "Users send feedback as themselves" on public.feedback;
create policy "Users send feedback as themselves" on public.feedback
  for insert to authenticated
  with check (user_id = (select auth.uid()));

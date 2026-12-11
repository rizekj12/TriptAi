-- Invite-only sign-up for the closed beta (issue #136).
--
-- A new account is only created for an email on beta_allowlist, or for someone the organizer
-- of a trip has already approved into its crew (an approved trip_members row with that email,
-- e.g. a guest who joined by invite link and now wants an account). The check runs in the
-- database, before the auth.users row is written, so it covers every way in: email and
-- password, Google, and direct calls to the Supabase Auth API. Existing accounts aren't
-- affected, and guests can still join a trip by invite link without an account.
--
-- Manage the list in Supabase > Table Editor > beta_allowlist, or with SQL:
--   insert into public.beta_allowlist (email, note) values ('friend@gmail.com', 'Sam');
-- That includes accounts made from the dashboard (Authentication > Add user).
-- To open sign-up to everyone after the beta:
--   insert into public.beta_allowlist (email, note) values ('*', 'Sign-up open to everyone');

create table if not exists public.beta_allowlist (
  email text primary key check (email = lower(btrim(email)) and char_length(email) <= 320),
  note text check (char_length(note) <= 200),
  added_at timestamptz not null default now()
);

-- Only the database (and the dashboard) reads it
alter table public.beta_allowlist enable row level security;
revoke all on table public.beta_allowlist from anon, authenticated;

create or replace function public.enforce_beta_allowlist()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  signup_email text := lower(btrim(coalesce(new.email, '')));
begin
  if exists (select 1 from public.beta_allowlist where email in ('*', signup_email))
     or (signup_email <> '' and exists (
       select 1 from public.trip_members
       where lower(btrim(email)) = signup_email and status = 'approved'
     )) then
    return new;
  end if;
  -- Supabase Auth reports this as "Database error saving new user"; the sign-in screen
  -- turns that into a private-beta message (src/components/auth/AuthScreen.jsx)
  raise exception 'TriptAi is in private beta: % is not on the invite list', signup_email
    using errcode = 'P0001';
end;
$$;

revoke all on function public.enforce_beta_allowlist() from public, anon, authenticated;

drop trigger if exists enforce_beta_allowlist on auth.users;
create trigger enforce_beta_allowlist
  before insert on auth.users
  for each row execute function public.enforce_beta_allowlist();

-- Every account gets a profiles row (issue #117). Until now a row only appeared the first
-- time someone saved their profile, so code that read "the user's profile" had to handle it
-- missing (#106 crashed itinerary generation that way). The app saves with upsert
-- (src/utils/profile.js), so a row that already exists is simply updated.

-- New signups: an empty row as soon as the account is created. `security definer` because
-- the signup runs as Supabase's auth service, which can't write public tables itself; the
-- empty search_path makes every name below fully qualified, so nothing can shadow them.
create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

-- Only the trigger calls it; nobody should be able to run it directly
revoke all on function public.create_profile_for_new_user() from public, anon, authenticated;

drop trigger if exists create_profile_for_new_user on auth.users;
create trigger create_profile_for_new_user
  after insert on auth.users
  for each row execute function public.create_profile_for_new_user();

-- Everyone who signed up before this: an empty row for those who never saved a profile
insert into public.profiles (id)
select u.id from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;

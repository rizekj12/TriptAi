-- City photos for trip cards (issue #121). The server looks a city up on Pexels the first time
-- any trip goes there, copies the photo into the public "city-images" bucket (so a link on
-- Pexels' side can never break ours) and remembers it here, so every later trip to the same
-- city reuses it with no new lookup.
--
-- Server-only, like food_spot_cache: the browser gets the photos through /api/city-images.
-- A city Pexels had nothing for is saved as status 'none' so it isn't searched again for a while.

create table if not exists public.city_images (
  key text primary key,            -- "kyoto|japan": city and country, lower case
  city text not null,
  country text not null default '',
  status text not null check (status in ('ok', 'none')),
  hero_path text,                  -- in the city-images bucket, 1200x627
  thumb_path text,                 -- in the city-images bucket, ~350 high
  photographer text,
  photographer_url text,
  source_url text,                 -- the photo's page on Pexels
  fetched_at timestamptz not null default now()
);

alter table public.city_images enable row level security;
revoke all on public.city_images from anon, authenticated;

-- Public to read (they're stock photos of cities, nothing private). There are no storage
-- policies on purpose: only the server, with the service key, can add or replace files.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('city-images', 'city-images', true, 2097152, array['image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

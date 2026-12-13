-- City photos for trip cards (issue #121). The server looks a city up on Unsplash the first
-- time any trip goes there and remembers the photo here, so every later trip to the same city
-- reuses it with no new lookup. Unsplash's API terms require showing their image links
-- (images.unsplash.com) rather than copies, so only the links and the credit are stored.
--
-- Server-only, like food_spot_cache: the browser gets the photos through /api/city-images.
-- A city Unsplash had nothing for is saved as status 'none' so it isn't searched again for a while.

create table if not exists public.city_images (
  key text primary key,            -- "kyoto|japan": city and country, lower case
  city text not null,
  country text not null default '',
  status text not null check (status in ('ok', 'none')),
  hero_url text,                   -- 1200x630 crop
  thumb_url text,                  -- 400x300 crop
  photographer text,
  photographer_url text,
  source_url text,                 -- the photo's page on Unsplash
  fetched_at timestamptz not null default now()
);

alter table public.city_images enable row level security;
revoke all on public.city_images from anon, authenticated;

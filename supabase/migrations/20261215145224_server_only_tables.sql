do $$
declare
  t text;
begin
  foreach t in array array[
    'ai_calls', 'beta_allowlist', 'city_images', 'food_spot_cache', 'generation_jobs',
    'member_reservations', 'travel_documents', 'trip_generations', 'trip_invites',
    'trip_photos', 'trip_suggestions', 'trip_votes'
  ] loop
    execute format(
      'create policy "Server only: no browser access" on public.%I as restrictive for all to anon, authenticated using (false) with check (false)',
      t
    );
  end loop;
end $$;

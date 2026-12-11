# Friends & family beta: tester kit

For the closed beta (issue #114). Before inviting someone, add their email to `beta_allowlist`
(Supabase › Table Editor), or they won't be able to create an account.

## Invite message (draft)

> Hi! I'm building **TriptAi**, an app that plans a trip for you: tell it where and when, and it
> makes a day-by-day itinerary with a map, food spots and local events. You can edit it, invite the
> people you're traveling with, and keep your bookings and travel documents in one place.
>
> Would you try it for a week or two? It works best on your phone.
>
> 1. Go to **[link]** and create an account with **this email address** (it's invite-only for now;
>    Google sign-in works too, if it's the same email).
> 2. Plan a trip: a real upcoming one is best, but a dream trip is fine.
> 3. Tell me what's confusing, broken or missing. Use **Send feedback** (your profile picture menu,
>    or the bottom of any trip) or post in our group chat. Screenshots help a lot.
>
> It's an early version, so expect rough edges. You can make up to 4 itineraries a day. What it stores
> about you, and how to delete your account: **[link]/privacy**.

## Things to try

1. **Create a trip.** Answer the questions, wait for the plan, open a day and look at the map.
2. **Edit the itinerary.** Move a stop, remove one and undo it, add a place, mark one done,
   and re-plan a day with a note (e.g. "more museums, less walking").
3. **Food and events.** Load more food spots for a city; check the local events.
4. **Add travel partners.** Invite someone with the trip link, approve them, make them an editor,
   and try votes and suggested stops from their side.
5. **Reservations.** Add a flight and a hotel with a confirmation code.
6. **Travel documents.** Add a passport (a made-up number is fine) and upload a photo of something.
7. **Photos.** Add a few photos to the trip album.
8. **Export a PDF** and open it on your phone.
9. **Profile.** Add a photo and your accessibility or dietary needs, then plan another trip and see if
   it took them into account.
10. **Send feedback** at least once, even if it's "all good".

## Group chat

Set one up (WhatsApp, iMessage, Discord, whatever your testers use) and put its link in the invite
message. Feedback sent in the app lands in Supabase › Table Editor › `feedback`, newest first.

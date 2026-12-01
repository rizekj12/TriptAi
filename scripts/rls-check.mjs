// Two-account check against the LIVE project (issue #130): signed in as user B (or signed out),
// try to read, change and delete user A's data through Supabase exactly as the browser could.
// Every line should say "blocked". Use two TEST accounts: the updates are no-ops (they set the
// owner column to the value it already has), but if a delete ever got through, it would really
// delete user A's rows.
//
//   1. Sign in to the app as user B. In the browser console run:
//        JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.endsWith("-auth-token")))).access_token
//      and copy the token (it expires after an hour).
//   2. Find user A's id (Supabase > Authentication > Users) and one of A's trip ids. Run it
//      once with a trip B hasn't joined and once with one they have: joining shows B the trip
//      through the server, never A's rows directly.
//   3. node --env-file=.env scripts/rls-check.mjs <A's user id> <A's trip id> [B's token]
//      Leave the token off to check as a signed-out visitor.
import { createClient } from "@supabase/supabase-js";

const [userA, tripA, tokenB] = process.argv.slice(2);
if (!userA || !tripA) {
  console.error("Usage: node --env-file=.env scripts/rls-check.mjs <A's user id> <A's trip id> [B's access token]");
  process.exit(1);
}
const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: tokenB ? { headers: { Authorization: `Bearer ${tokenB}` } } : {},
});

// table: [column that finds A's rows, A's value]
const TABLES = {
  trips: ["user_id", userA],
  profiles: ["id", userA],
  saved_travelers: ["owner_id", userA],
  notifications: ["user_id", userA],
  travel_documents: ["user_id", userA],
  trip_members: ["trip_id", tripA],
  trip_food_spots: ["trip_id", tripA],
  trip_photos: ["trip_id", tripA],
  member_reservations: ["trip_id", tripA],
  trip_invites: ["trip_id", tripA],
  generation_jobs: ["user_id", userA],
  trip_generations: ["user_id", userA],
  trip_votes: ["trip_id", tripA],
  trip_suggestions: ["trip_id", tripA],
};

// B's own membership row on A's trip is fine to see (they joined it); anyone else's isn't
const userB = tokenB ? JSON.parse(Buffer.from(tokenB.split(".")[1], "base64url").toString()).sub : null;
const others = (query, table) => (table === "trip_members" && userB ? query.neq("user_id", userB) : query);

// "blocked" when Supabase refuses or nothing matched; otherwise how many rows got through
const outcome = ({ data, error }) => (error || !data?.length ? "blocked" : `EXPOSED (${data.length} rows)`);

let exposed = 0;
console.log(`Checking as ${tokenB ? "user B" : "a signed-out visitor"}\n`);
for (const [table, [column, value]] of Object.entries(TABLES)) {
  const read = await others(supabase.from(table).select("*").eq(column, value), table);
  const results = { read: outcome(read) };
  // A no-op even if it got through: the owner column is "changed" to the value it has
  results.update = outcome(await others(supabase.from(table).update({ [column]: value }).eq(column, value), table).select());
  // Only tried when the rows aren't readable; a readable table is already a failure
  results.delete = read.data?.length ? "skipped (rows are readable)" : outcome(await others(supabase.from(table).delete().eq(column, value), table).select());
  const line = Object.entries(results).map(([k, v]) => `${k}: ${v}`).join("   ");
  if (line.includes("EXPOSED") || line.includes("skipped")) exposed++;
  console.log(`${table.padEnd(20)} ${line}`);
}

for (const [bucket, path] of [["travel-documents", `${userA}/`], ["trip-photos", `${tripA}/`], ["avatars", `${userA}/`]]) {
  const { data } = await supabase.storage.from(bucket).list(path);
  const listed = data?.length ? `EXPOSED (${data.length} files)` : "blocked";
  if (listed !== "blocked") exposed++;
  console.log(`storage ${bucket.padEnd(12)} list: ${listed}`);
}

console.log(exposed ? `\n${exposed} problem(s) found` : "\nAll blocked");
process.exit(exposed ? 1 : 0);

// Row-level security and grants, checked against every migration (issue #130). User A owns a
// trip that user B has joined; B and a signed-out visitor try to get at A's data through the
// same roles the browser's Supabase client uses.
import { beforeAll, describe, expect, it } from "vitest";
import { actAs, attempt, localDatabase } from "./localDatabase.js";

const A = "00000000-0000-0000-0000-00000000000a";
const B = "00000000-0000-0000-0000-00000000000b";
const TRIP = "11111111-1111-1111-1111-111111111111"; // A's, B is a member
const B_TRIP = "22222222-2222-2222-2222-222222222222";
const C = "00000000-0000-0000-0000-00000000000c"; // also on A's trip

// For each public table: how to find A's rows, a column to try changing, and a row "owned" by
// A (or on A's trip) to try inserting. A new table must be added here (see the last test).
const TABLES = {
  feedback: { where: `user_id = '${A}'`, set: "message", row: { user_id: A, message: "spoofed" } },
  trips: { where: `user_id = '${A}'`, set: "destination", row: { user_id: A, destination: "x" } },
  beta_allowlist: { where: "true", set: "note", row: { email: "b@example.com" } },
  profiles: { where: `id = '${A}'`, set: "phone", row: { id: A } },
  saved_travelers: { where: `owner_id = '${A}'`, set: "name", row: { owner_id: A, name: "x" } },
  notifications: { where: `user_id = '${A}'`, set: "type", row: { user_id: A, type: "x" } },
  travel_documents: { where: `user_id = '${A}'`, set: "label", row: { user_id: A, kind: "passport" } },
  trip_members: { where: `user_id = '${C}'`, set: "role", row: { trip_id: TRIP, user_id: B, name: "B", role: "editor" } },
  trip_food_spots: { where: `trip_id = '${TRIP}'`, set: "city", row: { trip_id: TRIP, city: "Porto" } },
  trip_photos: {
    where: `trip_id = '${TRIP}'`,
    set: "caption",
    row: { trip_id: TRIP, uploader_name: "B", path: "p", thumb_path: "t", type: "image/jpeg", size: 1 },
  },
  member_reservations: { where: `trip_id = '${TRIP}'`, set: "kind", row: { trip_id: TRIP, member_id: B, kind: "hotel" } },
  trip_invites: { where: `trip_id = '${TRIP}'`, set: "require_approval", row: { trip_id: TRIP, require_approval: false } },
  generation_jobs: { where: `user_id = '${A}'`, set: "status", row: { trip_id: "x", user_id: A } },
  trip_generations: { where: `user_id = '${A}'`, set: "trip_id", row: { user_id: A } },
  trip_votes: { where: `trip_id = '${TRIP}'`, set: "target_key", row: { trip_id: TRIP, user_id: B, target: "stop", target_key: "z" } },
  trip_suggestions: {
    where: `trip_id = '${TRIP}'`,
    set: "status",
    row: { trip_id: TRIP, suggested_by_name: "B", day_key: "d", place: {} },
  },
  food_spot_cache: { where: "true", set: "city", row: null },
  city_images: { where: "true", set: "city", row: { key: "x|y", city: "x", status: "none" } },
  trip_comments: { where: `trip_id = '${TRIP}'`, set: "body", row: { trip_id: TRIP, user_id: B, target: "stop", target_key: "k", body: "hi" } },
  ai_calls: { where: `user_id = '${A}'`, set: "kind", row: { user_id: A, kind: "events" } },
  intake_chats: { where: `user_id = '${A}'`, set: "user_turns", row: { user_id: A } },
  intake_turns: { where: `user_id = '${A}'`, set: "tokens", row: { user_id: A } },
};

// Only the given columns, so the rest get their defaults
const insertSql = (table, row) => {
  const columns = Object.keys(row).join(", ");
  return `insert into ${table} (${columns}) select ${columns} from json_populate_record(null::${table}, '${JSON.stringify(row)}')`;
};
const NO_ACCESS = [0, "denied"];

let db;
beforeAll(async () => {
  db = await localDatabase();
  await db.exec(`
    insert into beta_allowlist (email) values ('a@example.com'), ('b@example.com'), ('c@example.com');
    insert into auth.users values ('${A}', 'a@example.com'), ('${B}', 'b@example.com'), ('${C}', 'c@example.com');
    insert into trips (id, user_id, destination) values ('${TRIP}', '${A}', 'Lisbon'), ('${B_TRIP}', '${B}', 'Rome');
    update profiles set phone = '555' where id = '${A}';
    insert into saved_travelers (owner_id, name) values ('${A}', 'Mum');
    insert into notifications (user_id, type) values ('${A}', 'joined'), ('${B}', 'made_editor');
    insert into travel_documents (user_id, kind) values ('${A}', 'passport');
    insert into feedback (user_id, message) values ('${A}', 'Love it');
    insert into trip_members (trip_id, user_id, name) values ('${TRIP}', '${B}', 'B'), ('${TRIP}', '${C}', 'C');
    insert into trip_food_spots (trip_id, city) values ('${TRIP}', 'Lisbon');
    insert into trip_photos (trip_id, uploader_name, path, thumb_path, type, size) values ('${TRIP}', 'A', 'p', 't', 'image/jpeg', 1);
    insert into member_reservations (trip_id, member_id, kind) select '${TRIP}', id, 'flight' from trip_members;
    insert into trip_invites (trip_id) values ('${TRIP}');
    insert into generation_jobs (trip_id, user_id) values ('${TRIP}', '${A}');
    insert into trip_generations (user_id, trip_id) values ('${A}', '${TRIP}');
    insert into trip_votes (trip_id, user_id, target, target_key) values ('${TRIP}', '${A}', 'stop', 'k');
    insert into trip_suggestions (trip_id, suggested_by, suggested_by_name, day_key, place) values ('${TRIP}', '${A}', 'A', 'd1', '{}');
    insert into trip_comments (trip_id, user_id, target, target_key, body) values ('${TRIP}', '${A}', 'stop', 'k', 'Book ahead');
    insert into ai_calls (user_id, kind, trip_id) values ('${A}', 'events', '${TRIP}');
    insert into intake_chats (user_id, transcript) values ('${A}', '[{"role":"user","text":"Lisbon in May"}]');
    insert into intake_turns (user_id, tokens) values ('${A}', 4300);
    insert into food_spot_cache (country, city, spots) values ('Portugal', 'Lisbon', '[]');
    insert into city_images (key, city, country, status, hero_url) values ('lisbon|portugal', 'Lisbon', 'Portugal', 'ok', 'https://images.unsplash.com/x');
    insert into storage.objects (bucket_id, name) values
      ('avatars', '${A}/avatar.jpg'), ('travel-documents', '${A}/doc'), ('trip-photos', '${TRIP}/photo');
  `);
}, 30_000);

describe("every table", () => {
  it("has row-level security on", async () => {
    const { rows } = await db.query(`select tablename from pg_tables where schemaname = 'public' and not rowsecurity`);
    expect(rows).toEqual([]);
  });

  it("is listed in this test, so a new one gets checked", async () => {
    const { rows } = await db.query(`select tablename from pg_tables where schemaname = 'public' order by 1`);
    expect(rows.map((r) => r.tablename)).toEqual(Object.keys(TABLES).sort());
  });

  it("has no policy that lets everyone in", async () => {
    const { rows } = await db.query(
      `select tablename, policyname from pg_policies where schemaname in ('public', 'storage') and (qual = 'true' or with_check = 'true')`
    );
    expect(rows).toEqual([]);
  });

  it("has no function the browser can call, and every function has a fixed search_path", async () => {
    const { rows } = await db.query(`
      select p.proname, has_function_privilege('anon', p.oid, 'execute') as anon,
             has_function_privilege('authenticated', p.oid, 'execute') as signed_in,
             coalesce(array_to_string(p.proconfig, ','), '') like '%search_path=%' as fixed_path
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'`);
    expect(rows.filter((r) => r.anon || r.signed_in || !r.fixed_path)).toEqual([]);
  });

  it("gives signed-out visitors no privileges at all", async () => {
    const { rows } = await db.query(
      `select table_name, privilege_type from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon'`
    );
    expect(rows).toEqual([]);
  });

  it("starts with no browser access when a migration adds one", async () => {
    await db.exec("begin; create table public.brand_new (id int)");
    const { rows } = await db.query(
      `select has_table_privilege('anon', 'public.brand_new', 'select') anon, has_table_privilege('authenticated', 'public.brand_new', 'select') signed_in`
    );
    await db.exec("rollback");
    expect(rows[0]).toEqual({ anon: false, signed_in: false });
  });
});

describe.each([
  ["another user", { role: "authenticated", userId: B }],
  ["a signed-out visitor", { role: "anon" }],
])("%s", (_, who) => {
  it.each(Object.entries(TABLES))("can't read, change, delete or add to %s rows", async (table, { where, set, row }) => {
    await actAs(db, who, async () => {
      expect(NO_ACCESS).toContain(await attempt(db, `select * from ${table} where ${where}`));
      expect(NO_ACCESS).toContain(await attempt(db, `update ${table} set ${set} = ${set} where ${where}`));
      expect(NO_ACCESS).toContain(await attempt(db, `delete from ${table} where ${where}`));
      if (row) expect(await attempt(db, insertSql(table, row))).toBe("denied");
    });
  });

  it("can't see, replace or delete other people's files, or upload into their folder", async () => {
    await actAs(db, who, async () => {
      expect(await attempt(db, "select * from storage.objects")).toBe(0);
      expect(await attempt(db, "update storage.objects set name = name")).toBe(0);
      expect(await attempt(db, "delete from storage.objects")).toBe(0);
      expect(await attempt(db, `insert into storage.objects (bucket_id, name) values ('avatars', '${A}/evil.jpg')`)).toBe("denied");
      expect(await attempt(db, `insert into storage.objects (bucket_id, name) values ('trip-photos', '${TRIP}/evil.jpg')`)).toBe("denied");
    });
  });
});

describe("a crew member", () => {
  const asB = (fn) => actAs(db, { role: "authenticated", userId: B }, fn);

  it("sees their own membership, but not the organizer's trip directly (that goes through the server)", async () => {
    await asB(async () => {
      expect(await attempt(db, `select trip_id from trip_members where user_id = '${B}' and status = 'approved'`)).toBe(1);
      expect(await attempt(db, `select * from trips where id = '${TRIP}'`)).toBe(0);
    });
  });

  it("can't make themselves an editor, approve themselves or join another trip", async () => {
    await asB(async () => {
      expect(await attempt(db, `update trip_members set role = 'editor' where user_id = '${B}'`)).toBe("denied");
      expect(await attempt(db, `update trip_members set status = 'approved' where user_id = '${B}'`)).toBe("denied");
      expect(await attempt(db, insertSql("trip_members", { trip_id: TRIP, user_id: B, name: "again" }))).toBe("denied");
    });
  });
});

// What the app does through the browser roles (src/utils/*.js, and the server's
// supabaseAsUser client in server/index.js) must keep working
describe("the signed-in user's own data", () => {
  const asB = (fn) => actAs(db, { role: "authenticated", userId: B }, fn);

  it("trips: create, list, save with the revision check, delete; but not give one away", async () => {
    await asB(async () => {
      const NEW = "33333333-3333-3333-3333-333333333333";
      expect(await attempt(db, insertSql("trips", { id: NEW, user_id: B, destination: "Oslo" }))).toBe(1);
      expect(await attempt(db, `select id, revision, itinerary_data from trips where user_id = '${B}'`)).toBe(2);
      expect(await attempt(db, `update trips set itinerary_data = '{}', revision = 1 where id = '${NEW}' and user_id = '${B}' and revision = 0`)).toBe(1);
      expect(await attempt(db, `update trips set user_id = '${A}' where id = '${NEW}'`)).toBe("denied");
      expect(await attempt(db, `delete from trips where id = '${NEW}'`)).toBe(1);
    });
  });

  it("food spots: the server saves them as the trip's owner (upsert) and reads them back", async () => {
    await asB(async () => {
      const upsert = (spots) =>
        `insert into trip_food_spots (trip_id, city, spots) values ('${B_TRIP}', 'Rome', '${spots}') on conflict (trip_id, city) do update set spots = excluded.spots`;
      expect(await attempt(db, upsert("[]"))).toBe(1);
      expect(await attempt(db, upsert("[1]"))).toBe(1);
      expect(await attempt(db, `select spots from trip_food_spots where trip_id = '${B_TRIP}'`)).toBe(1);
    });
  });

  it("profile: read and upsert", async () => {
    await asB(async () => {
      expect(await attempt(db, `select * from profiles where id = '${B}'`)).toBe(1);
      expect(await attempt(db, `insert into profiles (id, bio) values ('${B}', 'hi') on conflict (id) do update set bio = excluded.bio`)).toBe(1);
    });
  });

  it("saved travelers: add, rename, list, remove; but not set the account link", async () => {
    await asB(async () => {
      expect(await attempt(db, `insert into saved_travelers (owner_id, name, email) values ('${B}', 'Mum', 'm@x.com') returning *`)).toBe(1);
      expect(await attempt(db, `update saved_travelers set name = 'Mom' where owner_id = '${B}' returning *`)).toBe(1);
      expect(await attempt(db, `update saved_travelers set linked_user_id = '${A}'`)).toBe("denied");
      expect(await attempt(db, "select * from saved_travelers order by name")).toBe(1);
      expect(await attempt(db, `delete from saved_travelers where owner_id = '${B}'`)).toBe(1);
    });
  });

  it("notifications: read and mark read; but not create or rewrite one", async () => {
    await asB(async () => {
      expect(await attempt(db, "select id, type, data, read_at from notifications order by created_at desc limit 50")).toBe(1);
      expect(await attempt(db, "update notifications set read_at = now() where read_at is null")).toBe(1);
      expect(await attempt(db, `update notifications set data = '{"x":1}'`)).toBe("denied");
      expect(await attempt(db, insertSql("notifications", { user_id: B, type: "x" }))).toBe("denied");
    });
  });

  it("feedback: send as themselves (without reading it back); not as someone else", async () => {
    await asB(async () => {
      expect(await attempt(db, `insert into feedback (user_id, kind, message, page) values ('${B}', 'bug', 'The map is blank', '/trip/x')`)).toBe(1);
      expect(await attempt(db, "insert into feedback (message) values ('user_id comes from the login')")).toBe(1);
      expect(await attempt(db, "select * from feedback")).toBe("denied");
    });
  });

  it("avatar: upload into their own folder", async () => {
    await asB(async () => {
      expect(await attempt(db, `insert into storage.objects (bucket_id, name) values ('avatars', '${B}/avatar.jpg')`)).toBe(1);
      expect(await attempt(db, "select * from storage.objects")).toBe(1);
    });
  });
});

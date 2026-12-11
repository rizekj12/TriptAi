// "Delete my account" (issue #137): every file and row of the user goes, nobody else's does
import { describe, test, expect, beforeEach, vi } from "vitest";
import express from "express";
import request from "supertest";
import { db } from "./test/fakeSupabase.js";
import { OWNER, MEMBER, USERS, TOKENS, TRIP_ID, auth, readyTrip, members } from "./test/fixtures.js";

vi.mock("@supabase/supabase-js", async () => (await import("./test/fakeSupabase.js")).supabaseModule);
const { createClient } = await import("@supabase/supabase-js");
const { createGuards } = await import("./limits.js");
const { registerAccountRoutes } = await import("./account.js");

const guards = createGuards({ supabaseUrl: "http://fake", anonKey: "anon", serviceKey: "service" });
const app = express();
app.use(express.json());
app.use("/api", guards.identify);
registerAccountRoutes(app, { supabaseUrl: "http://fake", serviceKey: "service", requireUser: guards.requireUser });

const storage = createClient().storage;
const put = (bucket, path) => storage.from(bucket).upload(path, Buffer.from("x"));
const deleteAccount = (token, confirm = "DELETE") => request(app).delete("/api/account").set(auth(token)).send({ confirm });

const MEMBERS_TRIP = "trip-of-member";

beforeEach(async () => {
  db.reset(
    {
      trips: [readyTrip(), { ...readyTrip(), id: MEMBERS_TRIP, user_id: MEMBER.id }],
      trip_members: members(),
      trip_photos: [
        { id: "p1", trip_id: TRIP_ID, uploaded_by: MEMBER.id, path: `${TRIP_ID}/p1.jpg`, thumb_path: `${TRIP_ID}/p1-t.jpg` },
        { id: "p2", trip_id: MEMBERS_TRIP, uploaded_by: OWNER.id, path: `${MEMBERS_TRIP}/p2.jpg`, thumb_path: `${MEMBERS_TRIP}/p2-t.jpg` },
        { id: "p3", trip_id: MEMBERS_TRIP, uploaded_by: MEMBER.id, path: `${MEMBERS_TRIP}/p3.jpg`, thumb_path: `${MEMBERS_TRIP}/p3-t.jpg` },
      ],
      travel_documents: [
        { id: "d1", user_id: OWNER.id, attachment_path: `${OWNER.id}/d1` },
        { id: "d2", user_id: MEMBER.id, attachment_path: `${MEMBER.id}/d2` },
      ],
    },
    { users: USERS, tokens: TOKENS }
  );
  await Promise.all([
    ...db.rows("trip_photos").flatMap((p) => [put("trip-photos", p.path), put("trip-photos", p.thumb_path)]),
    put("travel-documents", `${OWNER.id}/d1`),
    put("travel-documents", `${MEMBER.id}/d2`),
    put("avatars", `${OWNER.id}/avatar.jpg`),
    put("avatars", `${MEMBER.id}/avatar.png`),
  ]);
});

describe("DELETE /api/account", () => {
  test("removes the user's trips, their files and every photo they added, then the login", async () => {
    const res = await deleteAccount("token-owner");
    expect(res.status).toBe(200);

    // Their trip is gone (the database cascades its crew, album rows and the rest)
    expect(db.rows("trips").map((t) => t.id)).toEqual([MEMBERS_TRIP]);
    // The photo they added to someone else's trip is gone, the others' photos stay
    expect(db.rows("trip_photos").map((p) => p.id).sort()).toEqual(["p1", "p3"]);
    // Files: their trip's whole album, their photo elsewhere, their document and avatar
    expect(Object.keys(db.files("trip-photos")).sort()).toEqual([`${MEMBERS_TRIP}/p3-t.jpg`, `${MEMBERS_TRIP}/p3.jpg`]);
    expect(Object.keys(db.files("travel-documents"))).toEqual([`${MEMBER.id}/d2`]);
    expect(Object.keys(db.files("avatars"))).toEqual([`${MEMBER.id}/avatar.png`]);
    // And the login is gone
    expect((await createClient().auth.admin.getUserById(OWNER.id)).data.user).toBeNull();
  });

  test("needs the typed confirmation", async () => {
    const res = await deleteAccount("token-owner", "yes");
    expect(res.status).toBe(400);
    expect(db.rows("trips")).toHaveLength(2);
    expect(Object.keys(db.files("avatars"))).toHaveLength(2);
  });

  test("needs to be signed in", async () => {
    expect((await request(app).delete("/api/account").send({ confirm: "DELETE" })).status).toBe(401);
  });
});

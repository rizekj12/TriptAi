// Invite-only sign-up (issue #136): a new account needs an allowlisted email, or an approved
// place on a trip's crew. Every sign-up method ends in an insert into auth.users, so that's
// what these tests do.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { localDatabase } from "./localDatabase.js";

let db;
beforeAll(async () => {
  db = await localDatabase();
}, 30_000);
beforeEach(async () => {
  await db.exec("delete from public.trip_members; delete from public.trips; delete from auth.users; delete from public.beta_allowlist;");
});

const signUp = async (email) => {
  try {
    await db.query("insert into auth.users (id, email) values (gen_random_uuid(), $1)", [email]);
    return "created";
  } catch (err) {
    return err.message;
  }
};

describe("sign-up during the beta", () => {
  it("refuses an email that isn't invited, with a message the sign-in screen recognises", async () => {
    expect(await signUp("stranger@example.com")).toMatch(/private beta/);
  });

  it("lets an invited email in, ignoring case and spaces", async () => {
    await db.exec("insert into public.beta_allowlist (email) values ('friend@example.com')");
    expect(await signUp("  Friend@Example.com ")).toBe("created");
    // And they get their profile row (issue #117)
    const { rows } = await db.query("select count(*)::int as n from public.profiles");
    expect(rows[0].n).toBe(1);
  });

  it("lets in a travel partner the organizer approved on a trip", async () => {
    await db.exec("insert into public.beta_allowlist (email) values ('organizer@example.com')");
    expect(await signUp("organizer@example.com")).toBe("created");
    await db.exec(`
      insert into public.trips (id, user_id) select gen_random_uuid(), id from auth.users;
      insert into public.trip_members (trip_id, name, email, role, status)
        select id, 'Pat', 'pat@example.com', 'guest', 'approved' from public.trips;
      insert into public.trip_members (trip_id, name, email, role, status)
        select id, 'Lee', 'lee@example.com', 'guest', 'pending' from public.trips;`);
    expect(await signUp("pat@example.com")).toBe("created");
    // Still waiting for the organizer: not yet
    expect(await signUp("lee@example.com")).toMatch(/private beta/);
  });

  it("refuses a sign-up without an email", async () => {
    expect(await signUp(null)).toMatch(/private beta/);
  });

  it("opens to everyone with a '*' row", async () => {
    await db.exec("insert into public.beta_allowlist (email, note) values ('*', 'open')");
    expect(await signUp("anyone@example.com")).toBe("created");
  });

  it("only accepts tidy, lower-case emails on the list", async () => {
    await expect(db.exec("insert into public.beta_allowlist (email) values ('Mixed@Example.com')")).rejects.toThrow();
  });
});

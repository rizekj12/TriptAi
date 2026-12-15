// "Delete my account" (issue #137): removes everything the user has in TriptAi.
//
// What goes, and how:
//   * Files (not covered by database cascades): travel document attachments, the avatar, and
//     the photos of every album on the user's own trips plus the photos they added to other
//     people's trips.
//   * Their trips, which takes each trip's crew, invites, food spots, votes, suggestions,
//     reservations and album rows with it (ON DELETE CASCADE). Travel partners lose access
//     to those trips.
//   * Their photos on other people's trips (those rows only lose the uploader otherwise).
//   * The login itself, which cascades to the profile, travel documents, saved travelers,
//     notifications, memberships of other trips (and the reservations made there), votes, comments and
//     usage logs. Suggestions they made stay on the trip without their account.
//
// Files go first: if anything fails the user can simply try again, and nothing is left
// behind without an owner.
import { createClient } from "@supabase/supabase-js";
import { logger } from "./logger.js";
import { ATTACHMENT_BUCKET } from "./travelDocuments.js";
import { PHOTO_BUCKET } from "./tripPhotos.js";

export const AVATAR_BUCKET = "avatars";
// What the user types to confirm, so a stray request can't delete an account
export const DELETE_CONFIRMATION = "DELETE";

export function registerAccountRoutes(app, { supabaseUrl, serviceKey, requireUser }) {
  const admin =
    supabaseUrl && serviceKey
      ? createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
      : null;

  const must = ({ data, error }, what) => {
    if (error) throw Object.assign(new Error(`${what}: ${error.message}`), { cause: error });
    return data;
  };

  async function removeFiles(bucket, paths) {
    const unique = [...new Set(paths.filter(Boolean))];
    // Storage removes at most 1,000 paths per call
    for (let i = 0; i < unique.length; i += 1000) {
      must(await admin.storage.from(bucket).remove(unique.slice(i, i + 1000)), `Couldn't delete files from ${bucket}`);
    }
    return unique.length;
  }

  async function deleteAccount(userId) {
    const trips = must(await admin.from("trips").select("id").eq("user_id", userId), "Couldn't list trips");
    const tripIds = trips.map((t) => t.id);

    const photos = [
      ...(tripIds.length ? must(await admin.from("trip_photos").select("path, thumb_path").in("trip_id", tripIds), "Couldn't list photos") : []),
      ...must(await admin.from("trip_photos").select("path, thumb_path").eq("uploaded_by", userId), "Couldn't list photos"),
    ];
    const documents = must(await admin.from("travel_documents").select("attachment_path").eq("user_id", userId), "Couldn't list documents");
    const avatars = must(await admin.storage.from(AVATAR_BUCKET).list(userId), "Couldn't list the profile photo");

    const removed = {
      photos: await removeFiles(PHOTO_BUCKET, photos.flatMap((p) => [p.path, p.thumb_path])),
      documents: await removeFiles(ATTACHMENT_BUCKET, documents.map((d) => d.attachment_path)),
      avatars: await removeFiles(AVATAR_BUCKET, (avatars || []).map((f) => `${userId}/${f.name}`)),
    };

    must(await admin.from("trip_photos").delete().eq("uploaded_by", userId), "Couldn't delete photos");
    if (tripIds.length) must(await admin.from("trips").delete().in("id", tripIds), "Couldn't delete trips");
    must(await admin.auth.admin.deleteUser(userId), "Couldn't delete the login");
    return { trips: tripIds.length, files: removed };
  }

  app.delete("/api/account", requireUser, async (req, res) => {
    if (!admin) return res.status(500).json({ error: "Account deletion isn't set up on the server (SUPABASE_SERVICE_ROLE_KEY missing)" });
    if (req.body?.confirm !== DELETE_CONFIRMATION) {
      return res.status(400).json({ error: `Type ${DELETE_CONFIRMATION} to confirm` });
    }
    try {
      const summary = await deleteAccount(req.user.id);
      logger.info({ userId: req.user.id, ...summary }, "Account deleted");
      res.json({ ok: true });
    } catch (err) {
      logger.error({ err, userId: req.user.id }, "Account deletion failed");
      res.status(500).json({ error: "Couldn't delete your account. Please try again, or contact us." });
    }
  });
}

// A photo of a place from Wikimedia Commons, for the Food map's place details (issue #158).
// OpenStreetMap has no photos itself, but some places link to Wikidata (whose "image", P18,
// is a Commons file) or straight to a Commons file. Commons photos are free to reuse with
// credit, so each comes with its author and license. Other image links on the map have no
// known license and aren't used.

// Wikimedia asks apps to name themselves with a way to reach them (a site URL or email):
// https://foundation.wikimedia.org/wiki/Policy:Wikimedia_Foundation_User-Agent_Policy
const userAgent = () => process.env.WIKIMEDIA_USER_AGENT || "TripPlanner/1.0 (place photos)";
const TIMEOUT_MS = 4000;
const PHOTO_WIDTH = 640;

async function getJson(url) {
  const res = await fetch(url, { headers: { "User-Agent": userAgent() }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`Wikimedia ${res.status}`);
  return res.json();
}

const plainText = (html) =>
  String(html || "")
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

// The Commons file name ("Veselka (1).jpg") for `wiki` (Geoapify's wiki_and_media), or null
async function commonsFile(wiki) {
  const commons = String(wiki?.wikimedia_commons || "");
  if (/^File:/i.test(commons)) return commons.replace(/^File:/i, "");
  const id = String(wiki?.wikidata || "");
  if (!/^Q\d+$/.test(id)) return null;
  const data = await getJson(`https://www.wikidata.org/w/api.php?action=wbgetclaims&entity=${id}&property=P18&format=json`);
  return data.claims?.P18?.[0]?.mainsnak?.datavalue?.value || null;
}

// { url, credit, license, source } for the place's photo, or null when there's none (or
// Wikimedia can't be reached: a photo is never worth failing the details for).
export async function placePhoto(wiki) {
  try {
    const file = await commonsFile(wiki);
    if (!file) return null;
    const params = new URLSearchParams({
      action: "query",
      titles: `File:${file}`,
      prop: "imageinfo",
      iiprop: "url|extmetadata",
      iiurlwidth: String(PHOTO_WIDTH),
      format: "json",
    });
    const data = await getJson(`https://commons.wikimedia.org/w/api.php?${params}`);
    const info = Object.values(data.query?.pages || {})[0]?.imageinfo?.[0];
    const url = info?.thumburl || info?.url;
    if (!url || !/^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(url)) return null;
    const meta = info.extmetadata || {};
    return {
      url,
      credit: plainText(meta.Artist?.value).slice(0, 120) || null,
      license: plainText(meta.LicenseShortName?.value) || null,
      source: info.descriptionurl || null,
    };
  } catch {
    return null;
  }
}

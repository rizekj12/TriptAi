// Place photos from Wikimedia Commons (issue #158). fetch is mocked.
import { describe, test, expect, vi, beforeEach, afterEach } from "vitest";
import { placePhoto } from "./placePhotos.js";

const answers = [];
const fetchMock = vi.fn(async (url) => {
  const next = answers.shift();
  if (!next) throw new Error("unexpected fetch");
  const body = next(url);
  return { ok: body !== 429, status: body === 429 ? 429 : 200, json: async () => body };
});

beforeEach(() => {
  answers.length = 0;
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const commonsAnswer = (extra = {}) => ({
  query: {
    pages: {
      "-1": {
        imageinfo: [
          {
            thumburl: "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Veselka.jpg/640px-Veselka.jpg",
            descriptionurl: "https://commons.wikimedia.org/wiki/File:Veselka.jpg",
            extmetadata: { Artist: { value: '<a href="//commons.wikimedia.org/wiki/User:Jim">Jim &amp; Co</a>' }, LicenseShortName: { value: "CC BY-SA 4.0" } },
            ...extra,
          },
        ],
      },
    },
  },
});

describe("placePhoto", () => {
  test("a Wikidata place's image, sized for the modal, with its author and license", async () => {
    answers.push(
      (url) => (expect(url).toContain("entity=Q7923183&property=P18"), { claims: { P18: [{ mainsnak: { datavalue: { value: "Veselka.jpg" } } }] } }),
      (url) => (expect(new URL(url).searchParams.get("titles")).toBe("File:Veselka.jpg"), commonsAnswer())
    );
    expect(await placePhoto({ wikidata: "Q7923183" })).toEqual({
      url: "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Veselka.jpg/640px-Veselka.jpg",
      credit: "Jim & Co",
      license: "CC BY-SA 4.0",
      source: "https://commons.wikimedia.org/wiki/File:Veselka.jpg",
    });
    expect(fetchMock.mock.calls[0][1].headers["User-Agent"]).toBeTruthy();
  });

  test("a Commons file linked straight from the map skips Wikidata", async () => {
    const thumb = "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Veselka.jpg/960px-Veselka.jpg";
    answers.push(() => commonsAnswer({ thumburl: thumb }));
    expect(await placePhoto({ wikimedia_commons: "File:Veselka.jpg", wikidata: "Q1" })).toMatchObject({ url: thumb, license: "CC BY-SA 4.0" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test("null without a photo, for other links, off-Commons URLs or when Wikimedia fails", async () => {
    expect(await placePhoto({ image: "https://example.com/a.jpg" })).toBeNull();
    expect(await placePhoto({ wikimedia_commons: "Category:Somewhere" })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();

    answers.push(() => ({ claims: {} }));
    expect(await placePhoto({ wikidata: "Q2" })).toBeNull();

    answers.push(() => commonsAnswer({ thumburl: "https://evil.example/x.jpg", url: "https://evil.example/x.jpg" }));
    expect(await placePhoto({ wikimedia_commons: "File:X.jpg" })).toBeNull();

    answers.push(() => 429);
    expect(await placePhoto({ wikidata: "Q3" })).toBeNull();
  });
});

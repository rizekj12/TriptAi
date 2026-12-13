import { curatedCityImage, destinationImage } from "../data/destinationImages";
import { useCityImage } from "../utils/cityImages";

// A trip's photo (issue #121), most specific first: a hand-picked photo of one of its cities,
// a photo of its first city (looked up once per city, server/cityImages.js), then the bundled
// photo of its US state or country. `size` is "thumb" (cards) or "hero" (the big next-trip photo).
// Returns { src, credit, loading }; credit is { photographer, photographerUrl, sourceUrl } for looked-up photos.
export function useTripPhoto(country, cities = [], size = "thumb") {
  const curated = curatedCityImage(cities);
  const firstCity = (cities || []).find(Boolean);
  const { loading, image } = useCityImage(curated ? null : firstCity, country);
  if (curated) return { src: curated, credit: null, loading: false };
  if (image) return { src: image[size] || image.hero, credit: image, loading: false };
  return { src: loading ? null : destinationImage(country, cities), credit: null, loading };
}

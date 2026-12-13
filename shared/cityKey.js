// The key a city's photo is stored under (issue #121), shared by the server and the browser:
// "  Kyoto ", "JAPAN" -> "kyoto|japan"
const clean = (s) => String(s || "").replace(/\s+/g, " ").trim().slice(0, 100);
export const cityKey = (city, country) => `${clean(city).toLowerCase()}|${clean(country).toLowerCase()}`;

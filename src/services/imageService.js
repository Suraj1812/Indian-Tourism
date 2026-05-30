import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

const userAgent = "IndianTourismImageEnricher/1.0 (local tourism app)";
const requestTimeoutMs = 7000;
const wikipediaApiUrl = "https://en.wikipedia.org/w/api.php";
const wikidataApiUrl = "https://www.wikidata.org/w/api.php";
const commonsApiUrl = "https://commons.wikimedia.org/w/api.php";

const stopWords = new Set([
  "and",
  "for",
  "from",
  "india",
  "indian",
  "new",
  "old",
  "the",
  "tourism",
]);

const blockedImageTerms = [
  "blank map",
  "coat of arms",
  "diagram",
  "emblem",
  "flag",
  "icon",
  "locator map",
  "logo",
  "map",
  "route map",
  "seal",
  "symbol",
];

const fallbackByCategory = {
  Heritage: "/images/featured/jaipur.jpg",
  Spiritual: "/images/featured/varanasi.jpg",
  Beach: "/images/featured/goa.jpg",
  Nature: "/images/featured/kerala-backwaters.jpg",
  Adventure: "/images/featured/pangong-tso.jpg",
  Wildlife: "/images/featured/kerala-backwaters.jpg",
  City: "/images/featured/jaipur.jpg",
  Culture: "/images/featured/hampi.jpg",
  Food: "/images/featured/goa.jpg",
  Place: "/images/featured/taj-mahal.jpg",
};

const fallbackByState = {
  Goa: "/images/featured/goa.jpg",
  Kerala: "/images/featured/kerala-backwaters.jpg",
  Ladakh: "/images/featured/pangong-tso.jpg",
  Gujarat: "/images/featured/rann-of-kutch.jpg",
  Karnataka: "/images/featured/hampi.jpg",
  Rajasthan: "/images/featured/jaipur.jpg",
  "Uttar Pradesh": "/images/featured/taj-mahal.jpg",
};

const readJson = async (filePath, fallback) => {
  try {
    return JSON.parse(await readFile(filePath, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return fallback;
    throw error;
  }
};

const atomicWriteJson = async (filePath, value) => {
  await mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.tmp`;
  await writeFile(tmpPath, `${JSON.stringify(value, null, 2)}\n`);
  await rename(tmpPath, filePath);
};

const stripHtml = (value = "") => value.toString().replace(/<[^>]+>/g, " ");

const normalizeText = (value = "") =>
  stripHtml(value)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const tokenize = (value = "") =>
  normalizeText(value)
    .split(" ")
    .filter((token) => token.length > 2 && !stopWords.has(token));

const unique = (values) => [...new Set(values.map((value) => value.trim()).filter(Boolean))];

const compactPlaceName = (name = "") => name.replace(/\s+\([^)]*\)\s*$/g, "").trim();

const titleCandidatesFor = (place) => {
  const name = compactPlaceName(place.name);
  return unique([
    place.name,
    name,
    `${name}, ${place.state}`,
    `${name}, India`,
    `${name} (${place.state})`,
  ]);
};

const queryCandidatesFor = (place) => {
  const name = compactPlaceName(place.name);
  return unique([
    `"${name}" "${place.state}" India`,
    `"${name}" India`,
    `${name} ${place.category} ${place.state} India`,
    `${name} ${place.type || ""} ${place.state} India`,
  ]);
};

const coordinatePair = (coordinates = {}) => ({
  lat: coordinates.lat ?? coordinates.latitude,
  lon: coordinates.lon ?? coordinates.longitude,
});

const hasCoordinates = (coordinates = {}) => {
  const pair = coordinatePair(coordinates);
  return Number.isFinite(Number(pair.lat)) && Number.isFinite(Number(pair.lon));
};

const isCloseEnough = (place, coordinates = {}, maxDelta = 2.5) => {
  if (!hasCoordinates(coordinates)) return true;
  const pair = coordinatePair(coordinates);
  const latDelta = Math.abs(Number(pair.lat) - place.latitude);
  const lonDelta = Math.abs(Number(pair.lon) - place.longitude);
  return latDelta <= maxDelta && lonDelta <= maxDelta;
};

const sourceUrlForWikipediaTitle = (title = "") =>
  `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replaceAll(" ", "_"))}`;

const sourceUrlForCommonsTitle = (title = "") => {
  const fileTitle = title.replace(/^File:/i, "");
  return `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(fileTitle.replaceAll(" ", "_"))}`;
};

const safeJson = async (url, params) => {
  const requestUrl = params ? `${url}?${params.toString()}` : url;
  try {
    const response = await fetch(requestUrl, {
      headers: {
        Accept: "application/json",
        "User-Agent": userAgent,
      },
      signal: AbortSignal.timeout(requestTimeoutMs),
    });
    if (!response.ok) return null;
    return response.json();
  } catch {
    return null;
  }
};

const safeDecode = (value = "") => {
  try {
    return decodeURIComponent(value.toString());
  } catch {
    return value.toString();
  }
};

const hasBlockedImageTerm = (value = "") => {
  const normalized = normalizeText(safeDecode(value));
  return blockedImageTerms.some((term) =>
    term.includes(" ") ? normalized.includes(term) : new RegExp(`\\b${term}\\b`).test(normalized),
  );
};

const isUsableImage = ({ url = "", title = "", mime = "" }) => {
  if (!/^https?:\/\//i.test(url)) return false;
  const haystack = `${url} ${title}`;
  if (/image\/svg/i.test(mime)) return false;
  if (/\.(svg|gif)(?:[/?#]|$)/i.test(haystack)) return false;
  return !hasBlockedImageTerm(haystack);
};

const placeMatchScore = (place, text = "", coordinates = null) => {
  const haystack = normalizeText(text);
  if (!haystack) return 0;

  const placeName = normalizeText(compactPlaceName(place.name));
  const stateName = normalizeText(place.state);
  let score = 0;

  if (placeName && haystack.includes(placeName)) score += 8;
  if (stateName && haystack.includes(stateName)) score += 3;
  if (haystack.includes("india") || haystack.includes("indian")) score += 2;

  for (const token of tokenize(place.name)) {
    if (haystack.includes(token)) score += 2;
  }
  for (const token of tokenize(place.state)) {
    if (haystack.includes(token)) score += 1;
  }

  if (hasCoordinates(coordinates || {})) {
    score += isCloseEnough(place, coordinates) ? 4 : -8;
  }

  if (hasBlockedImageTerm(text)) score -= 8;
  return score;
};

const imageFromWikipediaSummary = (place, summary = {}) => {
  summary ||= {};
  if (summary.type === "disambiguation") return null;
  const imageUrl = summary.originalimage?.source || summary.thumbnail?.source || "";
  const text = [summary.title, summary.description, summary.extract].filter(Boolean).join(" ");
  if (!isUsableImage({ url: imageUrl, title: text })) return null;

  const confidence = placeMatchScore(place, text, summary.coordinates);
  if (confidence < 8) return null;
  return {
    imageUrl,
    imageSource: summary.content_urls?.desktop?.page || sourceUrlForWikipediaTitle(summary.title),
    sourceUrl: summary.content_urls?.desktop?.page || sourceUrlForWikipediaTitle(summary.title),
    provider: "wikipedia-summary",
    confidence,
  };
};

const imageFromWikipediaPage = (place, page = {}) => {
  const imageUrl = page.original?.source || page.thumbnail?.source || "";
  const text = [page.title, page.description, page.extract, page.fullurl].filter(Boolean).join(" ");
  if (!isUsableImage({ url: imageUrl, title: text })) return null;

  const coordinates = page.coordinates?.[0];
  const confidence = placeMatchScore(place, text, coordinates);
  if (confidence < 9) return null;
  return {
    imageUrl,
    imageSource: page.fullurl || sourceUrlForWikipediaTitle(page.title),
    sourceUrl: page.fullurl || sourceUrlForWikipediaTitle(page.title),
    provider: "wikipedia-search",
    confidence,
  };
};

const metadataText = (info = {}) => {
  const metadata = info.extmetadata || {};
  return [
    metadata.ObjectName?.value,
    metadata.ImageDescription?.value,
    metadata.Categories?.value,
    metadata.Credit?.value,
  ]
    .filter(Boolean)
    .map(stripHtml)
    .join(" ");
};

const imageFromCommonsPage = (place, page = {}) => {
  const info = page.imageinfo?.[0] || {};
  const imageUrl = info.thumburl || info.url || "";
  const text = [page.title, metadataText(info)].filter(Boolean).join(" ");
  if (!isUsableImage({ url: imageUrl, title: text, mime: info.mime })) return null;

  let confidence = placeMatchScore(place, text);
  if (Number(info.width) >= 900 && Number(info.height) >= 500) confidence += 1;
  if (info.mime?.startsWith("image/")) confidence += 1;
  if (confidence < 8) return null;

  return {
    imageUrl,
    imageSource: sourceUrlForCommonsTitle(page.title),
    provider: "wikimedia-commons",
    confidence,
  };
};

const bestCandidate = (candidates = []) =>
  candidates
    .filter(Boolean)
    .sort((a, b) => b.confidence - a.confidence || a.imageUrl.length - b.imageUrl.length)[0] || null;

const wikidataClaimValue = (entity = {}, property) => entity.claims?.[property]?.[0]?.mainsnak?.datavalue?.value;

const wikidataCoordinates = (entity = {}) => {
  const value = wikidataClaimValue(entity, "P625");
  if (!value) return null;
  return {
    latitude: value.latitude,
    longitude: value.longitude,
  };
};

export class ImageService {
  constructor({ imageCachePath }) {
    this.imageCachePath = imageCachePath;
    this.cache = { generatedAt: new Date().toISOString(), images: {} };
  }

  async load() {
    this.cache = await readJson(this.imageCachePath, {
      generatedAt: new Date().toISOString(),
      images: {},
    });
    this.cache.images ||= {};
    return this;
  }

  fallbackFor(place) {
    return fallbackByState[place.state] || fallbackByCategory[place.category] || fallbackByCategory.Place;
  }

  displayFor(place) {
    if (place.imageUrl) {
      return {
        imageUrl: place.imageUrl,
        imageSource: place.imageSource,
        sourceUrl: place.sourceUrl,
        hasRealImage: true,
      };
    }

    const cached = this.cache.images[place.id];
    if (cached?.imageUrl) {
      return {
        imageUrl: cached.imageUrl,
        imageSource: cached.imageSource || cached.sourceUrl || "",
        sourceUrl: cached.sourceUrl || cached.imageSource || "",
        hasRealImage: true,
      };
    }

    return {
      imageUrl: this.fallbackFor(place),
      imageSource: "",
      hasRealImage: false,
    };
  }

  async enrich(place) {
    const existing = this.displayFor(place);
    if (existing.hasRealImage) return existing;

    const found = (await this.fromWikipedia(place)) || (await this.fromWikidata(place)) || (await this.fromCommons(place));
    if (!found?.imageUrl) return existing;

    this.cache.images[place.id] = {
      ...found,
      fetchedAt: new Date().toISOString(),
      query: `${place.name}, ${place.state}, India`,
    };
    this.cache.generatedAt = new Date().toISOString();
    await atomicWriteJson(this.imageCachePath, this.cache);
    return {
      ...found,
      hasRealImage: true,
    };
  }

  async fromWikipedia(place) {
    return (await this.fromWikipediaSummary(place)) || (await this.fromWikipediaSearch(place));
  }

  async fromWikipediaSummary(place) {
    for (const title of titleCandidatesFor(place)) {
      const summary = await safeJson(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`,
      );
      const candidate = imageFromWikipediaSummary(place, summary);
      if (candidate && isCloseEnough(place, summary.coordinates)) return candidate;
    }

    return null;
  }

  async fromWikipediaSearch(place) {
    for (const query of queryCandidatesFor(place)) {
      const params = new URLSearchParams({
        action: "query",
        format: "json",
        origin: "*",
        generator: "search",
        gsrnamespace: "0",
        gsrlimit: "8",
        gsrsearch: query,
        prop: "pageimages|info|coordinates|description",
        piprop: "thumbnail|original|name",
        pithumbsize: "1200",
        pilicense: "any",
        inprop: "url",
      });
      const json = await safeJson(wikipediaApiUrl, params);
      const candidate = bestCandidate(
        Object.values(json?.query?.pages || {}).map((page) => imageFromWikipediaPage(place, page)),
      );
      if (candidate) return candidate;
    }

    return null;
  }

  async fromWikidata(place) {
    for (const query of queryCandidatesFor(place).slice(0, 3)) {
      const searchParams = new URLSearchParams({
        action: "wbsearchentities",
        format: "json",
        origin: "*",
        language: "en",
        limit: "6",
        search: query.replaceAll("\"", ""),
      });
      const json = await safeJson(wikidataApiUrl, searchParams);
      const matches = (json?.search || []).filter((item) => {
        const text = [item.label, item.description, item.aliases?.join(" ")].filter(Boolean).join(" ");
        return placeMatchScore(place, text) >= 7;
      });

      for (const match of matches) {
        const entityJson = await safeJson(`https://www.wikidata.org/wiki/Special:EntityData/${match.id}.json`);
        const entity = entityJson?.entities?.[match.id];
        if (!entity) continue;

        const coordinates = wikidataCoordinates(entity);
        if (!isCloseEnough(place, coordinates)) continue;

        const fileName = wikidataClaimValue(entity, "P18");
        if (!fileName) continue;
        const image = await this.commonsImageFromFile(place, fileName);
        if (!image) continue;
        return {
          ...image,
          sourceUrl: `https://www.wikidata.org/wiki/${match.id}`,
          provider: "wikidata",
        };
      }
    }

    return null;
  }

  async fromCommons(place) {
    for (const query of queryCandidatesFor(place)) {
      const params = new URLSearchParams({
        action: "query",
        format: "json",
        origin: "*",
        generator: "search",
        gsrnamespace: "6",
        gsrlimit: "12",
        gsrsearch: query,
        prop: "imageinfo",
        iiprop: "url|mime|size|extmetadata",
        iiurlwidth: "1200",
      });
      const json = await safeJson(commonsApiUrl, params);
      const candidate = bestCandidate(
        Object.values(json?.query?.pages || {}).map((page) => imageFromCommonsPage(place, page)),
      );
      if (candidate) return candidate;
    }

    return null;
  }

  async commonsImageFromFile(place, fileName) {
    const title = fileName.startsWith("File:") ? fileName : `File:${fileName}`;
    const params = new URLSearchParams({
      action: "query",
      format: "json",
      origin: "*",
      titles: title,
      prop: "imageinfo",
      iiprop: "url|mime|size|extmetadata",
      iiurlwidth: "1200",
    });
    const json = await safeJson(commonsApiUrl, params);
    return bestCandidate(Object.values(json?.query?.pages || {}).map((page) => imageFromCommonsPage(place, page)));
  }
}

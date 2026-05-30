import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

const userAgent = "IndianTourismImageEnricher/1.0 (local tourism app)";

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

const isCloseEnough = (place, coordinates = {}) => {
  if (!coordinates.lat || !coordinates.lon) return true;
  const latDelta = Math.abs(Number(coordinates.lat) - place.latitude);
  const lonDelta = Math.abs(Number(coordinates.lon) - place.longitude);
  return latDelta <= 1.5 && lonDelta <= 1.5;
};

const firstImageInfo = (pages = {}) => {
  for (const page of Object.values(pages)) {
    const info = page.imageinfo?.[0];
    const url = info?.thumburl || info?.url;
    if (url && /^https?:\/\//i.test(url)) {
      return {
        imageUrl: url,
        imageSource: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(page.title.replace(/^File:/, ""))}`,
      };
    }
  }
  return null;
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
        hasRealImage: true,
      };
    }

    const cached = this.cache.images[place.id];
    if (cached?.imageUrl) {
      return {
        imageUrl: cached.imageUrl,
        imageSource: cached.imageSource || cached.sourceUrl || "",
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

    const found = (await this.fromWikipedia(place)) || (await this.fromCommons(place));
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
    const titles = [
      place.name,
      `${place.name}, ${place.state}`,
      `${place.name}, India`,
    ];

    for (const title of titles) {
      const response = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`, {
        headers: { "User-Agent": userAgent },
      });
      if (!response.ok) continue;
      const summary = await response.json();
      if (!isCloseEnough(place, summary.coordinates)) continue;
      const imageUrl = summary.originalimage?.source || summary.thumbnail?.source;
      if (!imageUrl) continue;
      return {
        imageUrl,
        imageSource: summary.content_urls?.desktop?.page || imageUrl,
        sourceUrl: summary.content_urls?.desktop?.page || "",
      };
    }

    return null;
  }

  async fromCommons(place) {
    const query = `${place.name} ${place.state} India`;
    const params = new URLSearchParams({
      action: "query",
      format: "json",
      origin: "*",
      generator: "search",
      gsrnamespace: "6",
      gsrlimit: "6",
      gsrsearch: query,
      prop: "imageinfo",
      iiprop: "url",
      iiurlwidth: "900",
    });
    const response = await fetch(`https://commons.wikimedia.org/w/api.php?${params.toString()}`, {
      headers: { "User-Agent": userAgent },
    });
    if (!response.ok) return null;
    const json = await response.json();
    return firstImageInfo(json.query?.pages);
  }
}

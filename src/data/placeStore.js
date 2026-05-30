import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { placeCreateSchema, placesFileSchema, placeSchema } from "../validation/placeSchemas.js";
import { uniqueSlug } from "../utils/slug.js";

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

const normalizePlace = (place, usedSlugs) => {
  const slug = uniqueSlug(place.slug || place.name, usedSlugs);
  return placeSchema.parse({
    ...place,
    slug,
    updatedAt: place.updatedAt || new Date().toISOString(),
  });
};

export class PlaceStore {
  constructor({ baseDataPath, featuredDataPath, customDataPath }) {
    this.baseDataPath = baseDataPath;
    this.featuredDataPath = featuredDataPath;
    this.customDataPath = customDataPath;
    this.loadedAt = null;
    this.places = [];
    this.placeMap = new Map();
  }

  async load() {
    const usedSlugs = new Set();
    const featured = placesFileSchema.parse(
      await readJson(this.featuredDataPath, {
        generatedAt: new Date().toISOString(),
        source: "featured fallback",
        places: [],
      }),
    );
    const base = placesFileSchema.parse(
      await readJson(this.baseDataPath, {
        generatedAt: new Date().toISOString(),
        source: "empty base",
        places: [],
      }),
    );
    const custom = placesFileSchema.parse(
      await readJson(this.customDataPath, {
        generatedAt: new Date().toISOString(),
        source: "user saved places",
        places: [],
      }),
    );

    const byNameAndLocation = new Map();
    const allPlaces = [...featured.places, ...base.places, ...custom.places].map((place) =>
      normalizePlace(place, usedSlugs),
    );

    for (const place of allPlaces) {
      const key = `${place.name.toLowerCase()}|${place.state.toLowerCase()}|${place.latitude.toFixed(2)}|${place.longitude.toFixed(2)}`;
      if (!byNameAndLocation.has(key)) {
        byNameAndLocation.set(key, place);
      }
    }

    this.places = [...byNameAndLocation.values()].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    this.placeMap = new Map(this.places.map((place) => [place.id, place]));
    this.loadedAt = new Date();
    return this;
  }

  all() {
    return this.places;
  }

  find(id) {
    return this.placeMap.get(id) || this.places.find((place) => place.slug === id);
  }

  facets() {
    const countBy = (key) => {
      const counts = new Map();
      for (const place of this.places) {
        const value = place[key] || "Unknown";
        counts.set(value, (counts.get(value) || 0) + 1);
      }
      return [...counts.entries()]
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    };

    return {
      categories: countBy("category"),
      states: countBy("state").slice(0, 80),
      regions: countBy("region"),
    };
  }

  stats() {
    const withImages = this.places.filter((place) => Boolean(place.imageUrl)).length;
    return {
      total: this.places.length,
      withImages,
      categories: this.facets().categories.length,
      updatedAt: this.loadedAt?.toISOString() || new Date().toISOString(),
    };
  }

  async create(input) {
    const parsed = placeCreateSchema.parse(input);
    const usedSlugs = new Set(this.places.map((place) => place.slug));
    const place = placeSchema.parse({
      ...parsed,
      id: `custom-${randomUUID()}`,
      slug: uniqueSlug(parsed.name, usedSlugs),
      score: 78,
      updatedAt: new Date().toISOString(),
    });

    const custom = placesFileSchema.parse(
      await readJson(this.customDataPath, {
        generatedAt: new Date().toISOString(),
        source: "user saved places",
        places: [],
      }),
    );

    custom.generatedAt = new Date().toISOString();
    custom.places.unshift(place);
    await atomicWriteJson(this.customDataPath, custom);
    await this.load();
    return place;
  }
}

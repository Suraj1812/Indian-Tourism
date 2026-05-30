import { z } from "zod";

export const CATEGORIES = [
  "Heritage",
  "Nature",
  "Spiritual",
  "Beach",
  "Adventure",
  "City",
  "Wildlife",
  "Culture",
  "Food",
  "Place",
];

const text = (max = 240) => z.string().trim().min(1).max(max);
const optionalText = (max = 5000) => z.string().trim().max(max).optional().default("");
const localOrRemoteUrl = z
  .string()
  .trim()
  .refine((value) => value === "" || value.startsWith("/") || /^https?:\/\//i.test(value), {
    message: "Expected a local path or http(s) URL",
  });

export const placeSchema = z.object({
  id: text(80),
  slug: z.string().trim().min(1).max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  name: text(160),
  state: text(120),
  region: text(80).optional().default("India"),
  category: z.enum(CATEGORIES).default("Place"),
  type: text(120).optional().default("place"),
  description: optionalText(600),
  detail: optionalText(3000),
  latitude: z.number().min(6).max(38),
  longitude: z.number().min(68).max(98),
  bestSeason: z.string().trim().max(80).optional().default("Year round"),
  days: z.number().int().min(1).max(30).optional().default(2),
  budget: z.number().int().min(0).max(1000000).optional().default(15000),
  imageUrl: localOrRemoteUrl.optional().default(""),
  sourceUrl: localOrRemoteUrl.optional().default(""),
  imageSource: localOrRemoteUrl.optional().default(""),
  wikidataId: z.string().trim().max(40).optional().default(""),
  score: z.number().min(0).max(100).optional().default(50),
  updatedAt: z.string().datetime().optional(),
});

export const placesFileSchema = z.object({
  generatedAt: z.string(),
  source: z.string(),
  places: z.array(placeSchema),
});

export const placeCreateSchema = z.object({
  name: text(160),
  state: text(120),
  region: text(80).optional().default("India"),
  category: z.enum(CATEGORIES).default("Place"),
  type: text(120).optional().default("place"),
  description: optionalText(600),
  detail: optionalText(3000),
  latitude: z.coerce.number().min(6).max(38),
  longitude: z.coerce.number().min(68).max(98),
  bestSeason: z.string().trim().max(80).optional().default("Year round"),
  days: z.coerce.number().int().min(1).max(30).optional().default(2),
  budget: z.coerce.number().int().min(0).max(1000000).optional().default(15000),
  imageUrl: localOrRemoteUrl.optional().default(""),
  sourceUrl: localOrRemoteUrl.optional().default(""),
  imageSource: localOrRemoteUrl.optional().default(""),
});

export const searchQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(""),
  category: z.string().trim().max(80).optional().default("All"),
  state: z.string().trim().max(120).optional().default("All"),
  region: z.string().trim().max(80).optional().default("All"),
  hasImage: z
    .enum(["true", "false", ""])
    .optional()
    .default("")
    .transform((value) => value === "true"),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(24),
  sort: z.enum(["relevance", "name", "score"]).optional().default("relevance"),
});

export const suggestQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(""),
  limit: z.coerce.number().int().min(1).max(20).optional().default(8),
});

export const wikipediaScrapeSchema = z.object({
  title: text(180),
  category: z.enum(CATEGORIES).optional().default("Place"),
  state: z.string().trim().max(120).optional().default("India"),
  region: z.string().trim().max(80).optional().default("India"),
});

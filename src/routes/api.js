import { Router } from "express";
import { ZodError } from "zod";
import { requireAdminKey, asyncRoute } from "./middleware.js";
import { searchQuerySchema, placeCreateSchema, wikipediaScrapeSchema } from "../validation/placeSchemas.js";
import { fetchWikipediaPlace } from "../services/wikipediaService.js";

const publicPlace = (place) => ({
  id: place.id,
  slug: place.slug,
  name: place.name,
  state: place.state,
  region: place.region,
  category: place.category,
  type: place.type,
  description: place.description,
  detail: place.detail,
  latitude: place.latitude,
  longitude: place.longitude,
  bestSeason: place.bestSeason,
  days: place.days,
  budget: place.budget,
  imageUrl: place.imageUrl,
  sourceUrl: place.sourceUrl,
  imageSource: place.imageSource,
  score: place.score,
});

export const createApiRouter = ({ placeService, adminApiKey }) => {
  const router = Router();
  const adminOnly = requireAdminKey(adminApiKey);

  router.get("/stats", (_request, response) => {
    response.json(placeService.stats());
  });

  router.get("/facets", (_request, response) => {
    response.json(placeService.facets());
  });

  router.get(
    "/search",
    asyncRoute(async (request, response) => {
      const query = searchQuerySchema.parse(request.query);
      const result = placeService.search(query);
      response.json({
        ...result,
        results: result.results.map(publicPlace),
      });
    }),
  );

  router.get("/places/:id", (request, response) => {
    const place = placeService.find(request.params.id);
    if (!place) return response.status(404).json({ error: "Place not found" });
    return response.json(publicPlace(place));
  });

  router.post(
    "/places",
    adminOnly,
    asyncRoute(async (request, response) => {
      const input = placeCreateSchema.parse(request.body);
      const place = await placeService.create(input);
      response.status(201).json(publicPlace(place));
    }),
  );

  router.post(
    "/scrape/wikipedia",
    adminOnly,
    asyncRoute(async (request, response) => {
      const input = wikipediaScrapeSchema.parse(request.body);
      const scraped = await fetchWikipediaPlace(input);
      const place = await placeService.create(scraped);
      response.status(201).json(publicPlace(place));
    }),
  );

  router.use((error, _request, response, next) => {
    if (response.headersSent) return next(error);
    if (error instanceof ZodError) {
      return response.status(422).json({
        error: "Validation failed",
        issues: error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      });
    }
    return next(error);
  });

  return router;
};

import { Router } from "express";
import { ZodError } from "zod";
import { requireAdminKey, asyncRoute } from "./middleware.js";
import { searchQuerySchema, placeCreateSchema, suggestQuerySchema, wikipediaScrapeSchema } from "../validation/placeSchemas.js";
import { fetchWikipediaPlace } from "../services/wikipediaService.js";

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
        results: result.results.map((place) => placeService.present(place)),
      });
    }),
  );

  router.get(
    "/suggest",
    asyncRoute(async (request, response) => {
      const query = suggestQuerySchema.parse(request.query);
      response.json({
        results: placeService.suggest(query).map((place) => placeService.present(place)),
      });
    }),
  );

  router.get("/places/:id", (request, response) => {
    const place = placeService.find(request.params.id);
    if (!place) return response.status(404).json({ error: "Place not found" });
    return response.json(placeService.present(place));
  });

  router.post(
    "/places/:id/enrich-image",
    asyncRoute(async (request, response) => {
      const place = await placeService.enrichImage(request.params.id);
      if (!place) return response.status(404).json({ error: "Place not found" });
      return response.json(place);
    }),
  );

  router.post(
    "/places",
    adminOnly,
    asyncRoute(async (request, response) => {
      const input = placeCreateSchema.parse(request.body);
      const place = await placeService.create(input);
      response.status(201).json(placeService.present(place));
    }),
  );

  router.post(
    "/scrape/wikipedia",
    adminOnly,
    asyncRoute(async (request, response) => {
      const input = wikipediaScrapeSchema.parse(request.body);
      const scraped = await fetchWikipediaPlace(input);
      const place = await placeService.create(scraped);
      response.status(201).json(placeService.present(place));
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

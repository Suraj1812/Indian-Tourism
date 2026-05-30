import { Router } from "express";
import { asyncRoute } from "./middleware.js";
import { formatINR, shortNumber } from "../utils/format.js";

export const createPageRouter = ({ placeService }) => {
  const router = Router();

  router.get(
    "/",
    asyncRoute(async (_request, response) => {
      response.render("pages/home", {
        title: "India Tourism",
        stats: placeService.stats(),
        facets: placeService.facets(),
        featured: placeService.featured(8),
        formatINR,
        shortNumber,
      });
    }),
  );

  return router;
};

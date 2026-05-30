import compression from "compression";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createApiRouter } from "./routes/api.js";
import { createPageRouter } from "./routes/pages.js";

const rootDir = path.resolve(fileURLToPath(new URL("..", import.meta.url)));

export const createApp = ({ placeService, adminApiKey = "", logger = true }) => {
  const app = express();

  app.set("view engine", "ejs");
  app.set("views", path.join(rootDir, "views"));
  app.disable("x-powered-by");

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          "script-src": [
            "'self'",
            "'unsafe-inline'",
            "https://cdn.jsdelivr.net",
            "https://unpkg.com",
          ],
          "style-src": [
            "'self'",
            "'unsafe-inline'",
            "https://cdn.jsdelivr.net",
            "https://unpkg.com",
          ],
          "img-src": ["'self'", "data:", "https:", "http:"],
          "connect-src": ["'self'", "https://en.wikipedia.org"],
        },
      },
    }),
  );
  app.use(compression());
  if (logger) app.use(morgan("tiny"));
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true, limit: "1mb" }));
  app.use(express.static(path.join(rootDir, "public"), { maxAge: process.env.NODE_ENV === "production" ? "1d" : 0 }));

  app.get("/health", (_request, response) => {
    response.json({ ok: true, stats: placeService.stats() });
  });

  app.use("/api", createApiRouter({ placeService, adminApiKey }));
  app.use("/", createPageRouter({ placeService }));

  app.use((_request, response) => {
    response.status(404).render("pages/not-found", {
      title: "Not found",
    });
  });

  app.use((error, _request, response, _next) => {
    console.error(error);
    response.status(500).json({
      error: "Server error",
      message: "Something went wrong while handling the request.",
    });
  });

  return app;
};

import { env } from "./config/env.js";
import { PlaceStore } from "./data/placeStore.js";
import { PlaceService } from "./services/placeService.js";
import { ImageService } from "./services/imageService.js";
import { createApp } from "./app.js";

const store = await new PlaceStore({
  baseDataPath: env.baseDataPath,
  featuredDataPath: env.featuredDataPath,
  customDataPath: env.customDataPath,
}).load();

const imageService = await new ImageService({
  imageCachePath: env.imageCachePath,
}).load();
const placeService = new PlaceService(store, imageService);
const app = createApp({
  placeService,
  adminApiKey: env.adminApiKey,
});

app.listen(env.port, () => {
  console.log(`India Tourism running on http://localhost:${env.port}`);
  console.log(`Loaded ${placeService.stats().total.toLocaleString("en-IN")} places`);
});

import { env } from "../src/config/env.js";
import { PlaceStore } from "../src/data/placeStore.js";
import { ImageService } from "../src/services/imageService.js";

const limit = Number(process.env.IMAGE_ENRICH_LIMIT || 80);
const delayMs = Number(process.env.IMAGE_ENRICH_DELAY_MS || 250);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const store = await new PlaceStore({
  baseDataPath: env.baseDataPath,
  featuredDataPath: env.featuredDataPath,
  customDataPath: env.customDataPath,
}).load();

const imageService = await new ImageService({
  imageCachePath: env.imageCachePath,
}).load();

const candidates = store
  .all()
  .filter((place) => !place.imageUrl && !imageService.displayFor(place).hasRealImage)
  .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
  .slice(0, limit);

let found = 0;
for (const [index, place] of candidates.entries()) {
  const image = await imageService.enrich(place);
  if (image.hasRealImage) found += 1;
  console.log(
    `${String(index + 1).padStart(3, "0")}/${candidates.length} ${image.hasRealImage ? "yes" : "no "} ${place.name}`,
  );
  await wait(delayMs);
}

console.log(`Cached ${found} images from ${candidates.length} checked places.`);

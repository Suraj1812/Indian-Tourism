import { mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { PlaceStore } from "../src/data/placeStore.js";
import { ImageService } from "../src/services/imageService.js";
import { PlaceService } from "../src/services/placeService.js";

const fixture = {
  generatedAt: new Date().toISOString(),
  source: "test",
  places: [
    {
      id: "fixture-hampi",
      slug: "hampi",
      name: "Hampi",
      state: "Karnataka",
      region: "South",
      category: "Heritage",
      type: "archaeological site",
      description: "Ruins and temples",
      detail: "UNESCO heritage landscape",
      latitude: 15.335,
      longitude: 76.46,
      bestSeason: "Oct-Feb",
      days: 3,
      budget: 22000,
      imageUrl: "",
      sourceUrl: "https://example.com/hampi",
      imageSource: "",
      score: 91,
    },
  ],
};

const createTestApp = async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "tourism-test-"));
  const featuredPath = path.join(dir, "featured.json");
  const basePath = path.join(dir, "base.json");
  const customPath = path.join(dir, "custom.json");
  const imageCachePath = path.join(dir, "image-cache.json");
  await writeFile(featuredPath, JSON.stringify(fixture));
  await writeFile(basePath, JSON.stringify({ ...fixture, places: [] }));
  await writeFile(customPath, JSON.stringify({ ...fixture, places: [] }));
  await writeFile(imageCachePath, JSON.stringify({ generatedAt: new Date().toISOString(), images: {} }));

  const store = await new PlaceStore({
    baseDataPath: basePath,
    featuredDataPath: featuredPath,
    customDataPath: customPath,
  }).load();
  const imageService = await new ImageService({ imageCachePath }).load();
  const placeService = new PlaceService(store, imageService);
  return createApp({ placeService, logger: false });
};

describe("API", () => {
  let app;

  beforeEach(async () => {
    app = await createTestApp();
  });

  it("returns health status", async () => {
    const response = await request(app).get("/health").expect(200);
    expect(response.body.ok).toBe(true);
    expect(response.body.stats.total).toBe(1);
  });

  it("searches places", async () => {
    const response = await request(app).get("/api/search?q=hampi").expect(200);
    expect(response.body.total).toBe(1);
    expect(response.body.results[0].name).toBe("Hampi");
    expect(response.body.results[0].imageUrl).toContain("/images/featured/");
  });

  it("returns suggestions", async () => {
    const response = await request(app).get("/api/suggest?q=ham&limit=5").expect(200);
    expect(response.body.results[0].name).toBe("Hampi");
  });

  it("validates new places", async () => {
    const response = await request(app)
      .post("/api/places")
      .send({ name: "Bad", state: "Bad", latitude: 0, longitude: 0 })
      .expect(422);
    expect(response.body.error).toBe("Validation failed");
  });
});

import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { PassThrough, Readable, Writable } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

class MockRequest extends Readable {
  constructor({ method = "GET", url = "/", body = null }) {
    const serializedBody = body ? JSON.stringify(body) : "";
    super();
    this.method = method;
    this.url = url;
    this.originalUrl = url;
    this.headers = serializedBody
      ? {
          "content-type": "application/json",
          "content-length": Buffer.byteLength(serializedBody).toString(),
        }
      : {};
    this.socket = new PassThrough();
    this.socket.encrypted = false;
    this.socket.remoteAddress = "127.0.0.1";
    this.connection = this.socket;
    this.serializedBody = serializedBody;
    this.sent = false;
    this.emit = this.emit.bind(this);
    this.on = this.on.bind(this);
    this.once = this.once.bind(this);
    this.pipe = this.pipe.bind(this);
    this.read = this.read.bind(this);
    this.resume = this.resume.bind(this);
    this.pause = this.pause.bind(this);
    this._read = this._read.bind(this);
  }

  _read() {
    if (this.sent) return;
    this.sent = true;
    if (this.serializedBody) this.push(this.serializedBody);
    this.push(null);
  }
}

class MockResponse extends Writable {
  constructor(resolve) {
    super();
    this.statusCode = 200;
    this.headers = {};
    this.chunks = [];
    this.resolve = resolve;
    this.emit = this.emit.bind(this);
    this.on = this.on.bind(this);
    this.once = this.once.bind(this);
    this.setHeader = (name, value) => {
      this.headers[name.toLowerCase()] = value;
    };
    this.getHeader = (name) => this.headers[name.toLowerCase()];
    this.removeHeader = (name) => {
      delete this.headers[name.toLowerCase()];
    };
    this.writeHead = (statusCode, headers = {}) => {
      this.statusCode = statusCode;
      for (const [name, value] of Object.entries(headers)) this.setHeader(name, value);
      return this;
    };
    this.write = (chunk, encoding, callback) => {
      this.chunks.push(Buffer.from(chunk, encoding));
      if (callback) callback();
      return true;
    };
    this.end = (chunk, encoding, callback) => {
      if (chunk) this.chunks.push(Buffer.from(chunk, encoding));
      const text = Buffer.concat(this.chunks).toString("utf8");
      const contentType = this.getHeader("content-type") || "";
      const body = contentType.toString().includes("application/json") && text ? JSON.parse(text) : text;
      this.resolve({
        status: this.statusCode,
        headers: this.headers,
        text,
        body,
      });
      if (callback) callback();
      this.emit("finish");
      return this;
    };
  }

  _write(chunk, _encoding, callback) {
    this.chunks.push(Buffer.from(chunk));
    callback();
  }
}

const inject = (app, options) =>
  new Promise((resolve, reject) => {
    const request = new MockRequest(options);
    const response = new MockResponse(resolve);
    app.handle(request, response, reject);
  });

const okJson = (body) => ({
  ok: true,
  json: async () => body,
});

const notFound = {
  ok: false,
  json: async () => ({}),
};

describe("API", () => {
  let app;

  beforeEach(async () => {
    app = await createTestApp();
  });

  it("returns health status", async () => {
    const response = await inject(app, { url: "/health" });
    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
    expect(response.body.stats.total).toBe(1);
  });

  it("renders the redesigned home page", async () => {
    const response = await inject(app, { url: "/" });
    expect(response.status).toBe(200);
    expect(response.text).toContain("Find places in India.");
    expect(response.text).not.toContain("Featured places");
    expect(response.text).not.toContain("Database tools");
    expect(response.text).not.toContain("Add new places when needed.");
  });

  it("searches places", async () => {
    const response = await inject(app, { url: "/api/search?q=hampi" });
    expect(response.status).toBe(200);
    expect(response.body.total).toBe(1);
    expect(response.body.results[0].name).toBe("Hampi");
    expect(response.body.results[0].imageUrl).toContain("/images/featured/");
  });

  it("returns suggestions", async () => {
    const response = await inject(app, { url: "/api/suggest?q=ham&limit=5" });
    expect(response.status).toBe(200);
    expect(response.body.results[0].name).toBe("Hampi");
  });

  it("validates new places", async () => {
    const response = await inject(app, {
      method: "POST",
      url: "/api/places",
      body: { name: "Bad", state: "Bad", latitude: 0, longitude: 0 },
    });
    expect(response.status).toBe(422);
    expect(response.body.error).toBe("Validation failed");
  });
});

describe("ImageService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("falls through to Wikipedia search and caches the real image", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "tourism-image-test-"));
    const imageCachePath = path.join(dir, "cache.json");
    const service = await new ImageService({ imageCachePath }).load();
    const imagePlace = fixture.places[0];

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url) => {
        const href = url.toString();
        if (href.includes("/api/rest_v1/page/summary/")) return notFound;
        if (href.startsWith("https://en.wikipedia.org/w/api.php")) {
          return okJson({
            query: {
              pages: {
                "1": {
                  title: "Hampi",
                  description: "archaeological site in Karnataka, India",
                  fullurl: "https://en.wikipedia.org/wiki/Hampi",
                  thumbnail: {
                    source: "https://upload.wikimedia.org/wikipedia/commons/hampi-temple.jpg",
                  },
                  coordinates: [{ lat: 15.335, lon: 76.46 }],
                },
              },
            },
          });
        }
        return notFound;
      }),
    );

    const image = await service.enrich(imagePlace);
    const cache = JSON.parse(await readFile(imageCachePath, "utf8"));

    expect(image.hasRealImage).toBe(true);
    expect(image.imageUrl).toContain("hampi-temple.jpg");
    expect(cache.images[imagePlace.id].provider).toBe("wikipedia-search");
  });

  it("prefers a place photo over maps and icon-like Commons results", async () => {
    const service = await new ImageService({ imageCachePath: path.join(os.tmpdir(), "unused-cache.json") }).load();
    const imagePlace = fixture.places[0];

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        okJson({
          query: {
            pages: {
              "1": {
                title: "File:Karnataka locator map.svg",
                imageinfo: [
                  {
                    thumburl: "https://upload.wikimedia.org/wikipedia/commons/thumb/map.svg/1200px-map.svg.png",
                    mime: "image/svg+xml",
                    width: 1200,
                    height: 900,
                  },
                ],
              },
              "2": {
                title: "File:Hampi Virupaksha Temple Karnataka India.jpg",
                imageinfo: [
                  {
                    thumburl: "https://upload.wikimedia.org/wikipedia/commons/hampi-virupaksha.jpg",
                    mime: "image/jpeg",
                    width: 1600,
                    height: 900,
                    extmetadata: {
                      ImageDescription: {
                        value: "Virupaksha Temple at Hampi in Karnataka, India",
                      },
                    },
                  },
                ],
              },
            },
          },
        }),
      ),
    );

    const image = await service.fromCommons(imagePlace);
    expect(image.imageUrl).toContain("hampi-virupaksha.jpg");
  });
});

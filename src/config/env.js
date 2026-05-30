import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const railwayVolume = process.env.RAILWAY_VOLUME_MOUNT_PATH || "";

export const env = {
  rootDir,
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT || 3000),
  adminApiKey: process.env.ADMIN_API_KEY || "",
  baseDataPath: path.join(rootDir, "data", "places.json"),
  featuredDataPath: path.join(rootDir, "data", "featured-places.json"),
  imageCachePath:
    process.env.IMAGE_CACHE_PATH ||
    (railwayVolume ? path.join(railwayVolume, "tourism-image-cache.json") : path.join(rootDir, "data", "image-cache.json")),
  customDataPath:
    process.env.DB_PATH ||
    (railwayVolume
      ? path.join(railwayVolume, "tourism-custom-places.json")
      : path.join(rootDir, "data", "custom-places.json")),
};

export const isProduction = env.nodeEnv === "production";

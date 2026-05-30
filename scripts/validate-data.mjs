import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { placesFileSchema } from "../src/validation/placeSchemas.js";

const rootDir = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const files = ["data/featured-places.json", "data/places.json"];

let total = 0;
for (const file of files) {
  const filePath = path.join(rootDir, file);
  const data = JSON.parse(await readFile(filePath, "utf8"));
  const parsed = placesFileSchema.parse(data);
  total += parsed.places.length;
  console.log(`${file}: ${parsed.places.length.toLocaleString("en-IN")} places valid`);
}

if (total < 10008) {
  throw new Error(`Expected at least 10,008 places including featured records, got ${total}`);
}

console.log(`Total valid records: ${total.toLocaleString("en-IN")}`);

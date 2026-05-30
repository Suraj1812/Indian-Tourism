import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { unzipSync } from "fflate";
import { classifyCategory, estimateBudget, estimateTripDays, inferBestSeason } from "../src/services/categoryService.js";
import { placeSchema } from "../src/validation/placeSchemas.js";
import { uniqueSlug } from "../src/utils/slug.js";

const rootDir = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const cacheDir = path.join(rootDir, ".cache", "geonames");
const dataDir = path.join(rootDir, "data");
const outputPath = path.join(dataDir, "places.json");
const seedLimit = Number(process.env.SEED_LIMIT || 12000);
const userAgent = "IndianTourismSeeder/1.0 (local Railway tourism database)";

const urls = {
  indiaZip: "https://download.geonames.org/export/dump/IN.zip",
  featureCodes: "https://download.geonames.org/export/dump/featureCodes_en.txt",
  admin1: "https://download.geonames.org/export/dump/admin1CodesASCII.txt",
};

const featureClassWeight = {
  S: 40,
  T: 32,
  H: 30,
  L: 28,
  V: 24,
  P: 22,
  A: 14,
};

const importantFeatureCodeWeight = {
  PPLC: 40,
  PPLA: 34,
  PPLA2: 28,
  PPLA3: 22,
  PPL: 16,
  PPLX: 12,
  MT: 34,
  PK: 34,
  HLL: 28,
  VAL: 28,
  ISL: 28,
  LK: 28,
  STM: 22,
  WTRF: 34,
  FRST: 20,
  PRK: 34,
  RES: 26,
  HSTS: 42,
  MNMT: 42,
  PAL: 40,
  CAVE: 34,
  TMB: 36,
  MUS: 30,
};

const downloadText = async (url) => {
  const response = await fetch(url, { headers: { "User-Agent": userAgent } });
  if (!response.ok) throw new Error(`Download failed ${response.status}: ${url}`);
  return response.text();
};

const downloadBytes = async (url) => {
  const response = await fetch(url, { headers: { "User-Agent": userAgent } });
  if (!response.ok) throw new Error(`Download failed ${response.status}: ${url}`);
  return new Uint8Array(await response.arrayBuffer());
};

const cached = async (fileName, downloader) => {
  await mkdir(cacheDir, { recursive: true });
  const filePath = path.join(cacheDir, fileName);
  try {
    return await readFile(filePath);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    const content = await downloader();
    await writeFile(filePath, content);
    return content;
  }
};

const parseFeatureCodes = (text) => {
  const map = new Map();
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    const [code, name] = line.split("\t");
    map.set(code, name);
  }
  return map;
};

const parseAdmin1 = (text) => {
  const map = new Map();
  for (const line of text.split("\n")) {
    if (!line.startsWith("IN.")) continue;
    const [code, name, asciiName] = line.split("\t");
    map.set(code.replace("IN.", ""), asciiName || name);
  }
  return map;
};

const unpackIndiaRows = (zipBytes) => {
  const entries = unzipSync(zipBytes);
  const entry = entries["IN.txt"];
  if (!entry) throw new Error("IN.txt was not found inside GeoNames zip");
  return new TextDecoder().decode(entry).split("\n").filter(Boolean);
};

const scorePlace = ({ featureClass, featureCode, population, name, alternates, imageUrl }) => {
  const populationScore = population > 0 ? Math.min(32, Math.log10(population + 1) * 5) : 0;
  const alternateScore = alternates ? Math.min(12, alternates.split(",").length / 10) : 0;
  const nameScore = /fort|temple|palace|beach|lake|falls|waterfall|park|cave|museum|ghat|mahal|tomb|monastery|mosque|church/i.test(
    name,
  )
    ? 16
    : 0;
  return Math.min(
    100,
    Math.round(
      (featureClassWeight[featureClass] || 10) +
        (importantFeatureCodeWeight[featureCode] || 0) +
        populationScore +
        alternateScore +
        nameScore +
        (imageUrl ? 8 : 0),
    ),
  );
};

const buildPlace = (row, featureCodes, admin1, usedSlugs) => {
  const [
    geonameId,
    name,
    asciiName,
    alternates,
    latitudeRaw,
    longitudeRaw,
    featureClass,
    featureCode,
    countryCode,
    ,
    admin1Code,
    admin2Code,
    ,
    ,
    populationRaw,
    elevationRaw,
    ,
    timezone,
    modifiedAt,
  ] = row.split("\t");

  if (countryCode !== "IN") return null;
  if (!["A", "H", "L", "P", "S", "T", "V"].includes(featureClass)) return null;

  const latitude = Number(latitudeRaw);
  const longitude = Number(longitudeRaw);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (latitude < 6 || latitude > 38 || longitude < 68 || longitude > 98) return null;

  const featureKey = `${featureClass}.${featureCode}`;
  const type = featureCodes.get(featureKey) || featureCode || "place";
  const state = admin1.get(admin1Code) || admin2Code || "India";
  const category = classifyCategory(name, asciiName, type, featureCode);
  const population = Number(populationRaw || 0);
  const score = scorePlace({ featureClass, featureCode, population, name, alternates });
  const slug = uniqueSlug(asciiName || name, usedSlugs);
  const elevation = Number(elevationRaw || 0);
  const elevationText = elevation ? ` Elevation is about ${elevation} metres.` : "";
  const populationText = population ? ` Population signal: ${population.toLocaleString("en-IN")}.` : "";

  return placeSchema.parse({
    id: `geonames-${geonameId}`,
    slug,
    wikidataId: "",
    name: asciiName || name,
    state,
    region: timezone || "India",
    category,
    type,
    description: `${asciiName || name} is a ${type.toLowerCase()} in ${state}, India.`,
    detail: `${asciiName || name} is indexed by GeoNames as a ${type.toLowerCase()} in ${state}, India, with verified coordinates ${latitude.toFixed(
      5,
    )}, ${longitude.toFixed(5)}.${elevationText}${populationText}`,
    latitude,
    longitude,
    bestSeason: inferBestSeason(state, category),
    days: estimateTripDays(category),
    budget: estimateBudget(category, score),
    imageUrl: "",
    sourceUrl: `https://www.geonames.org/${geonameId}`,
    imageSource: "",
    score,
    updatedAt: modifiedAt ? `${modifiedAt}T00:00:00.000Z` : new Date().toISOString(),
  });
};

const run = async () => {
  await mkdir(dataDir, { recursive: true });

  const [zipBytes, featureCodeText, adminText] = await Promise.all([
    cached("IN.zip", () => downloadBytes(urls.indiaZip)),
    cached("featureCodes_en.txt", async () => Buffer.from(await downloadText(urls.featureCodes))),
    cached("admin1CodesASCII.txt", async () => Buffer.from(await downloadText(urls.admin1))),
  ]);

  const rows = unpackIndiaRows(zipBytes);
  const featureCodes = parseFeatureCodes(featureCodeText.toString("utf8"));
  const admin1 = parseAdmin1(adminText.toString("utf8"));
  const usedSlugs = new Set();
  const places = rows
    .map((row) => buildPlace(row, featureCodes, admin1, usedSlugs))
    .filter(Boolean)
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .slice(0, seedLimit);

  if (places.length < 10000) {
    throw new Error(`Expected at least 10,000 places, got ${places.length}`);
  }

  await writeFile(
    outputPath,
    `${JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        source: "GeoNames IN dump with derived tourism categories and source URLs",
        places,
      },
      null,
      2,
    )}\n`,
  );

  console.log(`Seeded ${places.length.toLocaleString("en-IN")} places to ${outputPath}`);
};

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

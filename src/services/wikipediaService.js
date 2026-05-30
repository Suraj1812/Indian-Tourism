import { classifyCategory, estimateBudget, estimateTripDays, inferBestSeason } from "./categoryService.js";

const userAgent = "IndianTourismApp/1.0 (local Railway-ready tourism database)";

export const fetchWikipediaPlace = async ({ title, category, state, region }) => {
  const response = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`, {
    headers: { "User-Agent": userAgent },
  });

  if (!response.ok) {
    throw new Error(`Wikipedia returned ${response.status}`);
  }

  const summary = await response.json();
  const coords = summary.coordinates || {};
  const inferredCategory =
    category === "Place"
      ? classifyCategory(summary.title, summary.description, summary.extract)
      : category;
  const score = 70 + (summary.originalimage?.source ? 10 : 0) + (summary.content_urls?.desktop?.page ? 10 : 0);

  return {
    name: summary.title,
    state,
    region,
    category: inferredCategory,
    type: summary.description || "place",
    description: summary.description || summary.extract?.slice(0, 220) || "Tourism place in India",
    detail: summary.extract || "",
    latitude: Number(coords.lat),
    longitude: Number(coords.lon),
    bestSeason: inferBestSeason(state, inferredCategory),
    days: estimateTripDays(inferredCategory),
    budget: estimateBudget(inferredCategory, score),
    imageUrl: summary.originalimage?.source || summary.thumbnail?.source || "",
    sourceUrl: summary.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encodeURIComponent(title)}`,
    imageSource: summary.originalimage?.source || summary.thumbnail?.source || "",
  };
};

import FlexSearch from "flexsearch";

const searchableText = (place) =>
  [
    place.name,
    place.state,
    place.region,
    place.category,
    place.type,
    place.description,
    place.detail,
    place.bestSeason,
  ]
    .filter(Boolean)
    .join(" ");

const flattenSearchResults = (results) => {
  const ids = [];
  const seen = new Set();
  for (const fieldResult of results) {
    for (const id of fieldResult.result || []) {
      if (seen.has(id)) continue;
      seen.add(id);
      ids.push(id);
    }
  }
  return ids;
};

const matchesImageFilter = (place, hasImage) => {
  if (!hasImage) return true;
  if (typeof hasImage === "function") return hasImage(place);
  return Boolean(place.imageUrl);
};

export class PlaceSearch {
  constructor(places) {
    this.places = places;
    this.placeMap = new Map(places.map((place) => [place.id, place]));
    this.index = new FlexSearch.Document({
      tokenize: "forward",
      cache: 100,
      document: {
        id: "id",
        index: ["name", "state", "region", "category", "type", "description", "detail", "keywords"],
      },
    });

    for (const place of places) {
      this.index.add({
        ...place,
        keywords: searchableText(place),
      });
    }
  }

  search({ q = "", category = "All", state = "All", region = "All", hasImage = false, sort = "relevance", page = 1, limit = 24 }) {
    const cleanQuery = q.trim();
    const candidateIds = cleanQuery
      ? flattenSearchResults(this.index.search(cleanQuery, { limit: Math.max(limit * page * 4, 250) }))
      : this.places.map((place) => place.id);

    let results = candidateIds
      .map((id) => this.placeMap.get(id))
      .filter(Boolean)
      .filter((place) => category === "All" || place.category === category)
      .filter((place) => state === "All" || place.state === state)
      .filter((place) => region === "All" || place.region === region)
      .filter((place) => matchesImageFilter(place, hasImage));

    if (!cleanQuery) {
      results = this.places
        .filter((place) => category === "All" || place.category === category)
        .filter((place) => state === "All" || place.state === state)
        .filter((place) => region === "All" || place.region === region)
        .filter((place) => matchesImageFilter(place, hasImage));
    }

    if (sort === "name") {
      results.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sort === "score" || !cleanQuery) {
      results.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    }

    const total = results.length;
    const start = (page - 1) * limit;
    const pageResults = results.slice(start, start + limit);

    return {
      total,
      page,
      limit,
      pages: Math.max(1, Math.ceil(total / limit)),
      results: pageResults,
    };
  }
}

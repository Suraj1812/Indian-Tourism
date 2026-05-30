import { describe, expect, it } from "vitest";
import { PlaceSearch } from "../src/search/placeSearch.js";

const places = [
  {
    id: "1",
    slug: "taj-mahal",
    name: "Taj Mahal",
    state: "Uttar Pradesh",
    region: "North",
    category: "Heritage",
    type: "mausoleum",
    description: "Marble monument in Agra",
    detail: "Sunrise heritage route",
    latitude: 27.17,
    longitude: 78.04,
    bestSeason: "Oct-Mar",
    days: 2,
    budget: 18000,
    imageUrl: "/images/featured/taj-mahal.jpg",
    sourceUrl: "https://example.com/taj",
    imageSource: "",
    score: 100,
  },
  {
    id: "2",
    slug: "goa",
    name: "Goa",
    state: "Goa",
    region: "West",
    category: "Beach",
    type: "state",
    description: "Coastal beaches",
    detail: "Seafood and churches",
    latitude: 15.49,
    longitude: 73.82,
    bestSeason: "Nov-Feb",
    days: 4,
    budget: 36000,
    imageUrl: "",
    sourceUrl: "https://example.com/goa",
    imageSource: "",
    score: 90,
  },
];

describe("PlaceSearch", () => {
  it("finds places by text", () => {
    const search = new PlaceSearch(places);
    const result = search.search({ q: "marble", page: 1, limit: 10 });
    expect(result.total).toBe(1);
    expect(result.results[0].name).toBe("Taj Mahal");
  });

  it("filters by category and image availability", () => {
    const search = new PlaceSearch(places);
    const result = search.search({
      q: "",
      category: "Heritage",
      state: "All",
      region: "All",
      hasImage: true,
      page: 1,
      limit: 10,
    });
    expect(result.results.map((place) => place.slug)).toEqual(["taj-mahal"]);
  });

  it("allows cached image predicates for image availability", () => {
    const search = new PlaceSearch(places);
    const result = search.search({
      q: "",
      category: "All",
      state: "All",
      region: "All",
      hasImage: (place) => place.slug === "goa",
      page: 1,
      limit: 10,
    });

    expect(result.results.map((place) => place.slug)).toEqual(["goa"]);
  });
});

import { PlaceSearch } from "../search/placeSearch.js";

export class PlaceService {
  constructor(store, imageService = null) {
    this.store = store;
    this.imageService = imageService;
    this.refreshIndex();
  }

  refreshIndex() {
    this.searchIndex = new PlaceSearch(this.store.all());
  }

  stats() {
    const stats = this.store.stats();
    return {
      ...stats,
      visualCoverage: stats.total,
      verifiedImages: this.store
        .all()
        .filter((place) => this.imageService?.displayFor(place).hasRealImage || place.imageUrl).length,
    };
  }

  facets() {
    return this.store.facets();
  }

  featured(limit = 8) {
    return this.store
      .all()
      .filter((place) => place.id.startsWith("featured-"))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  search(query) {
    const hasImage = query.hasImage
      ? (place) => this.imageService?.displayFor(place).hasRealImage || Boolean(place.imageUrl)
      : false;
    return this.searchIndex.search({
      ...query,
      hasImage,
    });
  }

  suggest({ q = "", limit = 8 }) {
    const result = this.searchIndex.search({
      q,
      category: "All",
      state: "All",
      region: "All",
      hasImage: false,
      sort: q ? "relevance" : "score",
      page: 1,
      limit,
    });
    return result.results;
  }

  find(id) {
    return this.store.find(id);
  }

  present(place) {
    const image = this.imageService?.displayFor(place) || {
      imageUrl: place.imageUrl,
      imageSource: place.imageSource,
      hasRealImage: Boolean(place.imageUrl),
    };

    return {
      id: place.id,
      slug: place.slug,
      name: place.name,
      state: place.state,
      region: place.region,
      category: place.category,
      type: place.type,
      description: place.description,
      detail: place.detail,
      latitude: place.latitude,
      longitude: place.longitude,
      bestSeason: place.bestSeason,
      days: place.days,
      budget: place.budget,
      imageUrl: image.imageUrl,
      sourceUrl: place.sourceUrl || image.sourceUrl || image.imageSource,
      imageSource: image.imageSource || place.imageSource,
      score: place.score,
      hasRealImage: image.hasRealImage,
    };
  }

  async enrichImage(id) {
    const place = this.find(id);
    if (!place) return null;
    const image = await this.imageService?.enrich(place);
    return {
      ...this.present(place),
      imageUrl: image?.imageUrl || this.present(place).imageUrl,
      imageSource: image?.imageSource || this.present(place).imageSource,
      hasRealImage: Boolean(image?.hasRealImage),
    };
  }

  async create(input) {
    const place = await this.store.create(input);
    this.refreshIndex();
    return place;
  }
}

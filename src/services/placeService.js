import { PlaceSearch } from "../search/placeSearch.js";

export class PlaceService {
  constructor(store) {
    this.store = store;
    this.refreshIndex();
  }

  refreshIndex() {
    this.searchIndex = new PlaceSearch(this.store.all());
  }

  stats() {
    return this.store.stats();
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
    return this.searchIndex.search(query);
  }

  find(id) {
    return this.store.find(id);
  }

  async create(input) {
    const place = await this.store.create(input);
    this.refreshIndex();
    return place;
  }
}

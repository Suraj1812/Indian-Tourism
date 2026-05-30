# Indian Tourism DB

Railway-ready Indian tourism search app with a local database, map search, source links, validation, and a scraper path for saving new places.

## What is inside

- 12,000 GeoNames-backed India place records in `data/places.json`
- 8 curated featured records with local Wikimedia images in `data/featured-places.json`
- Express + EJS app with Bootstrap and Leaflet CDNs
- FlexSearch-powered search API
- Zod validation for saved and scraped places
- Wikipedia summary scraper endpoint for future enrichment
- Vitest + Supertest coverage
- Railway config and health check

## Run locally

```bash
npm install
npm run seed
npm run enrich:images
npm run validate
npm start
```

Open `http://localhost:3000`. If port 3000 is busy:

```bash
PORT=3001 npm start
```

## Railway

Railway will run:

```bash
npm start
```

The app reads `PORT` automatically. For persistent user-saved records, mount a Railway volume and set:

```bash
DB_PATH=/data/tourism-custom-places.json
ADMIN_API_KEY=your-secret-key
```

If `ADMIN_API_KEY` is set, save/scrape API calls require the same value through the `x-admin-key` header or the admin key form field.

## Main endpoints

- `GET /health`
- `GET /api/search?q=goa&category=Beach&page=1`
- `GET /api/places/:id`
- `POST /api/places`
- `POST /api/scrape/wikipedia`

## Improve image coverage

Cards always show a local smart fallback image first. For verified, source-backed
photos, run:

```bash
IMAGE_ENRICH_LIMIT=200 npm run enrich:images
```

The app also enriches visible search cards on demand and caches successful
Wikimedia/Wikipedia image results.

## Data sources

- Bulk place seed: [GeoNames India dump](https://download.geonames.org/export/dump/)
- Featured details/images: Wikimedia/Wikipedia sources listed in `data/image-sources.md`

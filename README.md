# catalog-service

A small Bun, Express, Drizzle, and PostgreSQL API for browsing a product catalog.

The service exposes a health check, a paginated product listing, and category counts. Product listing uses keyset cursor pagination, so large result sets can be browsed without slow `OFFSET` queries.

## Tech Stack

- [Bun](https://bun.sh/) for installing dependencies and running scripts
- [Express](https://expressjs.com/) for HTTP routing
- [Drizzle ORM](https://orm.drizzle.team/) for database schema and queries
- [PostgreSQL](https://www.postgresql.org/) as the database
- [Zod](https://zod.dev/) for request and cursor validation
- [Biome](https://biomejs.dev/) for linting
- TypeScript for type safety

## Project Structure

```text
src/
  db/
    index.ts          Database client setup
    schema.ts         Products table definition and indexes
    seed.ts           Product seed script
  lib/
    error.ts          Shared HTTP error classes
    pagination.ts     Cursor encode/decode and query helpers
  middleware/
    error-handler.ts  Central Express error handler
  modules/
    products/
      index.ts        Product routes
      model.ts        Product query and cursor schemas
  index.ts            Express app entry point
```

## Environment Variables

Create a `.env` file in the project root:

```env
PORT=3000
DATABASE_URL=postgresql://postgres:<PASSWORD>@db.<PROJECT_REF>.supabase.co:5432/postgres
```

`DATABASE_URL` is used by Drizzle Kit, the API, and the seed script.

## Setup

Install dependencies:

```bash
bun install
```

Apply the current schema directly to the database:

```bash
bun run db:push
```

Or, if you prefer migrations, generate and run them:

```bash
bun run db:generate
bun run db:migrate
```

Seed the products table:

```bash
bun run db:seed
```

Reset and reseed the products table:

```bash
bun run src/db/seed.ts --reset
```

The seed script creates up to `200,000` deterministic products across these categories:

```text
electronics, home, fashion, beauty, sports, books, toys, grocery, automotive, garden
```

## Running the API

Start the development server with file watching:

```bash
bun run dev
```

Start the server normally:

```bash
bun run start
```

By default, the API listens at:

```text
http://localhost:3000
```

## Testing API Routes

The examples below use `curl`. If you set a different `PORT`, update the base URL.

Set a local shell variable to keep the commands short:

```bash
API=http://localhost:3000
```

### Health Check

```http
GET /health
```

Run:

```bash
curl "$API/health"
```

Expected response:

```json
{
  "status": "OK",
  "timestamp": "2026-06-26T12:00:00.000Z"
}
```

### List Products

```http
GET /products
```

Query parameters:

- `category`: optional category filter
- `limit`: optional page size from `1` to `100`; defaults to `20`
- `cursor`: optional cursor returned from the previous page

Get the first page:

```bash
curl "$API/products?limit=10"
```

Filter by category:

```bash
curl "$API/products?category=electronics&limit=10"
```

Expected response shape:

```json
{
  "data": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "name": "Compact Adapter 1",
      "category": "electronics",
      "price": 1.99,
      "createdAt": "2026-06-26T12:00:00.000Z",
      "updatedAt": "2026-06-26T12:00:00.000Z"
    }
  ],
  "nextCursor": "eyJjYXRlZ29yeSI6bnVsbCwi...",
  "hasMore": true
}
```

Fetch the next page by passing `nextCursor` back as `cursor`:

```bash
curl "$API/products?limit=10&cursor=PASTE_NEXT_CURSOR_HERE"
```

When testing category pagination, keep the same category with the cursor:

```bash
curl "$API/products?category=electronics&limit=10&cursor=PASTE_NEXT_CURSOR_HERE"
```

The API rejects a cursor if it was created for a different category filter. That prevents clients from accidentally skipping or repeating products.

### List Categories

```http
GET /products/categories
```

Run:

```bash
curl "$API/products/categories"
```

Expected response:

```json
[
  {
    "category": "electronics",
    "count": 20000
  }
]
```

### Test Validation Errors

The product list validates query parameters with Zod.

Invalid `limit` values return `400`:

```bash
curl -i "$API/products?limit=0"
curl -i "$API/products?limit=101"
```

Malformed cursors also return `400`:

```bash
curl -i "$API/products?cursor=not-a-valid-cursor"
```

## How It Works

`src/index.ts` creates the Express app, enables JSON parsing, mounts the product router at `/products`, exposes `/health`, and registers the central error handler.

`src/db/index.ts` loads `.env`, requires `DATABASE_URL`, creates the `postgres` client, and passes the schema into Drizzle. Prepared statements are disabled because Supabase transaction poolers can route queries across different database connections.

`src/db/schema.ts` defines the `products` table:

- `id`: UUID primary key
- `name`: product name
- `category`: category name
- `price`: numeric price with two decimal places
- `createdAt`: creation timestamp
- `updatedAt`: update timestamp

The table has indexes for browsing all products and browsing within a category by newest first.

`src/modules/products/index.ts` contains the route handlers:

- `GET /products` validates query parameters, applies optional category filtering, fetches `limit + 1` rows, and returns `nextCursor` only when another page exists.
- `GET /products/categories` groups products by category and returns counts.

`src/lib/pagination.ts` owns cursor behavior. Cursors are JSON objects encoded as Base64URL strings. Each cursor stores:

- the category filter used for the first request
- a snapshot of the newest product visible on page 1
- the `createdAt` and `id` of the last product returned

Products are ordered by:

```text
created_at DESC, id DESC
```

Later pages use the cursor as a keyset condition instead of using `OFFSET`. The snapshot keeps the browsing session stable if newer products are inserted while the client is paging through results.

## Quality Checks

Run TypeScript checks:

```bash
bun run typecheck
```

Run Biome formatting and lint fixes:

```bash
bun run format
bun run lint
```

Run the full project check:

```bash
bun run check
```

## Useful Scripts

```bash
bun run dev          # Start the API in watch mode
bun run start        # Start the API
bun run db:generate  # Generate Drizzle migrations
bun run db:migrate   # Run Drizzle migrations
bun run db:push      # Push schema changes directly
bun run db:seed      # Seed product data
bun run format       # Format files with Biome
bun run lint         # Run Biome checks and safe fixes
bun run typecheck    # Run TypeScript checks
bun run check        # Run Biome checks and TypeScript checks
```

import { sql } from "drizzle-orm";
import { Router } from "express";
import z from "zod";
import { db } from "@/db";
import { products } from "@/db/schema";
import { BadRequestError } from "@/lib/error";
import {
  buildCursorCondition,
  buildSnapshotCondition,
  decodeCursor,
  encodeCursor,
} from "@/lib/pagination";
import { type Cursor, productsSchema } from "@/modules/products/model";

const router: Router = Router();

router.get("/", async (req, res) => {
  const productsValidation = productsSchema.safeParse(req.query);

  if (!productsValidation.success) {
    return res.status(400).json({
      error: "Invalid query parameters",
      details: z.treeifyError(productsValidation.error),
    });
  }

  const { category, limit, cursor } = productsValidation.data;

  // A cursor is an encoded bookmark that says where the next page should start.
  let token: Cursor | null = null;

  if (cursor) {
    try {
      token = decodeCursor(cursor);
    } catch {
      throw new BadRequestError("Invalid or malformed cursor");
    }

    // A cursor is tied to the filter that created it, so it cannot be reused
    // with a different category and accidentally skip or repeat products.
    if (token?.category !== category) {
      throw new BadRequestError("Cursor does not match the requested category");
    }
  }

  // Fetch one extra row so the response can tell the client whether another page exists without running a separate count query.
  const rows = await db.query.products.findMany({
    where: (product, { eq, and }) =>
      and(
        category ? eq(product.category, category) : undefined,
        buildSnapshotCondition(token),
        buildCursorCondition(token),
      ),
    orderBy: ({ createdAt, id }, { desc }) => [desc(createdAt), desc(id)],
    limit: limit + 1,
  });

  // We always query `limit + 1` rows from the database. The extra row tells us whether another page exists.
  //
  // Example (limit = 20):
  //
  // Database returns 21 rows
  // ├─ First 20 → sent to the client
  // └─ 21st     → only used to determine `hasMore`
  //
  // This avoids running an expensive COUNT(*) query on every request.
  const hasMore = rows.length > limit;

  // If another page exists, remove the extra row before sending the response.
  //
  // Example:
  //
  // Database:
  //   21 rows
  //
  // Client receives:
  //   20 rows
  const currentPageProducts = hasMore ? rows.slice(0, limit) : rows;

  // The first product is only needed when creating the initial snapshot
  // for the very first page.
  const firstProduct = currentPageProducts[0];

  // The last product becomes the cursor position for the next page.
  //
  // The next request should continue *after* this product.
  const lastProduct = currentPageProducts[currentPageProducts.length - 1];

  // Snapshot-based pagination keeps the user's browsing session stable.
  //
  // Imagine:
  //
  // User loads page 1
  //
  // Product A (newest)
  // Product B
  // ...
  // Product T
  //
  // While they're reading, someone inserts 50 new products.
  //
  // Without a snapshot:
  //
  // Page 2 could suddenly include those newly inserted products,
  // making the list feel like it's shifting underneath the user.
  //
  // Instead:
  //
  // • The first request captures the newest product visible on page 1.
  // • Every later request reuses that same snapshot.
  // • Anything newer than the snapshot is ignored.
  //
  // This means the user always browses the same logical dataset from beginning to end.
  //
  // If this is the first request, create a new snapshot from the first product returned.
  //
  // Otherwise, reuse the snapshot carried inside the cursor.
  let browseSnapshot = token?.snapshot ?? null;

  if (!browseSnapshot && firstProduct) {
    browseSnapshot = {
      createdAt: firstProduct.createdAt.toISOString(),
      id: firstProduct.id,
    };
  }

  // The next cursor is only created when another page exists.
  //
  // The cursor stores:
  //
  // • category
  //     Prevents using the same cursor with a different category filter.
  //
  // • snapshot
  //     Keeps every page inside the original page-1 dataset.
  //
  // • createdAt + id
  //     Identifies the last product returned so the next query knows exactly where to continue.
  //
  // The cursor is then Base64URL-encoded before being returned to
  // the client.
  //
  // If there are no more products, nextCursor is null, telling the
  // client to stop requesting additional pages.
  const nextCursor =
    hasMore && lastProduct && browseSnapshot
      ? encodeCursor({
          category: category ?? null,
          snapshot: {
            createdAt: browseSnapshot.createdAt,
            id: browseSnapshot.id,
          },
          createdAt: lastProduct.createdAt.toISOString(),
          id: lastProduct.id,
        })
      : null;

  return res.json({
    data: currentPageProducts.map((product) => ({
      id: product.id,
      name: product.name,
      category: product.category,
      price: Number(product.price),
      createdAt: product.createdAt,
      updatedAt: product.updatedAt,
    })),
    nextCursor,
    hasMore,
  });
});

router.get("/categories", async (_req, res) => {
  const rows = await db
    .select({
      category: products.category,
      count: sql<number>`count(*)::int`,
    })
    .from(products)
    .groupBy(products.category)
    .orderBy(products.category);

  return res.json(rows);
});

export { router as products };

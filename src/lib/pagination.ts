import { sql } from "drizzle-orm";
import { products } from "@/db/schema";
import { type Cursor, cursorSchema } from "@/modules/products/model";

/**
 * Convert a cursor object into a Base64URL string.
 *
 * Example:
 *
 * Cursor:
 * {
 *   createdAt: "...",
 *   id: "..."
 * }
 *
 * JSON:
 * '{"createdAt":"...","id":"..."}'
 *
 * Base64URL:
 * 'eyJjcmVhdGVkQXQiOiIuLi4iLCJpZCI6Ii4uLiJ9'
 *
 * This makes the cursor:
 * - compact
 * - URL-safe
 * - easy to send as a query parameter
 */
function encodeCursor(cursor: Cursor) {
	return Buffer.from(JSON.stringify(cursor)).toString("base64url");
}

/**
 * Convert the Base64URL cursor back into a Cursor object.
 *
 * Steps:
 *
 * 1. Decode Base64URL → JSON string
 * 2. Parse JSON string → JavaScript object
 * 3. Validate shape using Zod
 * 4. Return strongly typed Cursor
 */
function decodeCursor(encoded: string) {
	const raw = Buffer.from(encoded, "base64url").toString("utf8");

	return cursorSchema.parse(JSON.parse(raw));
}

/**
 * Build the cursor condition for keyset pagination.
 *
 * Purpose:
 * --------
 * Tell PostgreSQL where the next page should begin.
 *
 * Think of the cursor as a bookmark:
 *
 * Page 1:
 *   Product 10
 *   Product 9
 *   Product 8  ← Last product returned (cursor)
 *
 * Page 2 should begin after Product 8.
 *
 * The generated SQL is roughly:
 *
 *   WHERE (created_at, id) < (cursor.createdAt, cursor.id)
 *
 * Because the results are ordered by:
 *
 *   ORDER BY created_at DESC, id DESC
 *
 * "<" means:
 *   "Give me products that come after the last product
 *    the client already received."
 *
 * If no cursor exists (the first page), no condition is added.
 */
function buildCursorCondition(cursor: Cursor | null) {
	if (!cursor) {
		return undefined;
	}

	return sql`
		(${products.createdAt}, ${products.id})
		<
		(
			${cursor.createdAt}::timestamptz,
			${cursor.id}
		)
	`;
}

/**
 * Build the snapshot boundary for a browsing session.
 *
 * Purpose:
 * --------
 * Keep every page inside the same logical dataset.
 *
 * When page 1 is loaded, the API remembers the newest product visible.
 * This becomes the snapshot.
 *
 * Example:
 *
 * Page 1:
 *   Product 10  ← Snapshot
 *   Product 9
 *   Product 8
 *
 * If new products (11, 12, ...) are inserted afterwards,
 * we do NOT want them appearing on page 2.
 *
 * The generated SQL is roughly:
 *
 *   WHERE (created_at, id)
 *         <= (snapshot.createdAt, snapshot.id)
 *
 * This creates an upper boundary:
 *
 *   ✓ Product 10
 *   ✓ Product 9
 *   ✓ Product 8
 *   ✗ Product 11
 *   ✗ Product 12
 *
 * Together with the cursor condition, this guarantees the user
 * sees a stable catalog from the moment they start browsing
 * until they reach the last page.
 *
 * If this is the first request, no snapshot condition is needed.
 */
function buildSnapshotCondition(cursor: Cursor | null) {
	if (!cursor) {
		return undefined;
	}

	return sql`
		(${products.createdAt}, ${products.id})
		<=
		(
			${cursor.snapshot.createdAt}::timestamptz,
			${cursor.snapshot.id}
		)
	`;
}

export {
	buildCursorCondition,
	buildSnapshotCondition,
	type Cursor,
	cursorSchema,
	decodeCursor,
	encodeCursor,
};

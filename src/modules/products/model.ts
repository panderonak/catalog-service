import { z } from "zod";

const productsSchema = z.object({
	category: z.string().min(1).max(100).optional(),
	limit: z.coerce.number().int().min(1).max(100).default(20),
	cursor: z.string().optional(),
});

type ProductsQuery = z.infer<typeof productsSchema>;

/**
 * Cursor structure.
 *
 * We store the sort key of the last item on the page.
 * We also store the original category filter and first-page snapshot so later
 * pages keep reading from the same stable list.
 *
 * Example:
 * {
 *   category: "electronics",
 *   snapshot: {
 *     createdAt: "2025-06-25T12:30:00.000Z",
 *     id: "550e8400-e29b-41d4-a716-446655440000"
 *   },
 *   createdAt: "2025-06-25T12:30:00.000Z",
 *   id: "550e8400-e29b-41d4-a716-446655440000"
 * }
 *
 * The next query will continue from this exact position.
 */
const cursorSchema = z.object({
	category: z.string().nullable(),
	snapshot: z.object({
		createdAt: z.string(),
		id: z.uuid(),
	}),
	createdAt: z.string(),
	id: z.uuid(),
});

type Cursor = z.infer<typeof cursorSchema>;

export { type Cursor, cursorSchema, type ProductsQuery, productsSchema };

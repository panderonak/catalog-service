import {
	index,
	numeric,
	pgTable,
	text,
	timestamp,
	uuid,
} from "drizzle-orm/pg-core";

export const products = pgTable(
	"products",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		name: text("name").notNull(),
		category: text("category").notNull(),
		price: numeric("price", {
			precision: 10, // Total digits allowed, including cents.
			scale: 2, // Digits after the decimal point.
		}).notNull(),
		createdAt: timestamp("created_at", {
			withTimezone: true,
		})
			.defaultNow()
			.notNull(),
		updatedAt: timestamp("updated_at", { withTimezone: true })
			.defaultNow()
			// Keep updated_at current whenever Drizzle updates this row.
			.$onUpdate(() => new Date())
			.notNull(),
	},
	(table) => [
		// --- Index 1: Full browse, no category filter ---
		// Covers: ORDER BY created_at DESC, id DESC
		index("idx_products_created_at_id").on(
			table.createdAt.desc(),
			table.id.desc(),
		),

		// --- Index 2: Category-filtered browse ---
		// Column order matters:
		//   1. category  → equality filter collapses the search to one partition
		//   2. created_at DESC, id DESC → sort + cursor seek within that partition
		index("idx_products_category_created_at_id").on(
			table.category,
			table.createdAt.desc(),
			table.id.desc(),
		),
	],
);

export type Product = typeof products.$inferSelect;
export type NewProduct = typeof products.$inferInsert;

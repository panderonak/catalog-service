import { sql } from "drizzle-orm";
import { client, db } from "@/db";
import { type NewProduct, products } from "@/db/schema";

// The seed script creates enough predictable data to test pagination at scale.
const TOTAL_PRODUCTS = 200_000;
const BATCH_SIZE = 5_000;
const shouldReset = process.argv.includes("--reset");

// Small word lists are combined with the row number to produce realistic names
// without needing a large fixture file in the repository.
const categories = [
	"electronics",
	"home",
	"fashion",
	"beauty",
	"sports",
	"books",
	"toys",
	"grocery",
	"automotive",
	"garden",
] as const;

const adjectives = [
	"Compact",
	"Premium",
	"Classic",
	"Modern",
	"Smart",
	"Durable",
	"Eco",
	"Portable",
	"Essential",
	"Deluxe",
] as const;

const nouns = [
	"Adapter",
	"Organizer",
	"Jacket",
	"Serum",
	"Trainer",
	"Notebook",
	"Puzzle",
	"Blend",
	"Cleaner",
	"Planter",
] as const;

// Deterministic prices make repeated seed runs easy to reason about.
function priceFor(index: number) {
	const cents = 199 + ((index * 137) % 99_800);
	return (cents / 100).toFixed(2);
}

// Build one product from its index so batches can be generated quickly.
function productFor(index: number, baseTime: number): NewProduct {
	const category = categories[index % categories.length] ?? categories[0];
	const adjective = adjectives[index % adjectives.length] ?? adjectives[0];
	const noun = nouns[index % nouns.length] ?? nouns[0];
	const createdAt = new Date(baseTime - index * 1000);
	const updatedAt = new Date(createdAt.getTime() + (index % 86_400) * 1000);

	return {
		name: `${adjective} ${noun} ${index + 1}`,
		category,
		price: priceFor(index),
		createdAt,
		updatedAt,
	};
}

async function main() {
	console.time("seed");

	if (shouldReset) {
		console.log("Resetting products table...");
		// --reset gives a clean table before rebuilding the full data set.
		await db.execute(sql`truncate table ${products} restart identity`);
	}

	// Make the script idempotent: if rows already exist, only add what is missing.
	const [existing] = await db
		.select({ count: sql<number>`count(*)::int` })
		.from(products);
	const existingCount = existing?.count ?? 0;
	const productsToCreate = Math.max(TOTAL_PRODUCTS - existingCount, 0);

	if (productsToCreate === 0) {
		console.log(
			`Products table already has ${existingCount.toLocaleString()} rows.`,
		);
		return;
	}

	console.log(
		`Inserting ${productsToCreate.toLocaleString()} products to reach ${TOTAL_PRODUCTS.toLocaleString()} rows...`,
	);

	const baseTime = Date.now();

	// Insert in batches so the script does not build all 200k objects in memory.
	for (let start = 0; start < productsToCreate; start += BATCH_SIZE) {
		const batchSize = Math.min(BATCH_SIZE, productsToCreate - start);
		const batch = Array.from({ length: batchSize }, (_, offset) =>
			productFor(existingCount + start + offset, baseTime),
		);

		await db.insert(products).values(batch);

		const inserted = existingCount + start + batchSize;

		console.log(
			`Products rows: ${inserted.toLocaleString()} / ${TOTAL_PRODUCTS.toLocaleString()}`,
		);
	}

	console.log("Seed complete.");
	console.timeEnd("seed");
}

main()
	.catch((error) => {
		console.error("Seed failed:", error);
		process.exitCode = 1;
	})
	.finally(async () => {
		// Seed scripts should close the raw DB client so the process can exit.
		await client.end();
	});

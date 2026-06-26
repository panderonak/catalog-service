import "dotenv/config";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "@/db/schema";

if (!process.env.DATABASE_URL) {
	throw new Error("DATABASE_URL environment variable is required");
}

const client = postgres(process.env.DATABASE_URL, { prepare: false });

const db = drizzle(client, {
	schema,
});

/**
 * Export the raw postgres client if you ever need it.
 *
 * Example:
 *
 * await client.end();
 *
 * Useful for:
 * - Seed scripts
 * - Graceful shutdown
 * - Raw SQL outside Drizzle
 */
export { client, db };

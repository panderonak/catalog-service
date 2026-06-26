import express from "express";
import z from "zod";
import { errorHandler } from "@/middleware/error-handler";
import { products } from "@/modules/products";

const PORT = z.coerce.number().default(3000).parse(process.env.PORT);
// z.coerce converts the env value from a string before validating it as a number.

const app = express();

app.use(express.json());

app.use("/products", products);

app.get("/health", (_req, res) => {
	res.json({
		status: "OK",
		timestamp: new Date().toISOString(),
	});
});

app.use(errorHandler);

app.listen(PORT, () => {
	console.log(`Server is listening on http://localhost:${PORT}`);
});

import type { ErrorRequestHandler } from "express";
import z, { ZodError } from "zod";
import { AppError } from "@/lib/error";

const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
	console.error({
		timestamp: new Date().toISOString(),
		method: req.method,
		path: req.originalUrl,
		err,
	});

	if (err instanceof ZodError) {
		return res.status(400).json({
			error: "Validation failed",
			details: z.treeifyError(err),
		});
	}

	if (err instanceof AppError) {
		return res.status(err.statusCode).json({
			error: err.message,
		});
	}

	return res.status(500).json({
		error: "Internal server error",
	});
};

export { errorHandler };

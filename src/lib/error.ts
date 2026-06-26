class AppError extends Error {
	constructor(
		public readonly statusCode: number,
		message: string,
	) {
		super(message);
		this.name = "HttpError";
	}
}

class BadRequestError extends AppError {
	constructor(message = "Bad request") {
		super(400, message);
	}
}

class NotFoundError extends AppError {
	constructor(message = "Resource not found") {
		super(404, message);
	}
}

export { AppError, BadRequestError, NotFoundError };

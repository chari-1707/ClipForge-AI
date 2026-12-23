import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { logger } from "./logger";

export class AppError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 500,
    public readonly code: string = "INTERNAL_ERROR",
    public readonly details?: unknown
  ) {
    super(message);
    this.name = "AppError";
  }
}

export function unauthorized(message = "Authentication required"): AppError {
  return new AppError(message, 401, "UNAUTHORIZED");
}

export function forbidden(message = "You do not have permission to perform this action"): AppError {
  return new AppError(message, 403, "FORBIDDEN");
}

export function notFound(message = "Resource not found"): AppError {
  return new AppError(message, 404, "NOT_FOUND");
}

export function serviceUnavailable(message: string): AppError {
  return new AppError(message, 503, "SERVICE_UNAVAILABLE");
}

export function handleApiError(error: unknown): NextResponse {
  if (error instanceof AppError) {
    return NextResponse.json(
      {
        error: error.message,
        code: error.code,
        ...(error.details !== undefined ? { details: error.details } : {}),
      },
      { status: error.statusCode }
    );
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: "Validation failed",
        code: "VALIDATION_ERROR",
        details: error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
      { status: 400 }
    );
  }

  logger.error("Unhandled API error", {
    error: error instanceof Error ? error.message : String(error),
    stack: error instanceof Error ? error.stack : undefined,
  });

  return NextResponse.json(
    {
      error: "An unexpected internal error occurred",
      code: "INTERNAL_ERROR",
    },
    { status: 500 }
  );
}

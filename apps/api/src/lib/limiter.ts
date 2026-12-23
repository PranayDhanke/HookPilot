import rateLimit from "express-rate-limit";

export type LimiterOptions = {
  windowMs?: number;
  max?: number;
};

/**
 * Creates the API rate limiter. Exporting the factory keeps the production
 * policy in one place while allowing the policy itself to be tested with a
 * short window and a small request limit.
 */
export const createLimiter = ({
  windowMs = 15 * 60 * 1000,
  max = 200,
}: LimiterOptions = {}) =>
  rateLimit({
    windowMs,
    max,
    skip: (req) => req.path === "/health" || req.path.startsWith("/health/"),
    handler: (_req, res) => res.status(429).json({
      error: {
        code: "RATE_LIMIT_EXCEEDED",
        message: "Too many requests. Please retry later.",
        request_id: res.locals.requestId,
      },
    }),
  });

// Limit API traffic to 200 requests per IP in a 15 minute window.
export const limiter = createLimiter();

import rateLimit from "express-rate-limit";

const isDev = (process.env.NODE_ENV ?? "development") === "development";

/** Global API limiter — short window, higher cap (search/create hit this often). */
export const globalRateLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS ?? String(60 * 1000), 10),
  max: parseInt(process.env.RATE_LIMIT_MAX ?? "500", 10),
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isDev,
  message: {
    success: false,
    message: "Too many requests, please try again later.",
  },
});

export const authRateLimiter = rateLimit({
  windowMs: parseInt(
    process.env.AUTH_RATE_LIMIT_WINDOW_MS ?? String(5 * 60 * 1000),
    10,
  ),
  max: parseInt(process.env.AUTH_RATE_LIMIT_MAX ?? "30", 10),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many login attempts, please try again in a few minutes.",
  },
});

export const formRateLimiter = rateLimit({
  windowMs: parseInt(
    process.env.FORM_RATE_LIMIT_WINDOW_MS ?? String(5 * 60 * 1000),
    10,
  ),
  max: parseInt(process.env.FORM_RATE_LIMIT_MAX ?? "60", 10),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many form attempts, please try again later.",
  },
});

/** Public CRM lead capture — stricter than generic HR forms. */
export const leadPublicRateLimiter = rateLimit({
  windowMs: parseInt(
    process.env.LEAD_PUBLIC_RATE_LIMIT_WINDOW_MS ?? String(15 * 60 * 1000),
    10,
  ),
  max: parseInt(process.env.LEAD_PUBLIC_RATE_LIMIT_MAX ?? "15", 10),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many lead submissions, please try again later.",
  },
});

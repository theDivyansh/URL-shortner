const cacheService = require("../services/cacheService");
const logger = require("../utils/logger");

/**
 * Get client identifier for rate limiting
 * @param {object} req - Express request object
 * @returns {string} Client identifier
 */
const getClientIdentifier = (req) => {
  // Use user ID if authenticated, otherwise use IP
  if (req.user && req.user.id) {
    return `user:${req.user.id}`;
  }

  // Get IP address (handle proxies)
  const forwarded = req.headers["x-forwarded-for"];
  const ip = forwarded ? forwarded.split(",")[0].trim() : req.ip;
  return `ip:${ip}`;
};

/**
 * Sliding window rate limiter middleware
 * @param {object} options - Rate limiter options
 * @returns {Function} Express middleware
 */
const slidingWindowRateLimiter = (options = {}) => {
  const {
    windowMs = parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 900000, // 15 minutes
    maxRequests = parseInt(process.env.RATE_LIMIT_MAX_REQUESTS, 10) || 100,
    message = "Too many requests, please try again later",
    keyPrefix = "api",
  } = options;

  return async (req, res, next) => {
    try {
      const identifier = `${keyPrefix}:${getClientIdentifier(req)}`;
      const result = await cacheService.checkRateLimit(
        identifier,
        windowMs,
        maxRequests,
      );

      // Set rate limit headers
      res.set({
        "X-RateLimit-Limit": maxRequests,
        "X-RateLimit-Remaining": result.remaining,
        "X-RateLimit-Reset": new Date(result.resetTime).toISOString(),
      });

      if (!result.allowed) {
        logger.warn(`Rate limit exceeded for: ${identifier}`);
        return res.status(429).json({
          success: false,
          error: message,
          retryAfter: Math.ceil((result.resetTime - Date.now()) / 1000),
        });
      }

      next();
    } catch (error) {
      logger.error("Rate limiter error:", error);
      // On error, allow the request
      next();
    }
  };
};

/**
 * Token bucket rate limiter middleware
 * @param {object} options - Rate limiter options
 * @returns {Function} Express middleware
 */
const tokenBucketRateLimiter = (options = {}) => {
  const {
    bucketSize = 100,
    refillRate = 10, // tokens per second
    message = "Too many requests, please try again later",
    keyPrefix = "api",
  } = options;

  return async (req, res, next) => {
    try {
      const identifier = `${keyPrefix}:${getClientIdentifier(req)}`;
      const result = await cacheService.tokenBucketRateLimit(
        identifier,
        bucketSize,
        refillRate,
      );

      // Set rate limit headers
      res.set({
        "X-RateLimit-Limit": bucketSize,
        "X-RateLimit-Remaining": result.tokens,
      });

      if (!result.allowed) {
        logger.warn(`Rate limit exceeded (token bucket) for: ${identifier}`);
        return res.status(429).json({
          success: false,
          error: message,
          tokensRemaining: result.tokens,
        });
      }

      next();
    } catch (error) {
      logger.error("Token bucket rate limiter error:", error);
      next();
    }
  };
};

/**
 * Specific rate limiter for URL creation
 */
const createUrlRateLimiter = slidingWindowRateLimiter({
  windowMs: 3600000, // 1 hour
  maxRequests: 50,
  message: "URL creation limit exceeded. Please try again later.",
  keyPrefix: "create-url",
});

/**
 * Strict rate limiter for authentication endpoints
 */
const authRateLimiter = slidingWindowRateLimiter({
  windowMs: 900000, // 15 minutes
  maxRequests: 10,
  message: "Too many authentication attempts. Please try again later.",
  keyPrefix: "auth",
});

/**
 * General API rate limiter
 */
const apiRateLimiter = slidingWindowRateLimiter({
  windowMs: 60000, // 1 minute
  maxRequests: 60,
  message: "API rate limit exceeded. Please slow down.",
  keyPrefix: "general",
});

/**
 * Redirect rate limiter (more lenient)
 */
const redirectRateLimiter = tokenBucketRateLimiter({
  bucketSize: 200,
  refillRate: 20,
  message: "Too many redirect requests.",
  keyPrefix: "redirect",
});

module.exports = {
  slidingWindowRateLimiter,
  tokenBucketRateLimiter,
  createUrlRateLimiter,
  authRateLimiter,
  apiRateLimiter,
  redirectRateLimiter,
  getClientIdentifier,
};

const Redis = require("ioredis");
const logger = require("../utils/logger");

const redisConfig = {
  host: process.env.REDIS_HOST || "localhost",
  port: parseInt(process.env.REDIS_PORT, 10) || 6379,
  password: process.env.REDIS_PASSWORD || undefined,
  retryDelayOnFailover: 100,
  maxRetriesPerRequest: 3,
  lazyConnect: true,
  showFriendlyErrorStack: process.env.NODE_ENV !== "production",
};

const redisClient = new Redis(redisConfig);

redisClient.on("connect", () => {
  logger.info("Redis client connected");
});

redisClient.on("error", (error) => {
  logger.error("Redis client error:", error);
});

redisClient.on("close", () => {
  logger.warn("Redis connection closed");
});

// Cache TTL configurations (in seconds)
const CACHE_TTL = {
  URL: 3600, // 1 hour for URL mappings
  ANALYTICS: 300, // 5 minutes for analytics
  RATE_LIMIT: 60, // 1 minute for rate limit windows
  USER_SESSION: 86400, // 24 hours for user sessions
};

// Cache key prefixes
const CACHE_KEYS = {
  URL: "url:",
  ANALYTICS: "analytics:",
  RATE_LIMIT: "ratelimit:",
  USER: "user:",
};

module.exports = redisClient;
module.exports.CACHE_TTL = CACHE_TTL;
module.exports.CACHE_KEYS = CACHE_KEYS;

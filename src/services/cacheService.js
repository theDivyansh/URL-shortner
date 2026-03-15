const redisClient = require("../config/redis");
const { CACHE_TTL, CACHE_KEYS } = require("../config/redis");
const logger = require("../utils/logger");

class CacheService {
  /**
   * Cache a URL mapping
   * @param {string} shortCode - The short code
   * @param {string} originalUrl - The original URL
   * @param {number} [ttl] - TTL in seconds
   * @returns {Promise<void>}
   */
  async cacheUrl(shortCode, originalUrl, ttl = CACHE_TTL.URL) {
    try {
      const key = `${CACHE_KEYS.URL}${shortCode}`;
      await redisClient.setex(key, ttl, originalUrl);
      logger.debug(`Cached URL: ${shortCode}`);
    } catch (error) {
      logger.error("Error caching URL:", error);
      // Don't throw - cache failures shouldn't break the app
    }
  }

  /**
   * Get cached URL
   * @param {string} shortCode - The short code
   * @returns {Promise<string|null>} Original URL or null
   */
  async getCachedUrl(shortCode) {
    try {
      const key = `${CACHE_KEYS.URL}${shortCode}`;
      const url = await redisClient.get(key);

      if (url) {
        logger.debug(`Cache hit for: ${shortCode}`);
      } else {
        logger.debug(`Cache miss for: ${shortCode}`);
      }

      return url;
    } catch (error) {
      logger.error("Error getting cached URL:", error);
      return null;
    }
  }

  /**
   * Invalidate cached URL
   * @param {string} shortCode - The short code
   * @returns {Promise<void>}
   */
  async invalidateUrl(shortCode) {
    try {
      const key = `${CACHE_KEYS.URL}${shortCode}`;
      await redisClient.del(key);
      logger.debug(`Invalidated cache for: ${shortCode}`);
    } catch (error) {
      logger.error("Error invalidating URL cache:", error);
    }
  }

  /**
   * Cache analytics data
   * @param {string} shortCode - The short code
   * @param {object} analytics - Analytics data
   * @param {number} [ttl] - TTL in seconds
   * @returns {Promise<void>}
   */
  async cacheAnalytics(shortCode, analytics, ttl = CACHE_TTL.ANALYTICS) {
    try {
      const key = `${CACHE_KEYS.ANALYTICS}${shortCode}`;
      await redisClient.setex(key, ttl, JSON.stringify(analytics));
      logger.debug(`Cached analytics for: ${shortCode}`);
    } catch (error) {
      logger.error("Error caching analytics:", error);
    }
  }

  /**
   * Get cached analytics
   * @param {string} shortCode - The short code
   * @returns {Promise<object|null>} Analytics data or null
   */
  async getCachedAnalytics(shortCode) {
    try {
      const key = `${CACHE_KEYS.ANALYTICS}${shortCode}`;
      const data = await redisClient.get(key);
      return data ? JSON.parse(data) : null;
    } catch (error) {
      logger.error("Error getting cached analytics:", error);
      return null;
    }
  }

  /**
   * Invalidate cached analytics
   * @param {string} shortCode - The short code
   * @returns {Promise<void>}
   */
  async invalidateAnalytics(shortCode) {
    try {
      const key = `${CACHE_KEYS.ANALYTICS}${shortCode}`;
      await redisClient.del(key);
    } catch (error) {
      logger.error("Error invalidating analytics cache:", error);
    }
  }

  /**
   * Sliding window rate limit check
   * @param {string} identifier - User ID or IP address
   * @param {number} windowMs - Window size in milliseconds
   * @param {number} maxRequests - Maximum requests allowed
   * @returns {Promise<{allowed: boolean, remaining: number, resetTime: number}>}
   */
  async checkRateLimit(identifier, windowMs, maxRequests) {
    try {
      const key = `${CACHE_KEYS.RATE_LIMIT}${identifier}`;
      const now = Date.now();
      const windowStart = now - windowMs;

      // Use Redis sorted set for sliding window
      const pipeline = redisClient.pipeline();

      // Remove old entries outside the window
      pipeline.zremrangebyscore(key, 0, windowStart);

      // Count entries in current window
      pipeline.zcard(key);

      // Add current request
      pipeline.zadd(key, now, `${now}-${Math.random()}`);

      // Set expiry on the key
      pipeline.pexpire(key, windowMs);

      const results = await pipeline.exec();
      const count = results[1][1];

      const allowed = count < maxRequests;
      const remaining = Math.max(0, maxRequests - count - 1);
      const resetTime = now + windowMs;

      return { allowed, remaining, resetTime };
    } catch (error) {
      logger.error("Error checking rate limit:", error);
      // On error, allow the request
      return { allowed: true, remaining: maxRequests, resetTime: Date.now() };
    }
  }

  /**
   * Token bucket rate limiter
   * @param {string} identifier - User ID or IP address
   * @param {number} bucketSize - Maximum tokens
   * @param {number} refillRate - Tokens per second
   * @returns {Promise<{allowed: boolean, tokens: number}>}
   */
  async tokenBucketRateLimit(identifier, bucketSize, refillRate) {
    try {
      const key = `${CACHE_KEYS.RATE_LIMIT}bucket:${identifier}`;
      const now = Date.now();

      // Get current bucket state
      const bucketData = await redisClient.hgetall(key);

      let tokens = bucketSize;
      let lastRefill = now;

      if (bucketData.tokens !== undefined) {
        tokens = parseFloat(bucketData.tokens);
        lastRefill = parseInt(bucketData.lastRefill, 10);

        // Calculate tokens to add based on time elapsed
        const elapsed = (now - lastRefill) / 1000;
        tokens = Math.min(bucketSize, tokens + elapsed * refillRate);
      }

      const allowed = tokens >= 1;

      if (allowed) {
        tokens -= 1;
      }

      // Update bucket state
      await redisClient.hmset(key, {
        tokens: tokens.toString(),
        lastRefill: now.toString(),
      });
      await redisClient.expire(key, Math.ceil(bucketSize / refillRate) + 60);

      return { allowed, tokens: Math.floor(tokens) };
    } catch (error) {
      logger.error("Error in token bucket rate limit:", error);
      return { allowed: true, tokens: bucketSize };
    }
  }

  /**
   * Get cache statistics
   * @returns {Promise<object>} Cache statistics
   */
  async getStats() {
    try {
      const info = await redisClient.info("stats");
      const memory = await redisClient.info("memory");

      return {
        connected: true,
        info,
        memory,
      };
    } catch (error) {
      logger.error("Error getting cache stats:", error);
      return { connected: false, error: error.message };
    }
  }

  /**
   * Clear all cached data (use with caution!)
   * @param {string} [pattern] - Optional pattern to match keys
   * @returns {Promise<number>} Number of keys deleted
   */
  async clearCache(pattern = null) {
    try {
      if (pattern) {
        const keys = await redisClient.keys(pattern);
        if (keys.length > 0) {
          return await redisClient.del(...keys);
        }
        return 0;
      }

      await redisClient.flushdb();
      logger.warn("Cache cleared");
      return -1; // Indicates full flush
    } catch (error) {
      logger.error("Error clearing cache:", error);
      throw error;
    }
  }

  /**
   * Store session data
   * @param {string} sessionId - Session identifier
   * @param {object} data - Session data
   * @param {number} [ttl] - TTL in seconds
   * @returns {Promise<void>}
   */
  async setSession(sessionId, data, ttl = CACHE_TTL.USER_SESSION) {
    try {
      const key = `${CACHE_KEYS.USER}session:${sessionId}`;
      await redisClient.setex(key, ttl, JSON.stringify(data));
    } catch (error) {
      logger.error("Error setting session:", error);
    }
  }

  /**
   * Get session data
   * @param {string} sessionId - Session identifier
   * @returns {Promise<object|null>} Session data or null
   */
  async getSession(sessionId) {
    try {
      const key = `${CACHE_KEYS.USER}session:${sessionId}`;
      const data = await redisClient.get(key);
      return data ? JSON.parse(data) : null;
    } catch (error) {
      logger.error("Error getting session:", error);
      return null;
    }
  }

  /**
   * Delete session
   * @param {string} sessionId - Session identifier
   * @returns {Promise<void>}
   */
  async deleteSession(sessionId) {
    try {
      const key = `${CACHE_KEYS.USER}session:${sessionId}`;
      await redisClient.del(key);
    } catch (error) {
      logger.error("Error deleting session:", error);
    }
  }
}

module.exports = new CacheService();

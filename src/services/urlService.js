const { Url, Click } = require("../models");
const cacheService = require("./cacheService");
const {
  generateUniqueShortCode,
  isValidShortCode,
} = require("../utils/shortCodeGenerator");
const {
  validateUrl,
  validateCustomAlias,
  sanitizeUrl,
} = require("../utils/urlValidator");
const logger = require("../utils/logger");
const { Op } = require("sequelize");

class UrlService {
  /**
   * Create a new shortened URL
   * @param {object} data - URL creation data
   * @param {string} data.originalUrl - The original long URL
   * @param {string} [data.customAlias] - Optional custom alias
   * @param {string} [data.userId] - Optional user ID
   * @param {Date} [data.expiresAt] - Optional expiration date
   * @param {string} [data.password] - Optional password protection
   * @param {string} [data.title] - Optional title
   * @param {string} [data.description] - Optional description
   * @returns {Promise<Url>} Created URL instance
   */
  async createShortUrl(data) {
    const {
      originalUrl,
      customAlias,
      userId,
      expiresAt,
      password,
      title,
      description,
    } = data;

    // Validate original URL
    const sanitizedUrl = sanitizeUrl(originalUrl);
    const urlValidation = validateUrl(sanitizedUrl);
    if (!urlValidation.isValid) {
      throw new Error(urlValidation.error);
    }

    let shortCode;

    // Handle custom alias
    if (customAlias) {
      const aliasValidation = validateCustomAlias(customAlias);
      if (!aliasValidation.isValid) {
        throw new Error(aliasValidation.error);
      }

      // Check if custom alias is already taken
      const existingAlias = await Url.findOne({
        where: {
          [Op.or]: [
            { customAlias: aliasValidation.normalizedAlias },
            { shortCode: aliasValidation.normalizedAlias },
          ],
        },
      });

      if (existingAlias) {
        throw new Error("This custom alias is already taken");
      }

      shortCode = aliasValidation.normalizedAlias;
    } else {
      // Generate unique short code
      shortCode = await generateUniqueShortCode(async (code) => {
        const existing = await Url.findOne({
          where: {
            [Op.or]: [{ shortCode: code }, { customAlias: code }],
          },
        });
        return !!existing;
      });
    }

    // Calculate expiration date if not provided
    let expiration = expiresAt;
    if (!expiration && process.env.DEFAULT_EXPIRY_DAYS) {
      const days = parseInt(process.env.DEFAULT_EXPIRY_DAYS, 10);
      expiration = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    }

    // Create the URL record
    const url = await Url.create({
      shortCode,
      originalUrl: urlValidation.normalizedUrl,
      customAlias: customAlias ? customAlias.toLowerCase() : null,
      userId,
      expiresAt: expiration,
      password,
      title,
      description,
    });

    // Cache the new URL
    await cacheService.cacheUrl(shortCode, url.originalUrl);

    logger.info(`Created short URL: ${shortCode} -> ${url.originalUrl}`);

    return url;
  }

  /**
   * Get URL by short code
   * @param {string} shortCode - The short code to look up
   * @param {boolean} [checkCache=true] - Whether to check cache first
   * @returns {Promise<Url|null>} URL instance or null
   */
  async getUrlByShortCode(shortCode, checkCache = true) {
    if (!isValidShortCode(shortCode)) {
      return null;
    }

    // Check cache first
    if (checkCache) {
      const cachedUrl = await cacheService.getCachedUrl(shortCode);
      if (cachedUrl) {
        // Return a minimal object with the original URL
        return { originalUrl: cachedUrl, fromCache: true };
      }
    }

    // Query database
    const url = await Url.findOne({
      where: {
        [Op.or]: [{ shortCode }, { customAlias: shortCode }],
        isActive: true,
      },
    });

    if (url) {
      // Cache the result
      await cacheService.cacheUrl(shortCode, url.originalUrl);
    }

    return url;
  }

  /**
   * Get URL for redirection (checks expiration and active status)
   * @param {string} shortCode - The short code to redirect
   * @returns {Promise<{url: string, urlId: string}|null>} Redirect URL or null
   */
  async getUrlForRedirect(shortCode) {
    // Try cache first
    const cachedUrl = await cacheService.getCachedUrl(shortCode);
    if (cachedUrl) {
      // Get the URL ID from database for analytics (async, don't wait)
      this.getUrlId(shortCode).then((urlId) => {
        if (urlId) {
          return { url: cachedUrl, urlId };
        }
      });

      // For now, return cached URL and fetch ID separately
      const urlRecord = await Url.findOne({
        where: {
          [Op.or]: [{ shortCode }, { customAlias: shortCode }],
        },
        attributes: ["id", "isActive", "expiresAt"],
      });

      if (!urlRecord || !urlRecord.isActive || urlRecord.isExpired()) {
        await cacheService.invalidateUrl(shortCode);
        return null;
      }

      return { url: cachedUrl, urlId: urlRecord.id };
    }

    // Query database
    const url = await Url.findOne({
      where: {
        [Op.or]: [{ shortCode }, { customAlias: shortCode }],
        isActive: true,
      },
    });

    if (!url) {
      return null;
    }

    // Check expiration
    if (url.isExpired()) {
      await this.deactivateUrl(url.id);
      return null;
    }

    // Cache for future requests
    await cacheService.cacheUrl(shortCode, url.originalUrl);

    return {
      url: url.originalUrl,
      urlId: url.id,
      isPasswordProtected: !!url.password,
    };
  }

  /**
   * Get URL ID by short code
   * @param {string} shortCode - The short code
   * @returns {Promise<string|null>} URL ID or null
   */
  async getUrlId(shortCode) {
    const url = await Url.findOne({
      where: {
        [Op.or]: [{ shortCode }, { customAlias: shortCode }],
      },
      attributes: ["id"],
    });
    return url ? url.id : null;
  }

  /**
   * Increment click count
   * @param {string} urlId - URL ID
   * @returns {Promise<number>} New click count
   */
  async incrementClickCount(urlId) {
    const url = await Url.findByPk(urlId);
    if (url) {
      return url.incrementClickCount();
    }
    return 0;
  }

  /**
   * Delete a URL
   * @param {string} shortCode - Short code to delete
   * @param {string} [userId] - User ID for authorization
   * @returns {Promise<boolean>} Whether deletion was successful
   */
  async deleteUrl(shortCode, userId = null) {
    const whereClause = {
      [Op.or]: [{ shortCode }, { customAlias: shortCode }],
    };

    if (userId) {
      whereClause.userId = userId;
    }

    const url = await Url.findOne({ where: whereClause });

    if (!url) {
      return false;
    }

    // Delete associated clicks
    await Click.destroy({ where: { urlId: url.id } });

    // Delete the URL
    await url.destroy();

    // Invalidate cache
    await cacheService.invalidateUrl(shortCode);
    if (url.customAlias) {
      await cacheService.invalidateUrl(url.customAlias);
    }

    logger.info(`Deleted URL: ${shortCode}`);

    return true;
  }

  /**
   * Deactivate a URL (soft delete)
   * @param {string} urlId - URL ID to deactivate
   * @returns {Promise<boolean>} Whether deactivation was successful
   */
  async deactivateUrl(urlId) {
    const url = await Url.findByPk(urlId);
    if (!url) {
      return false;
    }

    url.isActive = false;
    await url.save();

    // Invalidate cache
    await cacheService.invalidateUrl(url.shortCode);
    if (url.customAlias) {
      await cacheService.invalidateUrl(url.customAlias);
    }

    return true;
  }

  /**
   * Get URLs by user ID
   * @param {string} userId - User ID
   * @param {object} options - Query options
   * @returns {Promise<{urls: Url[], total: number, pages: number}>}
   */
  async getUrlsByUser(userId, options = {}) {
    const {
      page = 1,
      limit = 20,
      sortBy = "createdAt",
      sortOrder = "DESC",
      search = "",
    } = options;

    const offset = (page - 1) * limit;

    const whereClause = { userId };

    if (search) {
      whereClause[Op.or] = [
        { shortCode: { [Op.iLike]: `%${search}%` } },
        { originalUrl: { [Op.iLike]: `%${search}%` } },
        { customAlias: { [Op.iLike]: `%${search}%` } },
        { title: { [Op.iLike]: `%${search}%` } },
      ];
    }

    const { count, rows } = await Url.findAndCountAll({
      where: whereClause,
      order: [[sortBy, sortOrder]],
      limit,
      offset,
    });

    return {
      urls: rows,
      total: count,
      pages: Math.ceil(count / limit),
      currentPage: page,
    };
  }

  /**
   * Bulk create shortened URLs
   * @param {array} urls - Array of URL data objects
   * @param {string} userId - User ID
   * @returns {Promise<{successful: Url[], failed: object[]}>}
   */
  async bulkCreateUrls(urls, userId) {
    const successful = [];
    const failed = [];

    for (const urlData of urls) {
      try {
        const url = await this.createShortUrl({
          ...urlData,
          userId,
        });
        successful.push(url);
      } catch (error) {
        failed.push({
          originalUrl: urlData.originalUrl,
          error: error.message,
        });
      }
    }

    return { successful, failed };
  }

  /**
   * Verify password for protected URL
   * @param {string} shortCode - Short code
   * @param {string} password - Password to verify
   * @returns {Promise<boolean>} Whether password is correct
   */
  async verifyUrlPassword(shortCode, password) {
    const bcrypt = require("bcryptjs");

    const url = await Url.findOne({
      where: {
        [Op.or]: [{ shortCode }, { customAlias: shortCode }],
      },
      attributes: ["password"],
    });

    if (!url || !url.password) {
      return true; // No password protection
    }

    return bcrypt.compare(password, url.password);
  }

  /**
   * Clean up expired URLs
   * @returns {Promise<number>} Number of URLs deactivated
   */
  async cleanupExpiredUrls() {
    const [affectedCount] = await Url.update(
      { isActive: false },
      {
        where: {
          expiresAt: { [Op.lt]: new Date() },
          isActive: true,
        },
      },
    );

    logger.info(`Deactivated ${affectedCount} expired URLs`);
    return affectedCount;
  }
}

module.exports = new UrlService();

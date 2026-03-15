const { Click, Url } = require("../models");
const cacheService = require("./cacheService");
const logger = require("../utils/logger");
const { Op, fn, col, literal } = require("sequelize");
const geoip = require("geoip-lite");

class AnalyticsService {
  /**
   * Track a click event
   * @param {object} data - Click data
   * @param {string} data.urlId - URL ID
   * @param {string} data.ipAddress - Client IP address
   * @param {string} data.userAgent - User agent string
   * @param {string} [data.referer] - Referer URL
   * @returns {Promise<Click>} Created click record
   */
  async trackClick(data) {
    const { urlId, ipAddress, userAgent, referer } = data;

    try {
      // Parse user agent
      const deviceInfo = this.parseUserAgent(userAgent);

      // Get geo location
      let geoData = {};
      if (process.env.ENABLE_GEO_TRACKING === "true" && ipAddress) {
        geoData = this.getGeoLocation(ipAddress);
      }

      // Create click record
      const click = await Click.create({
        urlId,
        ipAddress: this.anonymizeIp(ipAddress),
        userAgent,
        referer,
        ...geoData,
        ...deviceInfo,
      });

      // Invalidate analytics cache for this URL
      const url = await Url.findByPk(urlId, {
        attributes: ["shortCode", "customAlias"],
      });
      if (url) {
        await cacheService.invalidateAnalytics(url.shortCode);
        if (url.customAlias) {
          await cacheService.invalidateAnalytics(url.customAlias);
        }
      }

      logger.debug(`Tracked click for URL: ${urlId}`);
      return click;
    } catch (error) {
      logger.error("Error tracking click:", error);
      throw error;
    }
  }

  /**
   * Parse user agent string
   * @param {string} userAgent - User agent string
   * @returns {object} Parsed device info
   */
  parseUserAgent(userAgent) {
    if (!userAgent) return {};

    const ua = userAgent.toLowerCase();

    // Detect device type
    let device = "desktop";
    if (/mobile|android|iphone|ipad|ipod|blackberry|windows phone/i.test(ua)) {
      device = /tablet|ipad/i.test(ua) ? "tablet" : "mobile";
    }

    // Detect browser
    let browser = "unknown";
    if (ua.includes("firefox")) browser = "Firefox";
    else if (ua.includes("edg")) browser = "Edge";
    else if (ua.includes("chrome")) browser = "Chrome";
    else if (ua.includes("safari")) browser = "Safari";
    else if (ua.includes("opera") || ua.includes("opr")) browser = "Opera";
    else if (ua.includes("msie") || ua.includes("trident")) browser = "IE";

    // Detect OS
    let os = "unknown";
    if (ua.includes("windows")) os = "Windows";
    else if (ua.includes("mac")) os = "macOS";
    else if (ua.includes("linux")) os = "Linux";
    else if (ua.includes("android")) os = "Android";
    else if (ua.includes("iphone") || ua.includes("ipad")) os = "iOS";

    // Detect bots
    const isBot = /bot|crawler|spider|scraper|crawling/i.test(ua);

    return { device, browser, os, isBot };
  }

  /**
   * Get geo location from IP
   * @param {string} ip - IP address
   * @returns {object} Geo location data
   */
  getGeoLocation(ip) {
    try {
      const geo = geoip.lookup(ip);
      if (!geo) return {};

      return {
        country: geo.country,
        region: geo.region,
        city: geo.city,
        latitude: geo.ll ? geo.ll[0] : null,
        longitude: geo.ll ? geo.ll[1] : null,
      };
    } catch (error) {
      logger.warn("Error getting geo location:", error);
      return {};
    }
  }

  /**
   * Anonymize IP address for privacy
   * @param {string} ip - IP address
   * @returns {string} Anonymized IP
   */
  anonymizeIp(ip) {
    if (!ip) return null;

    // For IPv4, zero out last octet
    if (ip.includes(".")) {
      const parts = ip.split(".");
      parts[3] = "0";
      return parts.join(".");
    }

    // For IPv6, zero out last 80 bits
    if (ip.includes(":")) {
      const parts = ip.split(":");
      return parts.slice(0, 3).join(":") + ":0:0:0:0:0";
    }

    return ip;
  }

  /**
   * Get analytics for a URL
   * @param {string} shortCode - Short code
   * @param {object} options - Query options
   * @returns {Promise<object>} Analytics data
   */
  async getAnalytics(shortCode, options = {}) {
    const { startDate, endDate, groupBy = "day" } = options;

    // Check cache first
    const cacheKey = `${shortCode}:${startDate}:${endDate}:${groupBy}`;
    const cached = await cacheService.getCachedAnalytics(cacheKey);
    if (cached) {
      return cached;
    }

    // Find URL
    const url = await Url.findOne({
      where: {
        [Op.or]: [{ shortCode }, { customAlias: shortCode }],
      },
    });

    if (!url) {
      return null;
    }

    // Build date filter
    const dateFilter = {};
    if (startDate) {
      dateFilter[Op.gte] = new Date(startDate);
    }
    if (endDate) {
      dateFilter[Op.lte] = new Date(endDate);
    }

    const whereClause = { urlId: url.id };
    if (Object.keys(dateFilter).length > 0) {
      whereClause.createdAt = dateFilter;
    }

    // Get total clicks
    const totalClicks = await Click.count({ where: whereClause });

    // Get unique visitors (by IP)
    const uniqueVisitors = await Click.count({
      where: whereClause,
      distinct: true,
      col: "ipAddress",
    });

    // Get clicks by time period
    const clicksByTime = await this.getClicksByTimePeriod(
      url.id,
      groupBy,
      dateFilter,
    );

    // Get top countries
    const topCountries = await Click.findAll({
      where: { ...whereClause, country: { [Op.ne]: null } },
      attributes: ["country", [fn("COUNT", col("id")), "count"]],
      group: ["country"],
      order: [[literal("count"), "DESC"]],
      limit: 10,
      raw: true,
    });

    // Get device breakdown
    const deviceBreakdown = await Click.findAll({
      where: whereClause,
      attributes: ["device", [fn("COUNT", col("id")), "count"]],
      group: ["device"],
      raw: true,
    });

    // Get browser breakdown
    const browserBreakdown = await Click.findAll({
      where: whereClause,
      attributes: ["browser", [fn("COUNT", col("id")), "count"]],
      group: ["browser"],
      order: [[literal("count"), "DESC"]],
      limit: 10,
      raw: true,
    });

    // Get OS breakdown
    const osBreakdown = await Click.findAll({
      where: whereClause,
      attributes: ["os", [fn("COUNT", col("id")), "count"]],
      group: ["os"],
      order: [[literal("count"), "DESC"]],
      limit: 10,
      raw: true,
    });

    // Get top referers
    const topReferers = await Click.findAll({
      where: { ...whereClause, referer: { [Op.ne]: null } },
      attributes: ["referer", [fn("COUNT", col("id")), "count"]],
      group: ["referer"],
      order: [[literal("count"), "DESC"]],
      limit: 10,
      raw: true,
    });

    const analytics = {
      url: url.toPublicJSON(),
      summary: {
        totalClicks,
        uniqueVisitors,
        clickThroughRate:
          totalClicks > 0
            ? ((uniqueVisitors / totalClicks) * 100).toFixed(2)
            : 0,
      },
      clicksByTime,
      geography: {
        topCountries,
      },
      devices: {
        breakdown: deviceBreakdown,
        browsers: browserBreakdown,
        operatingSystems: osBreakdown,
      },
      referrers: topReferers,
      dateRange: {
        start: startDate || url.createdAt,
        end: endDate || new Date(),
      },
    };

    // Cache the results
    await cacheService.cacheAnalytics(cacheKey, analytics);

    return analytics;
  }

  /**
   * Get clicks grouped by time period
   * @param {string} urlId - URL ID
   * @param {string} groupBy - Grouping (hour, day, week, month)
   * @param {object} dateFilter - Date filter
   * @returns {Promise<array>} Clicks by time period
   */
  async getClicksByTimePeriod(urlId, groupBy, dateFilter) {
    const whereClause = { urlId };
    if (Object.keys(dateFilter).length > 0) {
      whereClause.createdAt = dateFilter;
    }

    let dateFormat;
    switch (groupBy) {
      case "hour":
        dateFormat = "YYYY-MM-DD HH24:00:00";
        break;
      case "week":
        dateFormat = "IYYY-IW";
        break;
      case "month":
        dateFormat = "YYYY-MM";
        break;
      case "day":
      default:
        dateFormat = "YYYY-MM-DD";
    }

    const clicks = await Click.findAll({
      where: whereClause,
      attributes: [
        [fn("TO_CHAR", col("created_at"), dateFormat), "period"],
        [fn("COUNT", col("id")), "count"],
      ],
      group: [fn("TO_CHAR", col("created_at"), dateFormat)],
      order: [[fn("TO_CHAR", col("created_at"), dateFormat), "ASC"]],
      raw: true,
    });

    return clicks;
  }

  /**
   * Get recent clicks for a URL
   * @param {string} urlId - URL ID
   * @param {number} limit - Number of clicks to return
   * @returns {Promise<array>} Recent clicks
   */
  async getRecentClicks(urlId, limit = 50) {
    const clicks = await Click.findAll({
      where: { urlId },
      order: [["createdAt", "DESC"]],
      limit,
      attributes: {
        exclude: ["ipAddress"], // Privacy: don't expose full IPs
      },
    });

    return clicks;
  }

  /**
   * Get global analytics (admin only)
   * @param {object} options - Query options
   * @returns {Promise<object>} Global analytics
   */
  async getGlobalAnalytics(options = {}) {
    const { startDate, endDate } = options;

    const dateFilter = {};
    if (startDate) {
      dateFilter[Op.gte] = new Date(startDate);
    }
    if (endDate) {
      dateFilter[Op.lte] = new Date(endDate);
    }

    const urlWhereClause =
      Object.keys(dateFilter).length > 0 ? { createdAt: dateFilter } : {};
    const clickWhereClause =
      Object.keys(dateFilter).length > 0 ? { createdAt: dateFilter } : {};

    // Total URLs created
    const totalUrls = await Url.count({ where: urlWhereClause });

    // Total clicks
    const totalClicks = await Click.count({ where: clickWhereClause });

    // Active URLs
    const activeUrls = await Url.count({
      where: { ...urlWhereClause, isActive: true },
    });

    // Top performing URLs
    const topUrls = await Url.findAll({
      order: [["clickCount", "DESC"]],
      limit: 10,
      attributes: ["id", "shortCode", "originalUrl", "clickCount", "createdAt"],
    });

    // Clicks by day (last 30 days)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const clicksByDay = await Click.findAll({
      where: {
        createdAt: { [Op.gte]: thirtyDaysAgo },
      },
      attributes: [
        [fn("DATE", col("created_at")), "date"],
        [fn("COUNT", col("id")), "count"],
      ],
      group: [fn("DATE", col("created_at"))],
      order: [[fn("DATE", col("created_at")), "ASC"]],
      raw: true,
    });

    return {
      summary: {
        totalUrls,
        activeUrls,
        totalClicks,
        averageClicksPerUrl:
          totalUrls > 0 ? (totalClicks / totalUrls).toFixed(2) : 0,
      },
      topUrls,
      clicksTrend: clicksByDay,
    };
  }

  /**
   * Delete old click data (for GDPR compliance or data retention)
   * @param {number} daysToKeep - Number of days of data to retain
   * @returns {Promise<number>} Number of records deleted
   */
  async deleteOldClickData(daysToKeep = 365) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);

    const deleted = await Click.destroy({
      where: {
        createdAt: { [Op.lt]: cutoffDate },
      },
    });

    logger.info(
      `Deleted ${deleted} click records older than ${daysToKeep} days`,
    );
    return deleted;
  }
}

module.exports = new AnalyticsService();

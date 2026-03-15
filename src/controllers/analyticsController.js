const { analyticsService, urlService } = require("../services");
const { asyncHandler } = require("../middleware/errorHandler");
const logger = require("../utils/logger");

/**
 * Get analytics for a specific URL
 * GET /api/analytics/:shortCode
 */
const getUrlAnalytics = asyncHandler(async (req, res) => {
  const { shortCode } = req.params;
  const { startDate, endDate, groupBy } = req.query;

  const analytics = await analyticsService.getAnalytics(shortCode, {
    startDate,
    endDate,
    groupBy: groupBy || "day",
  });

  if (!analytics) {
    return res.status(404).json({
      success: false,
      error: "URL not found",
    });
  }

  res.json({
    success: true,
    data: analytics,
  });
});

/**
 * Get recent clicks for a URL
 * GET /api/analytics/:shortCode/clicks
 */
const getRecentClicks = asyncHandler(async (req, res) => {
  const { shortCode } = req.params;
  const { limit = 50 } = req.query;

  // Get URL ID
  const urlId = await urlService.getUrlId(shortCode);
  if (!urlId) {
    return res.status(404).json({
      success: false,
      error: "URL not found",
    });
  }

  const clicks = await analyticsService.getRecentClicks(
    urlId,
    parseInt(limit, 10),
  );

  res.json({
    success: true,
    data: {
      clicks,
      count: clicks.length,
    },
  });
});

/**
 * Get global analytics (admin only)
 * GET /api/analytics/global
 */
const getGlobalAnalytics = asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.query;

  const analytics = await analyticsService.getGlobalAnalytics({
    startDate,
    endDate,
  });

  res.json({
    success: true,
    data: analytics,
  });
});

/**
 * Get analytics summary for user's URLs
 * GET /api/analytics/summary
 */
const getUserAnalyticsSummary = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { Url, Click } = require("../models");
  const { Op, fn, col } = require("sequelize");

  // Get user's URL IDs
  const urls = await Url.findAll({
    where: { userId },
    attributes: ["id", "shortCode", "originalUrl", "clickCount", "createdAt"],
  });

  const urlIds = urls.map((u) => u.id);

  // Get total clicks
  const totalClicks = urls.reduce((sum, url) => sum + url.clickCount, 0);

  // Get clicks in last 7 days
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  const recentClicksCount = await Click.count({
    where: {
      urlId: { [Op.in]: urlIds },
      createdAt: { [Op.gte]: sevenDaysAgo },
    },
  });

  // Get top performing URLs
  const topUrls = urls
    .sort((a, b) => b.clickCount - a.clickCount)
    .slice(0, 5)
    .map((u) => ({
      shortCode: u.shortCode,
      originalUrl: u.originalUrl,
      clickCount: u.clickCount,
    }));

  // Get clicks by day (last 30 days)
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const clicksByDay = await Click.findAll({
    where: {
      urlId: { [Op.in]: urlIds },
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

  res.json({
    success: true,
    data: {
      summary: {
        totalUrls: urls.length,
        totalClicks,
        clicksLast7Days: recentClicksCount,
        averageClicksPerUrl:
          urls.length > 0 ? (totalClicks / urls.length).toFixed(2) : 0,
      },
      topUrls,
      clicksTrend: clicksByDay,
    },
  });
});

/**
 * Export analytics data
 * GET /api/analytics/:shortCode/export
 */
const exportAnalytics = asyncHandler(async (req, res) => {
  const { shortCode } = req.params;
  const { format = "json", startDate, endDate } = req.query;

  const analytics = await analyticsService.getAnalytics(shortCode, {
    startDate,
    endDate,
  });

  if (!analytics) {
    return res.status(404).json({
      success: false,
      error: "URL not found",
    });
  }

  if (format === "csv") {
    // Generate CSV
    const csvRows = [
      "Date,Clicks",
      ...analytics.clicksByTime.map((item) => `${item.period},${item.count}`),
    ];

    res.setHeader("Content-Type", "text/csv");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${shortCode}-analytics.csv"`,
    );
    return res.send(csvRows.join("\n"));
  }

  // Default: JSON
  res.setHeader("Content-Type", "application/json");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${shortCode}-analytics.json"`,
  );
  res.json(analytics);
});

module.exports = {
  getUrlAnalytics,
  getRecentClicks,
  getGlobalAnalytics,
  getUserAnalyticsSummary,
  exportAnalytics,
};

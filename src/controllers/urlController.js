const { urlService, analyticsService, qrCodeService } = require("../services");
const { asyncHandler } = require("../middleware/errorHandler");
const logger = require("../utils/logger");
const bcrypt = require("bcryptjs");

/**
 * Create a shortened URL
 * POST /api/shorten
 */
const createShortUrl = asyncHandler(async (req, res) => {
  const { url, customAlias, expiresAt, password, title, description } =
    req.body;
  const userId = req.user?.id;

  // Hash password if provided
  let hashedPassword = null;
  if (password) {
    const salt = await bcrypt.genSalt(10);
    hashedPassword = await bcrypt.hash(password, salt);
  }

  const shortUrl = await urlService.createShortUrl({
    originalUrl: url,
    customAlias,
    userId,
    expiresAt,
    password: hashedPassword,
    title,
    description,
  });

  logger.info(
    `URL shortened: ${shortUrl.shortCode} by ${userId || "anonymous"}`,
  );

  res.status(201).json({
    success: true,
    data: shortUrl.toPublicJSON(),
  });
});

/**
 * Redirect to original URL
 * GET /:shortCode
 */
const redirectToUrl = asyncHandler(async (req, res) => {
  const { shortCode } = req.params;

  const result = await urlService.getUrlForRedirect(shortCode);

  if (!result) {
    return res.status(404).json({
      success: false,
      error: "URL not found or has expired",
    });
  }

  // Check if password protected
  if (result.isPasswordProtected) {
    // Return a response indicating password is required
    return res.status(403).json({
      success: false,
      error: "This URL is password protected",
      requiresPassword: true,
      shortCode,
    });
  }

  // Track the click asynchronously
  const trackingData = {
    urlId: result.urlId,
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"],
    referer: req.headers["referer"] || req.headers["referrer"],
  };

  // Don't await - fire and forget for faster redirects
  analyticsService.trackClick(trackingData).catch((err) => {
    logger.error("Error tracking click:", err);
  });

  // Increment click count asynchronously
  urlService.incrementClickCount(result.urlId).catch((err) => {
    logger.error("Error incrementing click count:", err);
  });

  // Perform redirect (301 for permanent, 302 for temporary)
  res.redirect(301, result.url);
});

/**
 * Redirect with password verification
 * POST /api/redirect/:shortCode
 */
const redirectWithPassword = asyncHandler(async (req, res) => {
  const { shortCode } = req.params;
  const { password } = req.body;

  const isValid = await urlService.verifyUrlPassword(shortCode, password);

  if (!isValid) {
    return res.status(401).json({
      success: false,
      error: "Invalid password",
    });
  }

  const result = await urlService.getUrlForRedirect(shortCode);

  if (!result) {
    return res.status(404).json({
      success: false,
      error: "URL not found or has expired",
    });
  }

  // Track the click
  const trackingData = {
    urlId: result.urlId,
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"],
    referer: req.headers["referer"],
  };

  analyticsService.trackClick(trackingData).catch((err) => {
    logger.error("Error tracking click:", err);
  });

  urlService.incrementClickCount(result.urlId).catch((err) => {
    logger.error("Error incrementing click count:", err);
  });

  res.json({
    success: true,
    data: {
      url: result.url,
    },
  });
});

/**
 * Get URL info
 * GET /api/urls/:shortCode
 */
const getUrlInfo = asyncHandler(async (req, res) => {
  const { shortCode } = req.params;

  const url = await urlService.getUrlByShortCode(shortCode, false);

  if (!url || url.fromCache) {
    // If from cache, fetch full details from DB
    const { Url } = require("../models");
    const { Op } = require("sequelize");

    const fullUrl = await Url.findOne({
      where: {
        [Op.or]: [{ shortCode }, { customAlias: shortCode }],
      },
    });

    if (!fullUrl) {
      return res.status(404).json({
        success: false,
        error: "URL not found",
      });
    }

    return res.json({
      success: true,
      data: fullUrl.toPublicJSON(),
    });
  }

  res.json({
    success: true,
    data: url.toPublicJSON(),
  });
});

/**
 * Delete a URL
 * DELETE /api/urls/:shortCode
 */
const deleteUrl = asyncHandler(async (req, res) => {
  const { shortCode } = req.params;
  const userId = req.user?.id;

  const deleted = await urlService.deleteUrl(shortCode, userId);

  if (!deleted) {
    return res.status(404).json({
      success: false,
      error: "URL not found or you do not have permission to delete it",
    });
  }

  logger.info(`URL deleted: ${shortCode} by ${userId}`);

  res.json({
    success: true,
    message: "URL deleted successfully",
  });
});

/**
 * Get user's URLs
 * GET /api/urls
 */
const getUserUrls = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { page, limit, sortBy, sortOrder, search } = req.query;

  const result = await urlService.getUrlsByUser(userId, {
    page: parseInt(page, 10) || 1,
    limit: parseInt(limit, 10) || 20,
    sortBy: sortBy || "createdAt",
    sortOrder: sortOrder || "DESC",
    search,
  });

  res.json({
    success: true,
    data: {
      urls: result.urls.map((u) => u.toPublicJSON()),
      pagination: {
        total: result.total,
        pages: result.pages,
        currentPage: result.currentPage,
        limit: parseInt(limit, 10) || 20,
      },
    },
  });
});

/**
 * Bulk create URLs
 * POST /api/shorten/bulk
 */
const bulkCreateUrls = asyncHandler(async (req, res) => {
  const { urls } = req.body;
  const userId = req.user.id;

  const result = await urlService.bulkCreateUrls(
    urls.map((u) => ({ originalUrl: u.url, customAlias: u.customAlias })),
    userId,
  );

  logger.info(
    `Bulk URL creation: ${result.successful.length} success, ${result.failed.length} failed by ${userId}`,
  );

  res.status(201).json({
    success: true,
    data: {
      successful: result.successful.map((u) => u.toPublicJSON()),
      failed: result.failed,
      summary: {
        total: urls.length,
        successful: result.successful.length,
        failed: result.failed.length,
      },
    },
  });
});

/**
 * Generate QR code for URL
 * GET /api/urls/:shortCode/qr
 */
const generateQRCode = asyncHandler(async (req, res) => {
  const { shortCode } = req.params;
  const { format = "png", size = 300 } = req.query;

  // Verify URL exists
  const url = await urlService.getUrlByShortCode(shortCode);
  if (!url) {
    return res.status(404).json({
      success: false,
      error: "URL not found",
    });
  }

  const options = { width: parseInt(size, 10) || 300 };

  if (format === "svg") {
    const svg = await qrCodeService.generateForShortUrl(
      shortCode,
      "svg",
      options,
    );
    res.setHeader("Content-Type", "image/svg+xml");
    return res.send(svg);
  }

  if (format === "dataUrl") {
    const dataUrl = await qrCodeService.generateForShortUrl(
      shortCode,
      "dataUrl",
      options,
    );
    return res.json({
      success: true,
      data: { qrCode: dataUrl },
    });
  }

  // Default: PNG buffer
  const buffer = await qrCodeService.generateForShortUrl(
    shortCode,
    "buffer",
    options,
  );
  res.setHeader("Content-Type", "image/png");
  res.setHeader(
    "Content-Disposition",
    `inline; filename="${shortCode}-qr.png"`,
  );
  res.send(buffer);
});

/**
 * Update URL
 * PUT /api/urls/:shortCode
 */
const updateUrl = asyncHandler(async (req, res) => {
  const { shortCode } = req.params;
  const userId = req.user.id;
  const { title, description, expiresAt, isActive } = req.body;

  const { Url } = require("../models");
  const { Op } = require("sequelize");

  const url = await Url.findOne({
    where: {
      [Op.or]: [{ shortCode }, { customAlias: shortCode }],
      userId,
    },
  });

  if (!url) {
    return res.status(404).json({
      success: false,
      error: "URL not found or you do not have permission to update it",
    });
  }

  // Update fields
  if (title !== undefined) url.title = title;
  if (description !== undefined) url.description = description;
  if (expiresAt !== undefined) url.expiresAt = expiresAt;
  if (isActive !== undefined) url.isActive = isActive;

  await url.save();

  // Invalidate cache
  const cacheService = require("../services/cacheService");
  await cacheService.invalidateUrl(shortCode);

  res.json({
    success: true,
    data: url.toPublicJSON(),
  });
});

module.exports = {
  createShortUrl,
  redirectToUrl,
  redirectWithPassword,
  getUrlInfo,
  deleteUrl,
  getUserUrls,
  bulkCreateUrls,
  generateQRCode,
  updateUrl,
};

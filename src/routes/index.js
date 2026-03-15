const express = require("express");
const router = express.Router();

const {
  urlController,
  analyticsController,
  authController,
} = require("../controllers");
const { authenticate, optionalAuth, adminOnly } = require("../middleware/auth");
const {
  createUrlRateLimiter,
  authRateLimiter,
  apiRateLimiter,
  redirectRateLimiter,
} = require("../middleware/rateLimiter");
const {
  validateCreateUrl,
  validateShortCode,
  validateAnalyticsQuery,
  validateRegister,
  validateLogin,
  validatePagination,
  validateBulkCreate,
} = require("../middleware/validation");

// ===========================================
// Auth Routes
// ===========================================
router.post(
  "/api/auth/register",
  authRateLimiter,
  validateRegister,
  authController.register,
);
router.post(
  "/api/auth/login",
  authRateLimiter,
  validateLogin,
  authController.login,
);
router.get("/api/auth/me", authenticate, authController.getProfile);
router.put("/api/auth/me", authenticate, authController.updateProfile);
router.put("/api/auth/password", authenticate, authController.changePassword);
router.post("/api/auth/api-key", authenticate, authController.generateApiKey);
router.post("/api/auth/logout", authenticate, authController.logout);
router.post("/api/auth/logout-all", authenticate, authController.logoutAll);

// ===========================================
// URL Shortening Routes
// ===========================================
router.post(
  "/api/shorten",
  optionalAuth,
  createUrlRateLimiter,
  validateCreateUrl,
  urlController.createShortUrl,
);
router.post(
  "/api/shorten/bulk",
  authenticate,
  createUrlRateLimiter,
  validateBulkCreate,
  urlController.bulkCreateUrls,
);

// ===========================================
// URL Management Routes
// ===========================================
router.get(
  "/api/urls",
  authenticate,
  validatePagination,
  urlController.getUserUrls,
);
router.get(
  "/api/urls/:shortCode",
  apiRateLimiter,
  validateShortCode,
  urlController.getUrlInfo,
);
router.put(
  "/api/urls/:shortCode",
  authenticate,
  validateShortCode,
  urlController.updateUrl,
);
router.delete(
  "/api/urls/:shortCode",
  authenticate,
  validateShortCode,
  urlController.deleteUrl,
);
router.get(
  "/api/urls/:shortCode/qr",
  apiRateLimiter,
  validateShortCode,
  urlController.generateQRCode,
);

// Password protected redirect
router.post(
  "/api/redirect/:shortCode",
  apiRateLimiter,
  validateShortCode,
  urlController.redirectWithPassword,
);

// ===========================================
// Analytics Routes
// ===========================================
router.get(
  "/api/analytics/summary",
  authenticate,
  analyticsController.getUserAnalyticsSummary,
);
router.get(
  "/api/analytics/global",
  authenticate,
  adminOnly,
  analyticsController.getGlobalAnalytics,
);
router.get(
  "/api/analytics/:shortCode",
  apiRateLimiter,
  validateAnalyticsQuery,
  analyticsController.getUrlAnalytics,
);
router.get(
  "/api/analytics/:shortCode/clicks",
  apiRateLimiter,
  validateShortCode,
  analyticsController.getRecentClicks,
);
router.get(
  "/api/analytics/:shortCode/export",
  authenticate,
  validateShortCode,
  analyticsController.exportAnalytics,
);

// ===========================================
// Redirect Route (must be last!)
// ===========================================
router.get(
  "/:shortCode",
  redirectRateLimiter,
  validateShortCode,
  urlController.redirectToUrl,
);

module.exports = router;

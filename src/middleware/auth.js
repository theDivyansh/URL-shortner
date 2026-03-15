const authService = require("../services/authService");
const logger = require("../utils/logger");

/**
 * Authentication middleware - verifies JWT token
 */
const authenticate = async (req, res, next) => {
  try {
    let token;

    // Check Authorization header
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.substring(7);
    }

    // Check API key header
    const apiKey = req.headers["x-api-key"];
    if (apiKey) {
      const user = await authService.verifyApiKey(apiKey);
      req.user = {
        id: user.id,
        email: user.email,
        isAdmin: user.isAdmin,
      };
      return next();
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        error: "Authentication required",
      });
    }

    const decoded = await authService.verifyToken(token);
    req.user = decoded;
    next();
  } catch (error) {
    logger.warn("Authentication failed:", error.message);
    return res.status(401).json({
      success: false,
      error: error.message || "Invalid authentication",
    });
  }
};

/**
 * Optional authentication middleware - doesn't fail if no token
 */
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const apiKey = req.headers["x-api-key"];

    if (apiKey) {
      const user = await authService.verifyApiKey(apiKey);
      req.user = {
        id: user.id,
        email: user.email,
        isAdmin: user.isAdmin,
      };
    } else if (authHeader && authHeader.startsWith("Bearer ")) {
      const token = authHeader.substring(7);
      const decoded = await authService.verifyToken(token);
      req.user = decoded;
    }
  } catch (error) {
    // Ignore authentication errors for optional auth
    logger.debug("Optional auth failed:", error.message);
  }
  next();
};

/**
 * Admin only middleware
 */
const adminOnly = (req, res, next) => {
  if (!req.user || !req.user.isAdmin) {
    return res.status(403).json({
      success: false,
      error: "Admin access required",
    });
  }
  next();
};

module.exports = {
  authenticate,
  optionalAuth,
  adminOnly,
};

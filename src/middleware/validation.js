const { validationResult, body, param, query } = require("express-validator");

/**
 * Handle validation errors
 */
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: "Validation failed",
      details: errors.array().map((err) => ({
        field: err.path,
        message: err.msg,
        value: err.value,
      })),
    });
  }
  next();
};

/**
 * URL creation validation rules
 */
const validateCreateUrl = [
  body("url")
    .trim()
    .notEmpty()
    .withMessage("URL is required")
    .isLength({ max: 2048 })
    .withMessage("URL is too long (max 2048 characters)")
    .isURL({ protocols: ["http", "https"], require_protocol: true })
    .withMessage("Invalid URL format"),

  body("customAlias")
    .optional()
    .trim()
    .isLength({ min: 3, max: 50 })
    .withMessage("Custom alias must be 3-50 characters")
    .matches(/^[a-zA-Z0-9_-]+$/)
    .withMessage(
      "Custom alias can only contain letters, numbers, dashes, and underscores",
    ),

  body("expiresAt")
    .optional()
    .isISO8601()
    .withMessage("Invalid date format")
    .custom((value) => {
      if (new Date(value) <= new Date()) {
        throw new Error("Expiration date must be in the future");
      }
      return true;
    }),

  body("password")
    .optional()
    .isLength({ min: 4, max: 100 })
    .withMessage("Password must be 4-100 characters"),

  body("title")
    .optional()
    .trim()
    .isLength({ max: 255 })
    .withMessage("Title is too long (max 255 characters)"),

  body("description")
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage("Description is too long (max 1000 characters)"),

  handleValidationErrors,
];

/**
 * Short code parameter validation
 */
const validateShortCode = [
  param("shortCode")
    .trim()
    .notEmpty()
    .withMessage("Short code is required")
    .isLength({ min: 3, max: 50 })
    .withMessage("Invalid short code length")
    .matches(/^[a-zA-Z0-9_-]+$/)
    .withMessage("Invalid short code format"),

  handleValidationErrors,
];

/**
 * Analytics query validation
 */
const validateAnalyticsQuery = [
  param("shortCode")
    .trim()
    .notEmpty()
    .withMessage("Short code is required")
    .isLength({ min: 3, max: 50 })
    .withMessage("Invalid short code length"),

  query("startDate")
    .optional()
    .isISO8601()
    .withMessage("Invalid start date format"),

  query("endDate")
    .optional()
    .isISO8601()
    .withMessage("Invalid end date format"),

  query("groupBy")
    .optional()
    .isIn(["hour", "day", "week", "month"])
    .withMessage("groupBy must be one of: hour, day, week, month"),

  handleValidationErrors,
];

/**
 * User registration validation
 */
const validateRegister = [
  body("email")
    .trim()
    .notEmpty()
    .withMessage("Email is required")
    .isEmail()
    .withMessage("Invalid email format")
    .normalizeEmail(),

  body("password")
    .notEmpty()
    .withMessage("Password is required")
    .isLength({ min: 8 })
    .withMessage("Password must be at least 8 characters")
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage(
      "Password must contain at least one uppercase letter, one lowercase letter, and one number",
    ),

  body("name")
    .optional()
    .trim()
    .isLength({ max: 100 })
    .withMessage("Name is too long (max 100 characters)"),

  handleValidationErrors,
];

/**
 * User login validation
 */
const validateLogin = [
  body("email")
    .trim()
    .notEmpty()
    .withMessage("Email is required")
    .isEmail()
    .withMessage("Invalid email format")
    .normalizeEmail(),

  body("password").notEmpty().withMessage("Password is required"),

  handleValidationErrors,
];

/**
 * Pagination query validation
 */
const validatePagination = [
  query("page")
    .optional()
    .isInt({ min: 1 })
    .withMessage("Page must be a positive integer")
    .toInt(),

  query("limit")
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage("Limit must be between 1 and 100")
    .toInt(),

  query("sortBy")
    .optional()
    .isIn(["createdAt", "clickCount", "shortCode"])
    .withMessage("Invalid sort field"),

  query("sortOrder")
    .optional()
    .isIn(["ASC", "DESC", "asc", "desc"])
    .withMessage("Sort order must be ASC or DESC")
    .toUpperCase(),

  handleValidationErrors,
];

/**
 * Bulk URL creation validation
 */
const validateBulkCreate = [
  body("urls")
    .isArray({ min: 1, max: 100 })
    .withMessage("URLs must be an array with 1-100 items"),

  body("urls.*.url")
    .trim()
    .notEmpty()
    .withMessage("URL is required")
    .isURL({ protocols: ["http", "https"], require_protocol: true })
    .withMessage("Invalid URL format"),

  body("urls.*.customAlias")
    .optional()
    .trim()
    .isLength({ min: 3, max: 50 })
    .withMessage("Custom alias must be 3-50 characters")
    .matches(/^[a-zA-Z0-9_-]+$/)
    .withMessage("Invalid alias format"),

  handleValidationErrors,
];

module.exports = {
  handleValidationErrors,
  validateCreateUrl,
  validateShortCode,
  validateAnalyticsQuery,
  validateRegister,
  validateLogin,
  validatePagination,
  validateBulkCreate,
};

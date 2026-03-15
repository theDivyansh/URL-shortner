const urlParse = require("url-parse");

// List of blocked domains (malicious or spam)
const BLOCKED_DOMAINS = [
  "example-malware.com",
  "phishing-site.com",
  // Add more blocked domains as needed
];

// List of blocked URL patterns
const BLOCKED_PATTERNS = [/javascript:/i, /data:/i, /vbscript:/i, /file:/i];

// Allowed protocols
const ALLOWED_PROTOCOLS = ["http:", "https:"];

/**
 * Validate if a URL is properly formatted
 * @param {string} url - URL to validate
 * @returns {object} Validation result with isValid and error properties
 */
const validateUrl = (url) => {
  if (!url || typeof url !== "string") {
    return { isValid: false, error: "URL is required" };
  }

  // Trim and check length
  const trimmedUrl = url.trim();
  if (trimmedUrl.length === 0) {
    return { isValid: false, error: "URL cannot be empty" };
  }

  if (trimmedUrl.length > 2048) {
    return { isValid: false, error: "URL is too long (max 2048 characters)" };
  }

  // Check for blocked patterns
  for (const pattern of BLOCKED_PATTERNS) {
    if (pattern.test(trimmedUrl)) {
      return { isValid: false, error: "URL contains invalid protocol" };
    }
  }

  try {
    const parsed = urlParse(trimmedUrl);

    // Check protocol
    if (!ALLOWED_PROTOCOLS.includes(parsed.protocol)) {
      return { isValid: false, error: "URL must use HTTP or HTTPS protocol" };
    }

    // Check hostname
    if (!parsed.hostname) {
      return { isValid: false, error: "URL must have a valid hostname" };
    }

    // Check for localhost in production
    if (process.env.NODE_ENV === "production") {
      if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
        return { isValid: false, error: "Localhost URLs are not allowed" };
      }
    }

    // Check for blocked domains
    const hostname = parsed.hostname.toLowerCase();
    for (const blockedDomain of BLOCKED_DOMAINS) {
      if (
        hostname === blockedDomain ||
        hostname.endsWith("." + blockedDomain)
      ) {
        return { isValid: false, error: "This domain is not allowed" };
      }
    }

    // Validate IP addresses (block private IPs in production)
    if (process.env.NODE_ENV === "production") {
      if (isPrivateIP(parsed.hostname)) {
        return {
          isValid: false,
          error: "Private IP addresses are not allowed",
        };
      }
    }

    return { isValid: true, normalizedUrl: trimmedUrl };
  } catch (error) {
    return { isValid: false, error: "Invalid URL format" };
  }
};

/**
 * Check if an IP address is private
 * @param {string} ip - IP address to check
 * @returns {boolean} Whether the IP is private
 */
const isPrivateIP = (ip) => {
  // IPv4 private ranges
  const privateRanges = [
    /^10\./,
    /^172\.(1[6-9]|2[0-9]|3[0-1])\./,
    /^192\.168\./,
    /^127\./,
    /^169\.254\./,
    /^0\./,
  ];

  for (const range of privateRanges) {
    if (range.test(ip)) {
      return true;
    }
  }

  // IPv6 private
  if (ip.startsWith("::1") || ip.startsWith("fc") || ip.startsWith("fd")) {
    return true;
  }

  return false;
};

/**
 * Validate custom alias format
 * @param {string} alias - Custom alias to validate
 * @returns {object} Validation result
 */
const validateCustomAlias = (alias) => {
  if (!alias || typeof alias !== "string") {
    return { isValid: false, error: "Alias is required" };
  }

  const trimmedAlias = alias.trim().toLowerCase();

  if (trimmedAlias.length < 3) {
    return { isValid: false, error: "Alias must be at least 3 characters" };
  }

  if (trimmedAlias.length > 50) {
    return { isValid: false, error: "Alias cannot exceed 50 characters" };
  }

  // Only allow alphanumeric, dashes, and underscores
  if (!/^[a-z0-9_-]+$/.test(trimmedAlias)) {
    return {
      isValid: false,
      error: "Alias can only contain letters, numbers, dashes, and underscores",
    };
  }

  // Reserved words
  const reservedWords = [
    "api",
    "admin",
    "login",
    "logout",
    "register",
    "signup",
    "signin",
    "dashboard",
    "analytics",
    "health",
    "status",
    "shorten",
    "static",
    "assets",
    "public",
    "private",
    "user",
    "users",
    "account",
    "settings",
    "help",
    "support",
    "contact",
    "about",
    "terms",
    "privacy",
    "docs",
  ];

  if (reservedWords.includes(trimmedAlias)) {
    return { isValid: false, error: "This alias is reserved" };
  }

  return { isValid: true, normalizedAlias: trimmedAlias };
};

/**
 * Sanitize URL input
 * @param {string} url - URL to sanitize
 * @returns {string} Sanitized URL
 */
const sanitizeUrl = (url) => {
  if (!url) return "";

  return url
    .trim()
    .replace(/[\x00-\x1F\x7F]/g, "") // Remove control characters
    .replace(/\s+/g, "") // Remove whitespace
    .slice(0, 2048); // Limit length
};

module.exports = {
  validateUrl,
  validateCustomAlias,
  sanitizeUrl,
  isPrivateIP,
  BLOCKED_DOMAINS,
  ALLOWED_PROTOCOLS,
};

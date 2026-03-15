const { nanoid } = require("nanoid");
const crypto = require("crypto");

// Character set for Base62 encoding
const BASE62_CHARS =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

/**
 * Generate a random short code using nanoid
 * @param {number} length - Length of the short code
 * @returns {string} Generated short code
 */
const generateShortCode = (length = 7) => {
  return nanoid(length);
};

/**
 * Generate a short code using Base62 encoding from a hash
 * @param {string} input - Input string to hash
 * @param {number} length - Length of the short code
 * @returns {string} Generated short code
 */
const generateBase62Code = (input, length = 7) => {
  const hash = crypto
    .createHash("md5")
    .update(input + Date.now().toString())
    .digest("hex");
  let num = BigInt("0x" + hash);
  let result = "";

  while (result.length < length) {
    result += BASE62_CHARS[Number(num % 62n)];
    num = num / 62n;
  }

  return result.slice(0, length);
};

/**
 * Generate a short code with collision checking
 * @param {Function} checkExists - Async function to check if code exists
 * @param {number} length - Length of the short code
 * @param {number} maxAttempts - Maximum attempts before failing
 * @returns {Promise<string>} Unique short code
 */
const generateUniqueShortCode = async (
  checkExists,
  length = 7,
  maxAttempts = 10,
) => {
  for (let i = 0; i < maxAttempts; i++) {
    const code = generateShortCode(length);
    const exists = await checkExists(code);
    if (!exists) {
      return code;
    }
  }

  // If we can't find a unique code, try with longer length
  const longerCode = generateShortCode(length + 2);
  const exists = await checkExists(longerCode);
  if (!exists) {
    return longerCode;
  }

  throw new Error(
    "Unable to generate unique short code after maximum attempts",
  );
};

/**
 * Validate if a string is a valid short code format
 * @param {string} code - Code to validate
 * @returns {boolean} Whether the code is valid
 */
const isValidShortCode = (code) => {
  if (!code || typeof code !== "string") return false;
  if (code.length < 3 || code.length > 20) return false;
  return /^[a-zA-Z0-9_-]+$/.test(code);
};

/**
 * Generate a secure random token
 * @param {number} bytes - Number of random bytes
 * @returns {string} Hex-encoded random token
 */
const generateSecureToken = (bytes = 32) => {
  return crypto.randomBytes(bytes).toString("hex");
};

module.exports = {
  generateShortCode,
  generateBase62Code,
  generateUniqueShortCode,
  isValidShortCode,
  generateSecureToken,
};

const jwt = require("jsonwebtoken");
const { User } = require("../models");
const logger = require("../utils/logger");
const cacheService = require("./cacheService");

class AuthService {
  /**
   * Register a new user
   * @param {object} data - User registration data
   * @returns {Promise<{user: object, token: string}>}
   */
  async register(data) {
    const { email, password, name } = data;

    // Check if user already exists
    const existingUser = await User.findOne({
      where: { email: email.toLowerCase() },
    });
    if (existingUser) {
      throw new Error("Email already registered");
    }

    // Create user
    const user = await User.create({
      email: email.toLowerCase(),
      password,
      name,
    });

    // Generate token
    const token = this.generateToken(user);

    logger.info(`New user registered: ${user.email}`);

    return {
      user: user.toPublicJSON(),
      token,
    };
  }

  /**
   * Login user
   * @param {string} email - User email
   * @param {string} password - User password
   * @returns {Promise<{user: object, token: string}>}
   */
  async login(email, password) {
    // Find user
    const user = await User.findOne({ where: { email: email.toLowerCase() } });
    if (!user) {
      throw new Error("Invalid email or password");
    }

    // Check if user is active
    if (!user.isActive) {
      throw new Error("Account is disabled");
    }

    // Validate password
    const isValid = await user.validatePassword(password);
    if (!isValid) {
      throw new Error("Invalid email or password");
    }

    // Update last login
    user.lastLoginAt = new Date();
    await user.save();

    // Generate token
    const token = this.generateToken(user);

    logger.info(`User logged in: ${user.email}`);

    return {
      user: user.toPublicJSON(),
      token,
    };
  }

  /**
   * Generate JWT token
   * @param {User} user - User instance
   * @returns {string} JWT token
   */
  generateToken(user) {
    const payload = {
      id: user.id,
      email: user.email,
      isAdmin: user.isAdmin,
    };

    return jwt.sign(payload, process.env.JWT_SECRET, {
      expiresIn: process.env.JWT_EXPIRES_IN || "7d",
    });
  }

  /**
   * Verify JWT token
   * @param {string} token - JWT token
   * @returns {Promise<object>} Decoded token payload
   */
  async verifyToken(token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      // Verify user still exists and is active
      const user = await User.findByPk(decoded.id);
      if (!user || !user.isActive) {
        throw new Error("User not found or inactive");
      }

      return decoded;
    } catch (error) {
      if (error.name === "TokenExpiredError") {
        throw new Error("Token expired");
      }
      if (error.name === "JsonWebTokenError") {
        throw new Error("Invalid token");
      }
      throw error;
    }
  }

  /**
   * Verify API key
   * @param {string} apiKey - API key
   * @returns {Promise<User>} User instance
   */
  async verifyApiKey(apiKey) {
    const user = await User.findOne({ where: { apiKey } });
    if (!user || !user.isActive) {
      throw new Error("Invalid API key");
    }
    return user;
  }

  /**
   * Generate new API key for user
   * @param {string} userId - User ID
   * @returns {Promise<string>} New API key
   */
  async generateApiKey(userId) {
    const user = await User.findByPk(userId);
    if (!user) {
      throw new Error("User not found");
    }

    const apiKey = await user.generateApiKey();
    logger.info(`Generated new API key for user: ${user.email}`);

    return apiKey;
  }

  /**
   * Change user password
   * @param {string} userId - User ID
   * @param {string} currentPassword - Current password
   * @param {string} newPassword - New password
   * @returns {Promise<void>}
   */
  async changePassword(userId, currentPassword, newPassword) {
    const user = await User.findByPk(userId);
    if (!user) {
      throw new Error("User not found");
    }

    const isValid = await user.validatePassword(currentPassword);
    if (!isValid) {
      throw new Error("Current password is incorrect");
    }

    user.password = newPassword;
    await user.save();

    logger.info(`Password changed for user: ${user.email}`);
  }

  /**
   * Get user by ID
   * @param {string} userId - User ID
   * @returns {Promise<User>} User instance
   */
  async getUserById(userId) {
    const user = await User.findByPk(userId);
    if (!user) {
      throw new Error("User not found");
    }
    return user;
  }

  /**
   * Update user profile
   * @param {string} userId - User ID
   * @param {object} data - Update data
   * @returns {Promise<User>} Updated user
   */
  async updateProfile(userId, data) {
    const user = await User.findByPk(userId);
    if (!user) {
      throw new Error("User not found");
    }

    const allowedFields = ["name", "settings"];
    for (const field of allowedFields) {
      if (data[field] !== undefined) {
        user[field] = data[field];
      }
    }

    await user.save();
    return user.toPublicJSON();
  }

  /**
   * Invalidate all sessions for a user (logout everywhere)
   * @param {string} userId - User ID
   * @returns {Promise<void>}
   */
  async invalidateAllSessions(userId) {
    // In a production system, you might maintain a token blacklist
    // or use token versioning
    await cacheService.clearCache(`user:session:${userId}:*`);
    logger.info(`All sessions invalidated for user: ${userId}`);
  }
}

module.exports = new AuthService();

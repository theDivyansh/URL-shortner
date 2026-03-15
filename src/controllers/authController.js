const { authService } = require("../services");
const { asyncHandler } = require("../middleware/errorHandler");
const logger = require("../utils/logger");

/**
 * Register a new user
 * POST /api/auth/register
 */
const register = asyncHandler(async (req, res) => {
  const { email, password, name } = req.body;

  const result = await authService.register({ email, password, name });

  logger.info(`New user registered: ${email}`);

  res.status(201).json({
    success: true,
    data: result,
  });
});

/**
 * Login user
 * POST /api/auth/login
 */
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const result = await authService.login(email, password);

  res.json({
    success: true,
    data: result,
  });
});

/**
 * Get current user profile
 * GET /api/auth/me
 */
const getProfile = asyncHandler(async (req, res) => {
  const user = await authService.getUserById(req.user.id);

  res.json({
    success: true,
    data: user.toPublicJSON(),
  });
});

/**
 * Update user profile
 * PUT /api/auth/me
 */
const updateProfile = asyncHandler(async (req, res) => {
  const { name, settings } = req.body;

  const updatedUser = await authService.updateProfile(req.user.id, {
    name,
    settings,
  });

  res.json({
    success: true,
    data: updatedUser,
  });
});

/**
 * Change password
 * PUT /api/auth/password
 */
const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  await authService.changePassword(req.user.id, currentPassword, newPassword);

  res.json({
    success: true,
    message: "Password changed successfully",
  });
});

/**
 * Generate new API key
 * POST /api/auth/api-key
 */
const generateApiKey = asyncHandler(async (req, res) => {
  const apiKey = await authService.generateApiKey(req.user.id);

  res.json({
    success: true,
    data: { apiKey },
    message: "Store this API key securely. It will not be shown again.",
  });
});

/**
 * Logout (invalidate token)
 * POST /api/auth/logout
 */
const logout = asyncHandler(async (req, res) => {
  // In a more complete implementation, you might blacklist the token
  // For now, the client should simply discard the token

  logger.info(`User logged out: ${req.user.email}`);

  res.json({
    success: true,
    message: "Logged out successfully",
  });
});

/**
 * Logout from all devices
 * POST /api/auth/logout-all
 */
const logoutAll = asyncHandler(async (req, res) => {
  await authService.invalidateAllSessions(req.user.id);

  logger.info(`User logged out from all devices: ${req.user.email}`);

  res.json({
    success: true,
    message: "Logged out from all devices successfully",
  });
});

module.exports = {
  register,
  login,
  getProfile,
  updateProfile,
  changePassword,
  generateApiKey,
  logout,
  logoutAll,
};

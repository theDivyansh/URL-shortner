require("dotenv").config();
const app = require("./app");
const { sequelize } = require("./db");
const logger = require("./utils/logger");
const redisClient = require("./config/redis");

const PORT = process.env.PORT || 3000;

// Graceful shutdown handler
const gracefulShutdown = async (signal) => {
  logger.info(`${signal} received. Starting graceful shutdown...`);

  try {
    // Close Redis connection
    await redisClient.quit();
    logger.info("Redis connection closed");

    // Close database connection
    await sequelize.close();
    logger.info("Database connection closed");

    process.exit(0);
  } catch (error) {
    logger.error("Error during graceful shutdown:", error);
    process.exit(1);
  }
};

// Handle termination signals
process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

// Unhandled promise rejection handler
process.on("unhandledRejection", (reason, promise) => {
  logger.error("Unhandled Rejection at:", promise, "reason:", reason);
});

// Uncaught exception handler
process.on("uncaughtException", (error) => {
  logger.error("Uncaught Exception:", error);
  process.exit(1);
});

// Start server
const startServer = async () => {
  try {
    // Test database connection
    await sequelize.authenticate();
    logger.info("Database connection established successfully");

    // Sync database models (in production, use migrations)
    if (process.env.NODE_ENV === "development") {
      await sequelize.sync({ alter: true });
      logger.info("Database models synchronized");
    }

    // Test Redis connection
    await redisClient.ping();
    logger.info("Redis connection established successfully");

    // Start Express server
    app.listen(PORT, () => {
      logger.info(`🚀 URL Shortener server running on port ${PORT}`);
      logger.info(`📝 Environment: ${process.env.NODE_ENV}`);
      logger.info(`🔗 Base URL: ${process.env.BASE_URL}`);
    });
  } catch (error) {
    logger.error("Failed to start server:", error);
    process.exit(1);
  }
};

startServer();

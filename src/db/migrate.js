/**
 * Database Migration Script
 * Creates all required tables for the URL Shortener application
 */

require("dotenv").config();
const { sequelize } = require("./index");
const logger = require("../utils/logger");
const { Url, User, Click } = require("../models");

const migrate = async () => {
  try {
    logger.info("Starting database migration...");

    // Test connection
    await sequelize.authenticate();
    logger.info("Database connection established");

    // Sync all models (force: true will drop existing tables - use with caution!)
    const options = {
      alter: process.env.NODE_ENV === "development",
      force: process.argv.includes("--force"),
    };

    if (options.force) {
      logger.warn(
        "Running migration with --force flag. This will drop existing tables!",
      );
    }

    await sequelize.sync(options);
    logger.info("All models synchronized successfully");

    // Create indexes that might not be handled by Sequelize
    await createAdditionalIndexes();

    logger.info("Migration completed successfully");
    process.exit(0);
  } catch (error) {
    logger.error("Migration failed:", error);
    process.exit(1);
  }
};

const createAdditionalIndexes = async () => {
  try {
    // Create partial index for active URLs
    await sequelize.query(`
      CREATE INDEX IF NOT EXISTS idx_urls_active_short_code 
      ON urls (short_code) 
      WHERE is_active = true;
    `);

    // Create index for analytics time-based queries
    await sequelize.query(`
      CREATE INDEX IF NOT EXISTS idx_clicks_url_time 
      ON clicks (url_id, created_at DESC);
    `);

    logger.info("Additional indexes created successfully");
  } catch (error) {
    // Indexes might already exist, log and continue
    logger.warn("Some indexes may already exist:", error.message);
  }
};

migrate();

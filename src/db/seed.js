/**
 * Database Seed Script
 * Creates sample data for development and testing
 */

require("dotenv").config();
const { sequelize } = require("./index");
const { Url, User, Click } = require("../models");
const logger = require("../utils/logger");
const bcrypt = require("bcryptjs");

const seed = async () => {
  try {
    logger.info("Starting database seeding...");

    // Test connection
    await sequelize.authenticate();
    logger.info("Database connection established");

    // Check if we should clear existing data
    if (process.argv.includes("--fresh")) {
      logger.warn("Clearing existing data...");
      await Click.destroy({ where: {} });
      await Url.destroy({ where: {} });
      await User.destroy({ where: {} });
    }

    // Create sample users
    const salt = await bcrypt.genSalt(12);
    const hashedPassword = await bcrypt.hash("Password123", salt);

    const [adminUser] = await User.findOrCreate({
      where: { email: "admin@example.com" },
      defaults: {
        email: "admin@example.com",
        password: hashedPassword,
        name: "Admin User",
        isAdmin: true,
        isActive: true,
      },
    });
    logger.info(`Admin user: ${adminUser.email}`);

    const [testUser] = await User.findOrCreate({
      where: { email: "user@example.com" },
      defaults: {
        email: "user@example.com",
        password: hashedPassword,
        name: "Test User",
        isAdmin: false,
        isActive: true,
      },
    });
    logger.info(`Test user: ${testUser.email}`);

    // Create sample URLs
    const sampleUrls = [
      {
        shortCode: "github",
        originalUrl: "https://github.com",
        customAlias: "github",
        userId: testUser.id,
        title: "GitHub",
        description: "Where the world builds software",
      },
      {
        shortCode: "google",
        originalUrl: "https://www.google.com",
        customAlias: "google",
        userId: testUser.id,
        title: "Google",
        description: "Search engine",
      },
      {
        shortCode: "nodejs",
        originalUrl: "https://nodejs.org/en/docs/",
        userId: testUser.id,
        title: "Node.js Documentation",
      },
      {
        shortCode: "express",
        originalUrl: "https://expressjs.com/en/guide/routing.html",
        userId: testUser.id,
        title: "Express.js Routing Guide",
      },
      {
        shortCode: "redis",
        originalUrl: "https://redis.io/documentation",
        userId: adminUser.id,
        title: "Redis Documentation",
      },
    ];

    for (const urlData of sampleUrls) {
      const [url, created] = await Url.findOrCreate({
        where: { shortCode: urlData.shortCode },
        defaults: urlData,
      });

      if (created) {
        logger.info(`Created URL: ${url.shortCode} -> ${url.originalUrl}`);

        // Add some sample clicks
        const clickCount = Math.floor(Math.random() * 50) + 10;
        const clicks = [];

        for (let i = 0; i < clickCount; i++) {
          const daysAgo = Math.floor(Math.random() * 30);
          const createdAt = new Date();
          createdAt.setDate(createdAt.getDate() - daysAgo);

          clicks.push({
            urlId: url.id,
            ipAddress: `192.168.1.${Math.floor(Math.random() * 255)}`,
            userAgent: getRandomUserAgent(),
            country: getRandomCountry(),
            device: getRandomDevice(),
            browser: getRandomBrowser(),
            os: getRandomOS(),
            createdAt,
          });
        }

        await Click.bulkCreate(clicks);

        // Update click count
        url.clickCount = clickCount;
        await url.save();

        logger.info(`Added ${clickCount} clicks for ${url.shortCode}`);
      }
    }

    logger.info("Database seeding completed successfully");
    process.exit(0);
  } catch (error) {
    logger.error("Seeding failed:", error);
    process.exit(1);
  }
};

// Helper functions for generating random data
function getRandomUserAgent() {
  const userAgents = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1",
    "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0",
  ];
  return userAgents[Math.floor(Math.random() * userAgents.length)];
}

function getRandomCountry() {
  const countries = [
    "US",
    "GB",
    "CA",
    "DE",
    "FR",
    "AU",
    "JP",
    "IN",
    "BR",
    "MX",
  ];
  return countries[Math.floor(Math.random() * countries.length)];
}

function getRandomDevice() {
  const devices = ["desktop", "mobile", "tablet"];
  const weights = [0.6, 0.35, 0.05];
  const random = Math.random();
  let sum = 0;
  for (let i = 0; i < devices.length; i++) {
    sum += weights[i];
    if (random < sum) return devices[i];
  }
  return "desktop";
}

function getRandomBrowser() {
  const browsers = ["Chrome", "Safari", "Firefox", "Edge", "Opera"];
  return browsers[Math.floor(Math.random() * browsers.length)];
}

function getRandomOS() {
  const os = ["Windows", "macOS", "Linux", "iOS", "Android"];
  return os[Math.floor(Math.random() * os.length)];
}

seed();

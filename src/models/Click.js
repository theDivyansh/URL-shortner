const { DataTypes } = require("sequelize");
const { sequelize } = require("../db");

const Click = sequelize.define(
  "Click",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    urlId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: "url_id",
      references: {
        model: "urls",
        key: "id",
      },
    },
    ipAddress: {
      type: DataTypes.STRING(45),
      allowNull: true,
      field: "ip_address",
      comment: "IPv4 or IPv6 address",
    },
    userAgent: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: "user_agent",
    },
    referer: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    country: {
      type: DataTypes.STRING(2),
      allowNull: true,
      comment: "ISO country code",
    },
    city: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    region: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    latitude: {
      type: DataTypes.DECIMAL(10, 8),
      allowNull: true,
    },
    longitude: {
      type: DataTypes.DECIMAL(11, 8),
      allowNull: true,
    },
    device: {
      type: DataTypes.STRING(50),
      allowNull: true,
      comment: "mobile, tablet, desktop",
    },
    browser: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    os: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    isBot: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      field: "is_bot",
    },
  },
  {
    tableName: "clicks",
    indexes: [
      {
        fields: ["url_id"],
      },
      {
        fields: ["created_at"],
      },
      {
        fields: ["country"],
      },
      {
        fields: ["device"],
      },
      {
        fields: ["browser"],
      },
      // Composite index for common analytics queries
      {
        fields: ["url_id", "created_at"],
      },
    ],
  },
);

module.exports = Click;

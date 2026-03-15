const { DataTypes } = require("sequelize");
const { sequelize } = require("../db");

const Url = sequelize.define(
  "Url",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    shortCode: {
      type: DataTypes.STRING(10),
      allowNull: false,
      unique: true,
      field: "short_code",
    },
    originalUrl: {
      type: DataTypes.TEXT,
      allowNull: false,
      field: "original_url",
      validate: {
        isUrl: true,
      },
    },
    customAlias: {
      type: DataTypes.STRING(50),
      allowNull: true,
      unique: true,
      field: "custom_alias",
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: "user_id",
      references: {
        model: "users",
        key: "id",
      },
    },
    expiresAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: "expires_at",
    },
    clickCount: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      field: "click_count",
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      field: "is_active",
    },
    password: {
      type: DataTypes.STRING(255),
      allowNull: true,
      comment: "Optional password protection for the link",
    },
    title: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    metadata: {
      type: DataTypes.JSONB,
      defaultValue: {},
      comment: "Additional metadata like OG tags, preview info",
    },
  },
  {
    tableName: "urls",
    indexes: [
      {
        unique: true,
        fields: ["short_code"],
      },
      {
        unique: true,
        fields: ["custom_alias"],
        where: {
          custom_alias: {
            [require("sequelize").Op.ne]: null,
          },
        },
      },
      {
        fields: ["user_id"],
      },
      {
        fields: ["created_at"],
      },
      {
        fields: ["expires_at"],
      },
      {
        fields: ["is_active"],
      },
    ],
  },
);

// Instance methods
Url.prototype.isExpired = function () {
  if (!this.expiresAt) return false;
  return new Date() > this.expiresAt;
};

Url.prototype.incrementClickCount = async function () {
  this.clickCount += 1;
  await this.save();
  return this.clickCount;
};

Url.prototype.toPublicJSON = function () {
  return {
    id: this.id,
    shortCode: this.shortCode,
    shortUrl: `${process.env.BASE_URL}/${this.customAlias || this.shortCode}`,
    originalUrl: this.originalUrl,
    customAlias: this.customAlias,
    clickCount: this.clickCount,
    createdAt: this.createdAt,
    expiresAt: this.expiresAt,
    isActive: this.isActive,
    title: this.title,
    description: this.description,
    isPasswordProtected: !!this.password,
  };
};

module.exports = Url;

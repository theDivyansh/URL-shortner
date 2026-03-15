const { DataTypes } = require("sequelize");
const bcrypt = require("bcryptjs");
const { sequelize } = require("../db");

const User = sequelize.define(
  "User",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    email: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true,
      validate: {
        isEmail: true,
      },
    },
    password: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    name: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      field: "is_active",
    },
    isAdmin: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      field: "is_admin",
    },
    apiKey: {
      type: DataTypes.STRING(64),
      unique: true,
      allowNull: true,
      field: "api_key",
    },
    lastLoginAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: "last_login_at",
    },
    urlLimit: {
      type: DataTypes.INTEGER,
      defaultValue: 1000,
      field: "url_limit",
      comment: "Maximum number of URLs user can create",
    },
    settings: {
      type: DataTypes.JSONB,
      defaultValue: {},
      comment: "User preferences and settings",
    },
  },
  {
    tableName: "users",
    indexes: [
      {
        unique: true,
        fields: ["email"],
      },
      {
        unique: true,
        fields: ["api_key"],
        where: {
          api_key: {
            [require("sequelize").Op.ne]: null,
          },
        },
      },
    ],
    hooks: {
      beforeCreate: async (user) => {
        if (user.password) {
          const salt = await bcrypt.genSalt(12);
          user.password = await bcrypt.hash(user.password, salt);
        }
      },
      beforeUpdate: async (user) => {
        if (user.changed("password")) {
          const salt = await bcrypt.genSalt(12);
          user.password = await bcrypt.hash(user.password, salt);
        }
      },
    },
  },
);

// Instance methods
User.prototype.validatePassword = async function (password) {
  return bcrypt.compare(password, this.password);
};

User.prototype.toPublicJSON = function () {
  return {
    id: this.id,
    email: this.email,
    name: this.name,
    isActive: this.isActive,
    createdAt: this.createdAt,
    lastLoginAt: this.lastLoginAt,
    urlLimit: this.urlLimit,
  };
};

User.prototype.generateApiKey = async function () {
  const { nanoid } = require("nanoid");
  this.apiKey = nanoid(64);
  await this.save();
  return this.apiKey;
};

module.exports = User;

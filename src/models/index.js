const Url = require("./Url");
const User = require("./User");
const Click = require("./Click");

// Define associations
User.hasMany(Url, {
  foreignKey: "userId",
  as: "urls",
  onDelete: "CASCADE",
});

Url.belongsTo(User, {
  foreignKey: "userId",
  as: "user",
});

Url.hasMany(Click, {
  foreignKey: "urlId",
  as: "clicks",
  onDelete: "CASCADE",
});

Click.belongsTo(Url, {
  foreignKey: "urlId",
  as: "url",
});

module.exports = {
  Url,
  User,
  Click,
};

/**
 * 404 Not Found middleware
 */
const notFound = (req, res) => {
  res.status(404).json({
    success: false,
    error: "Resource not found",
    path: req.originalUrl,
  });
};

module.exports = { notFound };

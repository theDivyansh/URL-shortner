const QRCode = require("qrcode");
const logger = require("../utils/logger");

class QRCodeService {
  /**
   * Generate QR code as data URL
   * @param {string} url - URL to encode
   * @param {object} options - QR code options
   * @returns {Promise<string>} Data URL of QR code
   */
  async generateDataUrl(url, options = {}) {
    const {
      width = 300,
      margin = 2,
      color = {
        dark: "#000000",
        light: "#ffffff",
      },
      errorCorrectionLevel = "M",
    } = options;

    try {
      const dataUrl = await QRCode.toDataURL(url, {
        width,
        margin,
        color,
        errorCorrectionLevel,
      });

      return dataUrl;
    } catch (error) {
      logger.error("Error generating QR code data URL:", error);
      throw new Error("Failed to generate QR code");
    }
  }

  /**
   * Generate QR code as buffer
   * @param {string} url - URL to encode
   * @param {object} options - QR code options
   * @returns {Promise<Buffer>} PNG buffer of QR code
   */
  async generateBuffer(url, options = {}) {
    const {
      width = 300,
      margin = 2,
      color = {
        dark: "#000000",
        light: "#ffffff",
      },
      errorCorrectionLevel = "M",
    } = options;

    try {
      const buffer = await QRCode.toBuffer(url, {
        type: "png",
        width,
        margin,
        color,
        errorCorrectionLevel,
      });

      return buffer;
    } catch (error) {
      logger.error("Error generating QR code buffer:", error);
      throw new Error("Failed to generate QR code");
    }
  }

  /**
   * Generate QR code as SVG string
   * @param {string} url - URL to encode
   * @param {object} options - QR code options
   * @returns {Promise<string>} SVG string of QR code
   */
  async generateSvg(url, options = {}) {
    const {
      width = 300,
      margin = 2,
      color = {
        dark: "#000000",
        light: "#ffffff",
      },
    } = options;

    try {
      const svg = await QRCode.toString(url, {
        type: "svg",
        width,
        margin,
        color,
      });

      return svg;
    } catch (error) {
      logger.error("Error generating QR code SVG:", error);
      throw new Error("Failed to generate QR code");
    }
  }

  /**
   * Generate QR code for a short URL
   * @param {string} shortCode - Short code
   * @param {string} format - Output format (dataUrl, buffer, svg)
   * @param {object} options - QR code options
   * @returns {Promise<string|Buffer>} QR code in requested format
   */
  async generateForShortUrl(shortCode, format = "dataUrl", options = {}) {
    const baseUrl = process.env.BASE_URL || "http://localhost:3000";
    const fullUrl = `${baseUrl}/${shortCode}`;

    switch (format) {
      case "buffer":
        return this.generateBuffer(fullUrl, options);
      case "svg":
        return this.generateSvg(fullUrl, options);
      case "dataUrl":
      default:
        return this.generateDataUrl(fullUrl, options);
    }
  }
}

module.exports = new QRCodeService();

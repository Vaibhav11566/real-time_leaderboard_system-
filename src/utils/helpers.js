/**
 * Utility Helper Functions
 */

/**
 * Generate a unique player ID
 * @returns {string} UUID v4
 */
const { v4: uuidv4 } = require('uuid');

function generatePlayerId() {
  return uuidv4();
}

/**
 * Calculate time until midnight UTC (for TTL)
 * @returns {number} Seconds until midnight
 */
function getSecondsUntilMidnightUTC() {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setUTCHours(24, 0, 0, 0);
  return Math.floor((midnight - now) / 1000);
}

/**
 * Validate score value
 * @param {any} score - Score to validate
 * @returns {boolean} Whether score is valid
 */
function isValidScore(score) {
  return typeof score === 'number' && !isNaN(score) && isFinite(score);
}

/**
 * Sanitize player ID (remove special characters)
 * @param {string} playerId - Player ID to sanitize
 * @returns {string} Sanitized player ID
 */
function sanitizePlayerId(playerId) {
  if (!playerId || typeof playerId !== 'string') {
    return '';
  }
  // Allow alphanumeric, hyphens, and underscores
  return playerId.replace(/[^a-zA-Z0-9\-_]/g, '').substring(0, 64);
}

/**
 * Parse pagination parameters
 * @param {object} query - Query parameters
 * @returns {object} Parsed pagination
 */
function parsePagination(query) {
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 10, 1), 1000);
  const offset = Math.max(parseInt(query.offset, 10) || 0, 0);
  return { limit, offset };
}

/**
 * Format timestamp to ISO string
 * @param {number} timestamp - Unix timestamp in milliseconds
 * @returns {string} ISO date string
 */
function formatTimestamp(timestamp) {
  return new Date(timestamp).toISOString();
}

module.exports = {
  generatePlayerId,
  getSecondsUntilMidnightUTC,
  isValidScore,
  sanitizePlayerId,
  parsePagination,
  formatTimestamp,
};

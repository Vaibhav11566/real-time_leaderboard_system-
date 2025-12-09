const { isValidScore, sanitizePlayerId } = require('../utils/helpers');

/**
 * Validation Middleware
 */

/**
 * Validate score update request
 */
function validateScoreUpdate(req, res, next) {
  const { playerId, score } = req.body;

  if (!playerId) {
    return res.status(400).json({
      success: false,
      error: 'playerId is required',
    });
  }

  if (typeof playerId !== 'string' || playerId.trim().length === 0) {
    return res.status(400).json({
      success: false,
      error: 'playerId must be a non-empty string',
    });
  }

  if (score === undefined || score === null) {
    return res.status(400).json({
      success: false,
      error: 'score is required',
    });
  }

  if (!isValidScore(Number(score))) {
    return res.status(400).json({
      success: false,
      error: 'score must be a valid number',
    });
  }

  // Sanitize playerId
  req.body.playerId = sanitizePlayerId(playerId);
  req.body.score = Number(score);

  next();
}

/**
 * Validate player ID parameter
 */
function validatePlayerId(req, res, next) {
  const { playerId } = req.params;

  if (!playerId || typeof playerId !== 'string' || playerId.trim().length === 0) {
    return res.status(400).json({
      success: false,
      error: 'Valid playerId is required',
    });
  }

  req.params.playerId = sanitizePlayerId(playerId);

  next();
}

/**
 * Validate pagination query parameters
 */
function validatePagination(req, res, next) {
  const { limit, offset } = req.query;

  if (limit !== undefined) {
    const parsedLimit = parseInt(limit, 10);
    if (isNaN(parsedLimit) || parsedLimit < 1) {
      return res.status(400).json({
        success: false,
        error: 'limit must be a positive integer',
      });
    }
    req.query.limit = Math.min(parsedLimit, 1000); // Max 1000 results
  }

  if (offset !== undefined) {
    const parsedOffset = parseInt(offset, 10);
    if (isNaN(parsedOffset) || parsedOffset < 0) {
      return res.status(400).json({
        success: false,
        error: 'offset must be a non-negative integer',
      });
    }
    req.query.offset = parsedOffset;
  }

  next();
}

/**
 * Validate score range parameters
 */
function validateScoreRange(req, res, next) {
  const { minScore, maxScore } = req.query;

  if (minScore !== undefined && !isValidScore(Number(minScore))) {
    return res.status(400).json({
      success: false,
      error: 'minScore must be a valid number',
    });
  }

  if (maxScore !== undefined && !isValidScore(Number(maxScore))) {
    return res.status(400).json({
      success: false,
      error: 'maxScore must be a valid number',
    });
  }

  if (minScore !== undefined && maxScore !== undefined) {
    if (Number(minScore) > Number(maxScore)) {
      return res.status(400).json({
        success: false,
        error: 'minScore cannot be greater than maxScore',
      });
    }
  }

  next();
}

module.exports = {
  validateScoreUpdate,
  validatePlayerId,
  validatePagination,
  validateScoreRange,
};

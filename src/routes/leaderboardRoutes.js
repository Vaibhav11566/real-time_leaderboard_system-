const express = require('express');
const leaderboardController = require('../controllers/leaderboardController');

const router = express.Router();

/**
 * Leaderboard Routes
 *
 * Base path: /api/leaderboard
 */

// Score management
router.post('/score', leaderboardController.updateScore.bind(leaderboardController));

// Leaderboard queries
router.get('/top', leaderboardController.getTopPlayers.bind(leaderboardController));
router.get('/range', leaderboardController.getPlayersByScoreRange.bind(leaderboardController));
router.get('/count', leaderboardController.getTotalPlayers.bind(leaderboardController));

// Player-specific queries
router.get('/player/:playerId/rank', leaderboardController.getPlayerRank.bind(leaderboardController));
router.get('/player/:playerId/neighbors', leaderboardController.getPlayerNeighbors.bind(leaderboardController));
router.delete('/player/:playerId', leaderboardController.removePlayer.bind(leaderboardController));

// Metadata
router.get('/game-modes', leaderboardController.getGameModes.bind(leaderboardController));
router.get('/regions', leaderboardController.getRegions.bind(leaderboardController));

// Admin operations
router.post('/reset-daily', leaderboardController.resetDailyLeaderboard.bind(leaderboardController));

module.exports = router;

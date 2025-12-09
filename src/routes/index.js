const express = require('express');
const leaderboardRoutes = require('./leaderboardRoutes');
const leaderboardController = require('../controllers/leaderboardController');

const router = express.Router();

// Health check endpoint
router.get('/health', leaderboardController.healthCheck.bind(leaderboardController));

// API routes
router.use('/leaderboard', leaderboardRoutes);

module.exports = router;

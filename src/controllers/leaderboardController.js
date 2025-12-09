const leaderboardService = require('../services/leaderboardService');
const socketService = require('../services/socketService');

/**
 * Leaderboard Controller
 * Handles HTTP requests for leaderboard operations
 */
class LeaderboardController {
  /**
   * Update player score
   * POST /api/leaderboard/score
   */
  async updateScore(req, res) {
    try {
      const { playerId, score, gameMode, region, playerData, incrementScore } = req.body;

      if (!playerId) {
        return res.status(400).json({
          success: false,
          error: 'playerId is required',
        });
      }

      if (score === undefined || score === null) {
        return res.status(400).json({
          success: false,
          error: 'score is required',
        });
      }

      const result = await leaderboardService.updateScore(playerId, score, {
        gameMode,
        region,
        playerData,
        incrementScore,
      });

      // Broadcast update via WebSocket
      socketService.broadcastLeaderboardUpdate(
        gameMode || 'default',
        region || 'global',
        {
          type: 'score_update',
          player: result,
        }
      );

      res.json({
        success: true,
        data: result,
      });
    } catch (error) {
      console.error('[Controller] Update score error:', error.message);
      res.status(500).json({
        success: false,
        error: 'Failed to update score',
      });
    }
  }

  /**
   * Get top N players
   * GET /api/leaderboard/top
   */
  async getTopPlayers(req, res) {
    try {
      const {
        limit = 10,
        gameMode,
        region,
        daily
      } = req.query;

      const players = await leaderboardService.getTopPlayers(parseInt(limit, 10), {
        gameMode,
        region,
        isDaily: daily === 'true',
      });

      res.json({
        success: true,
        data: players,
        meta: {
          count: players.length,
          gameMode: gameMode || 'default',
          region: region || 'global',
          isDaily: daily === 'true',
        },
      });
    } catch (error) {
      console.error('[Controller] Get top players error:', error.message);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch top players',
      });
    }
  }

  /**
   * Get player rank
   * GET /api/leaderboard/player/:playerId/rank
   */
  async getPlayerRank(req, res) {
    try {
      const { playerId } = req.params;
      const { gameMode, region, daily } = req.query;

      const result = await leaderboardService.getPlayerRank(playerId, {
        gameMode,
        region,
        isDaily: daily === 'true',
      });

      if (!result) {
        return res.status(404).json({
          success: false,
          error: 'Player not found in leaderboard',
        });
      }

      res.json({
        success: true,
        data: result,
      });
    } catch (error) {
      console.error('[Controller] Get player rank error:', error.message);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch player rank',
      });
    }
  }

  /**
   * Get player neighbors (surrounding players)
   * GET /api/leaderboard/player/:playerId/neighbors
   */
  async getPlayerNeighbors(req, res) {
    try {
      const { playerId } = req.params;
      const { range = 5, gameMode, region } = req.query;

      const neighbors = await leaderboardService.getPlayerNeighbors(
        playerId,
        parseInt(range, 10),
        { gameMode, region }
      );

      if (!neighbors.length) {
        return res.status(404).json({
          success: false,
          error: 'Player not found or no neighbors available',
        });
      }

      res.json({
        success: true,
        data: neighbors,
      });
    } catch (error) {
      console.error('[Controller] Get neighbors error:', error.message);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch player neighbors',
      });
    }
  }

  /**
   * Get players by score range
   * GET /api/leaderboard/range
   */
  async getPlayersByScoreRange(req, res) {
    try {
      const { minScore, maxScore, gameMode, region, limit = 100 } = req.query;

      if (!minScore || !maxScore) {
        return res.status(400).json({
          success: false,
          error: 'minScore and maxScore are required',
        });
      }

      const players = await leaderboardService.getPlayersByScoreRange(
        parseFloat(minScore),
        parseFloat(maxScore),
        { gameMode, region, limit: parseInt(limit, 10) }
      );

      res.json({
        success: true,
        data: players,
        meta: {
          count: players.length,
          minScore: parseFloat(minScore),
          maxScore: parseFloat(maxScore),
        },
      });
    } catch (error) {
      console.error('[Controller] Get by score range error:', error.message);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch players by score range',
      });
    }
  }

  /**
   * Remove player from leaderboard
   * DELETE /api/leaderboard/player/:playerId
   */
  async removePlayer(req, res) {
    try {
      const { playerId } = req.params;
      const { gameMode, region } = req.query;

      const result = await leaderboardService.removePlayer(playerId, {
        gameMode,
        region,
      });

      // Broadcast removal via WebSocket
      socketService.broadcastLeaderboardUpdate(
        gameMode || 'default',
        region || 'global',
        {
          type: 'player_removed',
          playerId,
        }
      );

      res.json({
        success: true,
        data: result,
      });
    } catch (error) {
      console.error('[Controller] Remove player error:', error.message);
      res.status(500).json({
        success: false,
        error: 'Failed to remove player',
      });
    }
  }

  /**
   * Get total player count
   * GET /api/leaderboard/count
   */
  async getTotalPlayers(req, res) {
    try {
      const { gameMode, region, daily } = req.query;

      const count = await leaderboardService.getTotalPlayers({
        gameMode,
        region,
        isDaily: daily === 'true',
      });

      res.json({
        success: true,
        data: { count },
        meta: {
          gameMode: gameMode || 'default',
          region: region || 'global',
          isDaily: daily === 'true',
        },
      });
    } catch (error) {
      console.error('[Controller] Get total players error:', error.message);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch player count',
      });
    }
  }

  /**
   * Get available game modes
   * GET /api/leaderboard/game-modes
   */
  async getGameModes(req, res) {
    try {
      const gameModes = await leaderboardService.getGameModes();

      res.json({
        success: true,
        data: gameModes,
      });
    } catch (error) {
      console.error('[Controller] Get game modes error:', error.message);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch game modes',
      });
    }
  }

  /**
   * Get available regions for a game mode
   * GET /api/leaderboard/regions
   */
  async getRegions(req, res) {
    try {
      const { gameMode } = req.query;

      const regions = await leaderboardService.getRegions(gameMode);

      res.json({
        success: true,
        data: regions,
      });
    } catch (error) {
      console.error('[Controller] Get regions error:', error.message);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch regions',
      });
    }
  }

  /**
   * Reset daily leaderboard (admin endpoint)
   * POST /api/leaderboard/reset-daily
   */
  async resetDailyLeaderboard(req, res) {
    try {
      const { gameMode, region } = req.body;

      const result = await leaderboardService.resetDailyLeaderboard(gameMode, region);

      // Broadcast reset notification
      socketService.broadcastDailyReset(
        gameMode || 'default',
        region || 'global'
      );

      res.json({
        success: true,
        data: result,
      });
    } catch (error) {
      console.error('[Controller] Reset daily error:', error.message);
      res.status(500).json({
        success: false,
        error: 'Failed to reset daily leaderboard',
      });
    }
  }

  /**
   * Health check endpoint
   * GET /api/health
   */
  async healthCheck(req, res) {
    try {
      const connectedClients = socketService.getConnectedClientsCount();

      res.json({
        success: true,
        data: {
          status: 'healthy',
          timestamp: new Date().toISOString(),
          connectedClients,
        },
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: 'Service unhealthy',
      });
    }
  }
}

module.exports = new LeaderboardController();

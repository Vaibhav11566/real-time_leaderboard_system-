const redisService = require('./redisService');
const config = require('../config');

/**
 * Leaderboard Service
 * Uses Redis Sorted Sets for efficient leaderboard operations
 *
 * Key naming convention:
 * - leaderboard:{gameMode}:{region} - Main leaderboard sorted set
 * - player:{playerId} - Player metadata hash
 * - leaderboard:{gameMode}:{region}:daily - Daily leaderboard with TTL
 */
class LeaderboardService {
  constructor() {
    this.LEADERBOARD_PREFIX = 'leaderboard';
    this.PLAYER_PREFIX = 'player';
    this.DEFAULT_GAME_MODE = 'default';
    this.DEFAULT_REGION = 'global';
  }

  /**
   * Generate leaderboard key based on game mode and region
   */
  getLeaderboardKey(gameMode = this.DEFAULT_GAME_MODE, region = this.DEFAULT_REGION, isDaily = false) {
    const key = `${this.LEADERBOARD_PREFIX}:${gameMode}:${region}`;
    return isDaily ? `${key}:daily` : key;
  }

  /**
   * Generate player metadata key
   */
  getPlayerKey(playerId) {
    return `${this.PLAYER_PREFIX}:${playerId}`;
  }

  /**
   * Update or set a player's score
   * @param {string} playerId - Unique player identifier
   * @param {number} score - Player's score
   * @param {object} options - Additional options (gameMode, region, playerData)
   * @returns {Promise<object>} Updated player info with rank
   */
  async updateScore(playerId, score, options = {}) {
    const redis = redisService.getClient();
    const {
      gameMode = this.DEFAULT_GAME_MODE,
      region = this.DEFAULT_REGION,
      playerData = {},
      incrementScore = false
    } = options;

    const leaderboardKey = this.getLeaderboardKey(gameMode, region);
    const dailyLeaderboardKey = this.getLeaderboardKey(gameMode, region, true);
    const playerKey = this.getPlayerKey(playerId);

    // Use pipeline for atomic operations
    const pipeline = redis.pipeline();

    if (incrementScore) {
      // Increment score instead of setting it
      pipeline.zincrby(leaderboardKey, score, playerId);
      pipeline.zincrby(dailyLeaderboardKey, score, playerId);
    } else {
      // Set absolute score
      pipeline.zadd(leaderboardKey, score, playerId);
      pipeline.zadd(dailyLeaderboardKey, score, playerId);
    }

    // Store player metadata
    const metadata = {
      playerId,
      gameMode,
      region,
      lastUpdated: Date.now(),
      ...playerData,
    };
    pipeline.hset(playerKey, metadata);

    await pipeline.exec();

    // Get updated rank (0-indexed, so add 1)
    const rank = await redis.zrevrank(leaderboardKey, playerId);
    const currentScore = await redis.zscore(leaderboardKey, playerId);

    return {
      playerId,
      score: parseFloat(currentScore),
      rank: rank !== null ? rank + 1 : null,
      gameMode,
      region,
    };
  }

  /**
   * Get top N players from leaderboard
   * @param {number} limit - Number of top players to fetch
   * @param {object} options - Filter options (gameMode, region, isDaily)
   * @returns {Promise<Array>} Array of players with scores and ranks
   */
  async getTopPlayers(limit = config.leaderboard.defaultSize, options = {}) {
    const redis = redisService.getClient();
    const {
      gameMode = this.DEFAULT_GAME_MODE,
      region = this.DEFAULT_REGION,
      isDaily = false
    } = options;

    const leaderboardKey = this.getLeaderboardKey(gameMode, region, isDaily);

    // ZREVRANGE returns members in descending score order with scores
    const results = await redis.zrevrange(leaderboardKey, 0, limit - 1, 'WITHSCORES');

    // Parse results into player objects
    const players = [];
    for (let i = 0; i < results.length; i += 2) {
      const playerId = results[i];
      const score = parseFloat(results[i + 1]);

      // Fetch player metadata
      const playerKey = this.getPlayerKey(playerId);
      const playerData = await redis.hgetall(playerKey);

      players.push({
        rank: Math.floor(i / 2) + 1,
        playerId,
        score,
        ...playerData,
      });
    }

    return players;
  }

  /**
   * Get a specific player's rank and score
   * @param {string} playerId - Player identifier
   * @param {object} options - Filter options
   * @returns {Promise<object|null>} Player info or null if not found
   */
  async getPlayerRank(playerId, options = {}) {
    const redis = redisService.getClient();
    const {
      gameMode = this.DEFAULT_GAME_MODE,
      region = this.DEFAULT_REGION,
      isDaily = false
    } = options;

    const leaderboardKey = this.getLeaderboardKey(gameMode, region, isDaily);

    const [rank, score] = await Promise.all([
      redis.zrevrank(leaderboardKey, playerId),
      redis.zscore(leaderboardKey, playerId),
    ]);

    if (rank === null) {
      return null;
    }

    const playerKey = this.getPlayerKey(playerId);
    const playerData = await redis.hgetall(playerKey);

    return {
      playerId,
      rank: rank + 1,
      score: parseFloat(score),
      gameMode,
      region,
      ...playerData,
    };
  }

  /**
   * Get players around a specific player (neighbors)
   * @param {string} playerId - Center player
   * @param {number} range - Number of players above and below
   * @param {object} options - Filter options
   * @returns {Promise<Array>} Array of neighboring players
   */
  async getPlayerNeighbors(playerId, range = 5, options = {}) {
    const redis = redisService.getClient();
    const {
      gameMode = this.DEFAULT_GAME_MODE,
      region = this.DEFAULT_REGION
    } = options;

    const leaderboardKey = this.getLeaderboardKey(gameMode, region);

    // Get player's current rank
    const rank = await redis.zrevrank(leaderboardKey, playerId);
    if (rank === null) {
      return [];
    }

    // Calculate range boundaries
    const start = Math.max(0, rank - range);
    const end = rank + range;

    // Get players in range
    const results = await redis.zrevrange(leaderboardKey, start, end, 'WITHSCORES');

    const players = [];
    for (let i = 0; i < results.length; i += 2) {
      const pid = results[i];
      const score = parseFloat(results[i + 1]);

      const playerKey = this.getPlayerKey(pid);
      const playerData = await redis.hgetall(playerKey);

      players.push({
        rank: start + Math.floor(i / 2) + 1,
        playerId: pid,
        score,
        isCurrentPlayer: pid === playerId,
        ...playerData,
      });
    }

    return players;
  }

  /**
   * Get players by score range
   * @param {number} minScore - Minimum score
   * @param {number} maxScore - Maximum score
   * @param {object} options - Filter options
   * @returns {Promise<Array>} Players within score range
   */
  async getPlayersByScoreRange(minScore, maxScore, options = {}) {
    const redis = redisService.getClient();
    const {
      gameMode = this.DEFAULT_GAME_MODE,
      region = this.DEFAULT_REGION,
      limit = 100
    } = options;

    const leaderboardKey = this.getLeaderboardKey(gameMode, region);

    const results = await redis.zrevrangebyscore(
      leaderboardKey,
      maxScore,
      minScore,
      'WITHSCORES',
      'LIMIT',
      0,
      limit
    );

    const players = [];
    for (let i = 0; i < results.length; i += 2) {
      players.push({
        playerId: results[i],
        score: parseFloat(results[i + 1]),
      });
    }

    return players;
  }

  /**
   * Remove a player from the leaderboard
   * @param {string} playerId - Player to remove
   * @param {object} options - Filter options
   */
  async removePlayer(playerId, options = {}) {
    const redis = redisService.getClient();
    const {
      gameMode = this.DEFAULT_GAME_MODE,
      region = this.DEFAULT_REGION
    } = options;

    const leaderboardKey = this.getLeaderboardKey(gameMode, region);
    const dailyLeaderboardKey = this.getLeaderboardKey(gameMode, region, true);
    const playerKey = this.getPlayerKey(playerId);

    await redis.pipeline()
      .zrem(leaderboardKey, playerId)
      .zrem(dailyLeaderboardKey, playerId)
      .del(playerKey)
      .exec();

    return { removed: true, playerId };
  }

  /**
   * Get total number of players in leaderboard
   * @param {object} options - Filter options
   * @returns {Promise<number>} Total player count
   */
  async getTotalPlayers(options = {}) {
    const redis = redisService.getClient();
    const {
      gameMode = this.DEFAULT_GAME_MODE,
      region = this.DEFAULT_REGION,
      isDaily = false
    } = options;

    const leaderboardKey = this.getLeaderboardKey(gameMode, region, isDaily);
    return redis.zcard(leaderboardKey);
  }

  /**
   * Reset daily leaderboard (called by cron job)
   * @param {string} gameMode - Game mode to reset
   * @param {string} region - Region to reset
   */
  async resetDailyLeaderboard(gameMode = this.DEFAULT_GAME_MODE, region = this.DEFAULT_REGION) {
    const redis = redisService.getClient();
    const dailyLeaderboardKey = this.getLeaderboardKey(gameMode, region, true);

    // Archive the daily leaderboard before reset
    const archiveKey = `${dailyLeaderboardKey}:archive:${Date.now()}`;

    // Copy current daily to archive, then delete
    await redis.copy(dailyLeaderboardKey, archiveKey);
    await redis.del(dailyLeaderboardKey);

    // Set TTL on archive (keep for 7 days)
    await redis.expire(archiveKey, 7 * 24 * 60 * 60);

    console.log(`[Leaderboard] Daily leaderboard reset: ${dailyLeaderboardKey}`);
    return { reset: true, gameMode, region };
  }

  /**
   * Set TTL on daily leaderboard
   * @param {number} ttlSeconds - Time to live in seconds
   * @param {object} options - Filter options
   */
  async setDailyTTL(ttlSeconds, options = {}) {
    const redis = redisService.getClient();
    const {
      gameMode = this.DEFAULT_GAME_MODE,
      region = this.DEFAULT_REGION
    } = options;

    const dailyLeaderboardKey = this.getLeaderboardKey(gameMode, region, true);
    await redis.expire(dailyLeaderboardKey, ttlSeconds);

    return { ttlSet: true, ttlSeconds, key: dailyLeaderboardKey };
  }

  /**
   * Get all available game modes
   * @returns {Promise<Array>} List of game modes
   */
  async getGameModes() {
    const redis = redisService.getClient();
    const keys = await redis.keys(`${this.LEADERBOARD_PREFIX}:*`);

    const gameModes = new Set();
    keys.forEach(key => {
      const parts = key.split(':');
      if (parts.length >= 2) {
        gameModes.add(parts[1]);
      }
    });

    return Array.from(gameModes);
  }

  /**
   * Get all available regions for a game mode
   * @param {string} gameMode - Game mode
   * @returns {Promise<Array>} List of regions
   */
  async getRegions(gameMode = this.DEFAULT_GAME_MODE) {
    const redis = redisService.getClient();
    const keys = await redis.keys(`${this.LEADERBOARD_PREFIX}:${gameMode}:*`);

    const regions = new Set();
    keys.forEach(key => {
      const parts = key.split(':');
      if (parts.length >= 3 && !parts[2].includes('daily')) {
        regions.add(parts[2]);
      }
    });

    return Array.from(regions);
  }
}

module.exports = new LeaderboardService();

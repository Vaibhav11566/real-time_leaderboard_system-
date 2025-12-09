const cron = require('node-cron');
const leaderboardService = require('./leaderboardService');
const socketService = require('./socketService');
const config = require('../config');

/**
 * Cron Service
 * Handles scheduled tasks like daily leaderboard resets
 */
class CronService {
  constructor() {
    this.jobs = new Map();
  }

  /**
   * Initialize cron jobs
   */
  initialize() {
    if (config.leaderboard.dailyResetEnabled) {
      this.setupDailyReset();
    }

    console.log('[Cron] Service initialized');
  }

  /**
   * Setup daily leaderboard reset job
   * Default: Runs at midnight (00:00) every day
   */
  setupDailyReset() {
    const cronExpression = config.leaderboard.dailyResetCron;

    const job = cron.schedule(cronExpression, async () => {
      console.log('[Cron] Starting daily leaderboard reset...');

      try {
        // Get all game modes and regions
        const gameModes = await leaderboardService.getGameModes();

        for (const gameMode of gameModes) {
          const regions = await leaderboardService.getRegions(gameMode);

          for (const region of regions) {
            // Reset daily leaderboard
            await leaderboardService.resetDailyLeaderboard(gameMode, region);

            // Broadcast reset notification to connected clients
            socketService.broadcastDailyReset(gameMode, region);

            console.log(`[Cron] Reset daily leaderboard: ${gameMode}:${region}`);
          }
        }

        // Also reset default leaderboard if no game modes found
        if (gameModes.length === 0) {
          await leaderboardService.resetDailyLeaderboard('default', 'global');
          socketService.broadcastDailyReset('default', 'global');
        }

        console.log('[Cron] Daily leaderboard reset completed');
      } catch (error) {
        console.error('[Cron] Daily reset error:', error.message);
      }
    }, {
      scheduled: true,
      timezone: 'UTC',
    });

    this.jobs.set('dailyReset', job);
    console.log(`[Cron] Daily reset job scheduled: ${cronExpression}`);
  }

  /**
   * Manually trigger daily reset
   */
  async triggerDailyReset() {
    console.log('[Cron] Manually triggering daily reset...');

    try {
      const gameModes = await leaderboardService.getGameModes();

      if (gameModes.length === 0) {
        await leaderboardService.resetDailyLeaderboard('default', 'global');
        socketService.broadcastDailyReset('default', 'global');
        return { success: true, message: 'Default daily leaderboard reset' };
      }

      for (const gameMode of gameModes) {
        const regions = await leaderboardService.getRegions(gameMode);

        for (const region of regions) {
          await leaderboardService.resetDailyLeaderboard(gameMode, region);
          socketService.broadcastDailyReset(gameMode, region);
        }
      }

      return { success: true, message: 'All daily leaderboards reset' };
    } catch (error) {
      console.error('[Cron] Manual reset error:', error.message);
      return { success: false, error: error.message };
    }
  }

  /**
   * Stop all cron jobs
   */
  stopAll() {
    this.jobs.forEach((job, name) => {
      job.stop();
      console.log(`[Cron] Stopped job: ${name}`);
    });
    this.jobs.clear();
  }

  /**
   * Get status of all cron jobs
   */
  getStatus() {
    const status = {};
    this.jobs.forEach((job, name) => {
      status[name] = {
        running: job.status() !== 'stopped',
      };
    });
    return status;
  }
}

module.exports = new CronService();

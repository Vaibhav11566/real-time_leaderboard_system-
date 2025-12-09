require('dotenv').config();

module.exports = {
  server: {
    port: parseInt(process.env.PORT, 10) || 3000,
    nodeEnv: process.env.NODE_ENV || 'development',
  },
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT, 10) || 6379,
    password: process.env.REDIS_PASSWORD || undefined,
    db: parseInt(process.env.REDIS_DB, 10) || 0,
  },
  leaderboard: {
    defaultSize: parseInt(process.env.DEFAULT_LEADERBOARD_SIZE, 10) || 100,
    dailyResetEnabled: process.env.DAILY_RESET_ENABLED === 'true',
    dailyResetCron: process.env.DAILY_RESET_CRON || '0 0 * * *',
  },
  cors: {
    origin: process.env.CORS_ORIGIN || '*',
  },
};

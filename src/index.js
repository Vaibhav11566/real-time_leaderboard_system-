const http = require('http');
const express = require('express');
const cors = require('cors');

const config = require('./config');
const routes = require('./routes');
const redisService = require('./services/redisService');
const socketService = require('./services/socketService');
const cronService = require('./services/cronService');

const app = express();
const server = http.createServer(app);

// Middleware
app.use(cors({
  origin: config.cors.origin,
  credentials: true,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// API Routes
app.use('/api', routes);

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    service: 'Real-Time Leaderboard System',
    version: '1.0.0',
    endpoints: {
      health: '/api/health',
      leaderboard: '/api/leaderboard',
      websocket: 'ws://localhost:' + config.server.port,
    },
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: 'Endpoint not found',
  });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('[Server] Error:', err.message);
  res.status(500).json({
    success: false,
    error: config.server.nodeEnv === 'development' ? err.message : 'Internal server error',
  });
});

/**
 * Initialize and start the server
 */
async function startServer() {
  try {
    // Connect to Redis
    console.log('[Server] Connecting to Redis...');
    await redisService.connect();

    // Initialize Socket.io
    console.log('[Server] Initializing Socket.io...');
    socketService.initialize(server);

    // Initialize Cron jobs
    console.log('[Server] Initializing Cron service...');
    cronService.initialize();

    // Start HTTP server
    server.listen(config.server.port, () => {
      console.log('');
      console.log('========================================');
      console.log('  Real-Time Leaderboard System');
      console.log('========================================');
      console.log(`  Environment: ${config.server.nodeEnv}`);
      console.log(`  HTTP Server: http://localhost:${config.server.port}`);
      console.log(`  WebSocket:   ws://localhost:${config.server.port}`);
      console.log(`  Redis:       ${config.redis.host}:${config.redis.port}`);
      console.log('========================================');
      console.log('');
    });
  } catch (error) {
    console.error('[Server] Failed to start:', error.message);
    process.exit(1);
  }
}

/**
 * Graceful shutdown handler
 */
async function gracefulShutdown(signal) {
  console.log(`\n[Server] Received ${signal}, shutting down gracefully...`);

  // Stop cron jobs
  cronService.stopAll();

  // Close server
  server.close(async () => {
    console.log('[Server] HTTP server closed');

    // Disconnect from Redis
    await redisService.disconnect();

    console.log('[Server] Shutdown complete');
    process.exit(0);
  });

  // Force close after 10 seconds
  setTimeout(() => {
    console.error('[Server] Forced shutdown after timeout');
    process.exit(1);
  }, 10000);
}

// Handle shutdown signals
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  console.error('[Server] Uncaught exception:', error);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('[Server] Unhandled rejection at:', promise, 'reason:', reason);
});

// Start the server
startServer();

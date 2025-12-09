const { Server } = require('socket.io');
const leaderboardService = require('./leaderboardService');
const config = require('../config');

class SocketService {
  constructor() {
    this.io = null;
    this.connectedClients = new Map();
  }

  /**
   * Initialize Socket.io server
   * @param {http.Server} httpServer - HTTP server instance
   */
  initialize(httpServer) {
    this.io = new Server(httpServer, {
      cors: {
        origin: config.cors.origin,
        methods: ['GET', 'POST'],
        credentials: true,
      },
      pingTimeout: 60000,
      pingInterval: 25000,
    });

    this.setupEventHandlers();
    console.log('[Socket.io] Initialized successfully');
    return this.io;
  }

  /**
   * Setup Socket.io event handlers
   */
  setupEventHandlers() {
    this.io.on('connection', (socket) => {
      console.log(`[Socket.io] Client connected: ${socket.id}`);
      this.connectedClients.set(socket.id, {
        connectedAt: Date.now(),
        subscriptions: [],
      });

      // Handle player score update
      socket.on('score:update', async (data, callback) => {
        try {
          const { playerId, score, gameMode, region, playerData, incrementScore } = data;

          if (!playerId || score === undefined) {
            return callback?.({ error: 'playerId and score are required' });
          }

          const result = await leaderboardService.updateScore(playerId, score, {
            gameMode,
            region,
            playerData,
            incrementScore,
          });

          // Broadcast score update to all clients in the same room
          const room = `leaderboard:${gameMode || 'default'}:${region || 'global'}`;
          this.io.to(room).emit('leaderboard:updated', {
            type: 'score_update',
            player: result,
            timestamp: Date.now(),
          });

          callback?.({ success: true, data: result });
        } catch (error) {
          console.error('[Socket.io] Score update error:', error.message);
          callback?.({ error: error.message });
        }
      });

      // Handle get top players request
      socket.on('leaderboard:getTop', async (data, callback) => {
        try {
          const { limit = 10, gameMode, region, isDaily } = data || {};

          const players = await leaderboardService.getTopPlayers(limit, {
            gameMode,
            region,
            isDaily,
          });

          callback?.({ success: true, data: players });
        } catch (error) {
          console.error('[Socket.io] Get top players error:', error.message);
          callback?.({ error: error.message });
        }
      });

      // Handle get player rank request
      socket.on('player:getRank', async (data, callback) => {
        try {
          const { playerId, gameMode, region, isDaily } = data;

          if (!playerId) {
            return callback?.({ error: 'playerId is required' });
          }

          const result = await leaderboardService.getPlayerRank(playerId, {
            gameMode,
            region,
            isDaily,
          });

          callback?.({ success: true, data: result });
        } catch (error) {
          console.error('[Socket.io] Get player rank error:', error.message);
          callback?.({ error: error.message });
        }
      });

      // Handle get player neighbors request
      socket.on('player:getNeighbors', async (data, callback) => {
        try {
          const { playerId, range = 5, gameMode, region } = data;

          if (!playerId) {
            return callback?.({ error: 'playerId is required' });
          }

          const neighbors = await leaderboardService.getPlayerNeighbors(playerId, range, {
            gameMode,
            region,
          });

          callback?.({ success: true, data: neighbors });
        } catch (error) {
          console.error('[Socket.io] Get neighbors error:', error.message);
          callback?.({ error: error.message });
        }
      });

      // Subscribe to leaderboard updates for specific game mode and region
      socket.on('leaderboard:subscribe', (data, callback) => {
        try {
          const { gameMode = 'default', region = 'global' } = data || {};
          const room = `leaderboard:${gameMode}:${region}`;

          socket.join(room);

          // Track subscription
          const clientData = this.connectedClients.get(socket.id);
          if (clientData) {
            clientData.subscriptions.push(room);
          }

          console.log(`[Socket.io] Client ${socket.id} subscribed to ${room}`);
          callback?.({ success: true, room });
        } catch (error) {
          console.error('[Socket.io] Subscribe error:', error.message);
          callback?.({ error: error.message });
        }
      });

      // Unsubscribe from leaderboard updates
      socket.on('leaderboard:unsubscribe', (data, callback) => {
        try {
          const { gameMode = 'default', region = 'global' } = data || {};
          const room = `leaderboard:${gameMode}:${region}`;

          socket.leave(room);

          // Remove subscription tracking
          const clientData = this.connectedClients.get(socket.id);
          if (clientData) {
            clientData.subscriptions = clientData.subscriptions.filter(r => r !== room);
          }

          console.log(`[Socket.io] Client ${socket.id} unsubscribed from ${room}`);
          callback?.({ success: true, room });
        } catch (error) {
          console.error('[Socket.io] Unsubscribe error:', error.message);
          callback?.({ error: error.message });
        }
      });

      // Handle player removal
      socket.on('player:remove', async (data, callback) => {
        try {
          const { playerId, gameMode, region } = data;

          if (!playerId) {
            return callback?.({ error: 'playerId is required' });
          }

          const result = await leaderboardService.removePlayer(playerId, {
            gameMode,
            region,
          });

          // Broadcast removal to subscribers
          const room = `leaderboard:${gameMode || 'default'}:${region || 'global'}`;
          this.io.to(room).emit('leaderboard:updated', {
            type: 'player_removed',
            playerId,
            timestamp: Date.now(),
          });

          callback?.({ success: true, data: result });
        } catch (error) {
          console.error('[Socket.io] Player remove error:', error.message);
          callback?.({ error: error.message });
        }
      });

      // Handle disconnect
      socket.on('disconnect', (reason) => {
        console.log(`[Socket.io] Client disconnected: ${socket.id} (${reason})`);
        this.connectedClients.delete(socket.id);
      });

      // Handle errors
      socket.on('error', (error) => {
        console.error(`[Socket.io] Socket error for ${socket.id}:`, error.message);
      });
    });
  }

  /**
   * Broadcast leaderboard update to all subscribed clients
   * @param {string} gameMode - Game mode
   * @param {string} region - Region
   * @param {object} data - Update data
   */
  broadcastLeaderboardUpdate(gameMode, region, data) {
    const room = `leaderboard:${gameMode}:${region}`;
    this.io.to(room).emit('leaderboard:updated', {
      ...data,
      timestamp: Date.now(),
    });
  }

  /**
   * Broadcast daily reset notification
   * @param {string} gameMode - Game mode
   * @param {string} region - Region
   */
  broadcastDailyReset(gameMode, region) {
    const room = `leaderboard:${gameMode}:${region}`;
    this.io.to(room).emit('leaderboard:dailyReset', {
      gameMode,
      region,
      timestamp: Date.now(),
    });
  }

  /**
   * Get connected clients count
   * @returns {number} Number of connected clients
   */
  getConnectedClientsCount() {
    return this.connectedClients.size;
  }

  /**
   * Get Socket.io instance
   * @returns {Server} Socket.io server instance
   */
  getIO() {
    return this.io;
  }
}

module.exports = new SocketService();

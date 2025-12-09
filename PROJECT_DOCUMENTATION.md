# Real-Time Leaderboard System - Project Documentation

## Table of Contents
1. [Overview](#overview)
2. [Architecture](#architecture)
3. [Technology Stack](#technology-stack)
4. [Project Structure](#project-structure)
5. [Data Model](#data-model)
6. [API Reference](#api-reference)
7. [WebSocket Events](#websocket-events)
8. [Business Logic](#business-logic)
9. [Performance Strategy](#performance-strategy)
10. [Setup & Installation](#setup--installation)
11. [Configuration](#configuration)
12. [Usage Examples](#usage-examples)

---

## Overview

The Real-Time Leaderboard System is a high-performance backend service designed for games that need to track player scores and maintain live leaderboards. It provides both REST APIs and WebSocket connections for real-time updates.

### Key Features
- Real-time score updates via WebSockets
- Top N player queries with filtering
- Multi-region and multi-game-mode support
- Daily leaderboards with automatic TTL resets
- Score range queries
- Player neighbor queries (players ranked around a specific player)

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        Client Layer                              │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────┐   │
│  │  Game Client │  │  Admin Panel │  │  Mobile App          │   │
│  └──────┬───────┘  └──────┬───────┘  └──────────┬───────────┘   │
└─────────┼─────────────────┼─────────────────────┼───────────────┘
          │                 │                     │
          ▼                 ▼                     ▼
┌─────────────────────────────────────────────────────────────────┐
│                      API Gateway Layer                           │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │              Express.js HTTP Server                       │   │
│  │  ┌─────────────────┐  ┌─────────────────────────────┐    │   │
│  │  │   REST API      │  │     Socket.io Server        │    │   │
│  │  │   Endpoints     │  │   (Real-time Events)        │    │   │
│  │  └────────┬────────┘  └──────────────┬──────────────┘    │   │
│  └───────────┼──────────────────────────┼───────────────────┘   │
└──────────────┼──────────────────────────┼───────────────────────┘
               │                          │
               ▼                          ▼
┌─────────────────────────────────────────────────────────────────┐
│                     Service Layer                                │
│  ┌──────────────────┐  ┌─────────────────┐  ┌───────────────┐   │
│  │  Leaderboard     │  │  Socket         │  │  Cron         │   │
│  │  Service         │  │  Service        │  │  Service      │   │
│  │                  │  │                 │  │               │   │
│  │  - Score CRUD    │  │  - Events       │  │  - Daily      │   │
│  │  - Rankings      │  │  - Rooms        │  │    Reset      │   │
│  │  - Filters       │  │  - Broadcasts   │  │  - TTL        │   │
│  └────────┬─────────┘  └────────┬────────┘  └───────┬───────┘   │
└───────────┼─────────────────────┼───────────────────┼───────────┘
            │                     │                   │
            ▼                     ▼                   ▼
┌─────────────────────────────────────────────────────────────────┐
│                      Data Layer                                  │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │                    Redis Service                          │   │
│  │  ┌─────────────────────────────────────────────────────┐ │   │
│  │  │              Redis Server                           │ │   │
│  │  │                                                     │ │   │
│  │  │  Sorted Sets (ZSET):                               │ │   │
│  │  │  - leaderboard:ranked:NA                           │ │   │
│  │  │  - leaderboard:ranked:EU                           │ │   │
│  │  │  - leaderboard:casual:global                       │ │   │
│  │  │  - leaderboard:ranked:NA:daily                     │ │   │
│  │  │                                                     │ │   │
│  │  │  Hashes:                                           │ │   │
│  │  │  - player:{playerId} (metadata)                    │ │   │
│  │  └─────────────────────────────────────────────────────┘ │   │
│  └──────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

---

## Technology Stack

| Component | Technology | Purpose |
|-----------|------------|---------|
| Runtime | Node.js | Server-side JavaScript execution |
| Web Framework | Express.js | HTTP server and routing |
| Real-time | Socket.io | WebSocket communication |
| Database | Redis | High-performance data storage |
| Redis Client | ioredis | Node.js Redis client |
| Scheduling | node-cron | Task scheduling for daily resets |
| Configuration | dotenv | Environment variable management |

### Why Redis?

Redis was chosen over MongoDB for this leaderboard system because:

1. **Sorted Sets (ZSET)**: Native data structure perfect for leaderboards
   - O(log N) for adding/updating scores
   - O(log N) for getting rank
   - O(M + log N) for range queries (M = result size)

2. **In-Memory Performance**: Sub-millisecond response times

3. **Atomic Operations**: `ZADD`, `ZINCRBY`, `ZRANK` are atomic

4. **Built-in Commands**:
   - `ZREVRANK` - Get descending rank
   - `ZREVRANGE` - Get top N elements
   - `ZREVRANGEBYSCORE` - Range queries by score

---

## Project Structure

```
real-time_leaderboard_system/
├── src/
│   ├── config/
│   │   └── index.js              # Configuration management
│   ├── controllers/
│   │   └── leaderboardController.js  # HTTP request handlers
│   ├── middleware/
│   │   └── validation.js         # Request validation
│   ├── routes/
│   │   ├── index.js              # Route aggregator
│   │   └── leaderboardRoutes.js  # Leaderboard API routes
│   ├── services/
│   │   ├── cronService.js        # Scheduled tasks
│   │   ├── leaderboardService.js # Core business logic
│   │   ├── redisService.js       # Redis connection
│   │   └── socketService.js      # WebSocket handling
│   ├── utils/
│   │   └── helpers.js            # Utility functions
│   └── index.js                  # Application entry point
├── .env                          # Environment variables
├── .env.example                  # Environment template
├── .gitignore                    # Git ignore rules
├── package.json                  # Project dependencies
├── CHANGELOG.md                  # Version history
└── PROJECT_DOCUMENTATION.md      # This file
```

---

## Data Model

### Redis Key Structure

```
┌─────────────────────────────────────────────────────────────┐
│                    KEY NAMING CONVENTION                     │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  SORTED SETS (Leaderboards):                                │
│  ───────────────────────────                                │
│  leaderboard:{gameMode}:{region}                            │
│  leaderboard:{gameMode}:{region}:daily                      │
│                                                             │
│  Examples:                                                  │
│  - leaderboard:ranked:NA          (Main ranked NA)          │
│  - leaderboard:ranked:NA:daily    (Daily ranked NA)         │
│  - leaderboard:casual:global      (Casual worldwide)        │
│  - leaderboard:battle-royale:EU   (Battle royale EU)        │
│                                                             │
│  HASHES (Player Metadata):                                  │
│  ─────────────────────────                                  │
│  player:{playerId}                                          │
│                                                             │
│  Example:                                                   │
│  - player:user_12345                                        │
│    Fields: playerId, gameMode, region, lastUpdated, etc.    │
│                                                             │
│  ARCHIVES (Daily Reset Backups):                            │
│  ───────────────────────────────                            │
│  leaderboard:{gameMode}:{region}:daily:archive:{timestamp}  │
│  TTL: 7 days                                                │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

### Sorted Set Structure

```
leaderboard:ranked:NA
┌────────────────┬─────────┐
│    Member      │  Score  │
├────────────────┼─────────┤
│  player_001    │  15000  │  ← Rank 1
│  player_042    │  14500  │  ← Rank 2
│  player_017    │  14200  │  ← Rank 3
│  player_089    │  13800  │  ← Rank 4
│  ...           │  ...    │
└────────────────┴─────────┘
```

### Player Hash Structure

```
player:player_001
┌─────────────────┬────────────────────┐
│     Field       │       Value        │
├─────────────────┼────────────────────┤
│  playerId       │  player_001        │
│  gameMode       │  ranked            │
│  region         │  NA                │
│  lastUpdated    │  1702123456789     │
│  username       │  ProGamer123       │
│  avatar         │  /avatars/001.png  │
└─────────────────┴────────────────────┘
```

---

## API Reference

### Base URL
```
HTTP:      http://localhost:3000/api
WebSocket: ws://localhost:3000
```

### Endpoints

#### Health Check
```http
GET /api/health
```
Response:
```json
{
  "success": true,
  "data": {
    "status": "healthy",
    "timestamp": "2024-12-09T10:00:00.000Z",
    "connectedClients": 42
  }
}
```

#### Update Player Score
```http
POST /api/leaderboard/score
Content-Type: application/json

{
  "playerId": "player_001",
  "score": 1500,
  "gameMode": "ranked",
  "region": "NA",
  "incrementScore": false,
  "playerData": {
    "username": "ProGamer123",
    "avatar": "/avatars/001.png"
  }
}
```
Response:
```json
{
  "success": true,
  "data": {
    "playerId": "player_001",
    "score": 1500,
    "rank": 15,
    "gameMode": "ranked",
    "region": "NA"
  }
}
```

#### Get Top Players
```http
GET /api/leaderboard/top?limit=10&gameMode=ranked&region=NA&daily=false
```
Response:
```json
{
  "success": true,
  "data": [
    {
      "rank": 1,
      "playerId": "player_042",
      "score": 15000,
      "username": "TopPlayer",
      "lastUpdated": "1702123456789"
    },
    {
      "rank": 2,
      "playerId": "player_017",
      "score": 14500,
      "username": "SecondBest"
    }
  ],
  "meta": {
    "count": 10,
    "gameMode": "ranked",
    "region": "NA",
    "isDaily": false
  }
}
```

#### Get Player Rank
```http
GET /api/leaderboard/player/player_001/rank?gameMode=ranked&region=NA
```
Response:
```json
{
  "success": true,
  "data": {
    "playerId": "player_001",
    "rank": 15,
    "score": 1500,
    "gameMode": "ranked",
    "region": "NA",
    "username": "ProGamer123"
  }
}
```

#### Get Player Neighbors
```http
GET /api/leaderboard/player/player_001/neighbors?range=5&gameMode=ranked&region=NA
```
Response:
```json
{
  "success": true,
  "data": [
    { "rank": 10, "playerId": "player_099", "score": 1650, "isCurrentPlayer": false },
    { "rank": 11, "playerId": "player_055", "score": 1600, "isCurrentPlayer": false },
    { "rank": 12, "playerId": "player_001", "score": 1500, "isCurrentPlayer": true },
    { "rank": 13, "playerId": "player_077", "score": 1450, "isCurrentPlayer": false },
    { "rank": 14, "playerId": "player_033", "score": 1400, "isCurrentPlayer": false }
  ]
}
```

#### Get Players by Score Range
```http
GET /api/leaderboard/range?minScore=1000&maxScore=2000&gameMode=ranked&region=NA&limit=50
```

#### Remove Player
```http
DELETE /api/leaderboard/player/player_001?gameMode=ranked&region=NA
```

#### Get Total Players
```http
GET /api/leaderboard/count?gameMode=ranked&region=NA&daily=false
```

#### Get Available Game Modes
```http
GET /api/leaderboard/game-modes
```

#### Get Available Regions
```http
GET /api/leaderboard/regions?gameMode=ranked
```

#### Reset Daily Leaderboard (Admin)
```http
POST /api/leaderboard/reset-daily
Content-Type: application/json

{
  "gameMode": "ranked",
  "region": "NA"
}
```

---

## WebSocket Events

### Connection
```javascript
const socket = io('http://localhost:3000');

socket.on('connect', () => {
  console.log('Connected:', socket.id);
});
```

### Client → Server Events

#### Subscribe to Leaderboard
```javascript
socket.emit('leaderboard:subscribe', {
  gameMode: 'ranked',
  region: 'NA'
}, (response) => {
  console.log('Subscribed:', response);
});
```

#### Update Score
```javascript
socket.emit('score:update', {
  playerId: 'player_001',
  score: 100,
  gameMode: 'ranked',
  region: 'NA',
  incrementScore: true,  // Add to existing score
  playerData: { username: 'ProGamer123' }
}, (response) => {
  console.log('Score updated:', response);
});
```

#### Get Top Players
```javascript
socket.emit('leaderboard:getTop', {
  limit: 10,
  gameMode: 'ranked',
  region: 'NA'
}, (response) => {
  console.log('Top players:', response.data);
});
```

#### Get Player Rank
```javascript
socket.emit('player:getRank', {
  playerId: 'player_001',
  gameMode: 'ranked',
  region: 'NA'
}, (response) => {
  console.log('Player rank:', response.data);
});
```

### Server → Client Events

#### Leaderboard Updated
```javascript
socket.on('leaderboard:updated', (data) => {
  // data.type: 'score_update' | 'player_removed'
  // data.player: Updated player info
  // data.timestamp: Update timestamp
  console.log('Leaderboard updated:', data);
});
```

#### Daily Reset Notification
```javascript
socket.on('leaderboard:dailyReset', (data) => {
  console.log('Daily reset:', data.gameMode, data.region);
});
```

---

## Business Logic

### Score Update Flow

```
┌─────────────────────────────────────────────────────────────┐
│                   SCORE UPDATE FLOW                          │
└─────────────────────────────────────────────────────────────┘

  Client                    Server                    Redis
    │                         │                         │
    │  POST /score            │                         │
    │  or socket:score:update │                         │
    ├────────────────────────►│                         │
    │                         │                         │
    │                         │  PIPELINE:              │
    │                         │  1. ZADD leaderboard    │
    │                         │  2. ZADD daily_lb       │
    │                         │  3. HSET player_meta    │
    │                         ├────────────────────────►│
    │                         │                         │
    │                         │◄────────────────────────┤
    │                         │                         │
    │                         │  Get updated rank       │
    │                         │  ZREVRANK               │
    │                         ├────────────────────────►│
    │                         │                         │
    │                         │◄────────────────────────┤
    │                         │                         │
    │  Response with rank     │                         │
    │◄────────────────────────┤                         │
    │                         │                         │
    │                         │  Broadcast to room      │
    │                         │  io.to(room).emit()     │
    │                         │──────────────┐          │
    │                         │              │          │
    │                         │◄─────────────┘          │
    │                         │                         │
```

### Daily Reset Flow

```
┌─────────────────────────────────────────────────────────────┐
│                   DAILY RESET FLOW                           │
└─────────────────────────────────────────────────────────────┘

  Cron Job                  Server                    Redis
    │                         │                         │
    │  Trigger at 00:00 UTC   │                         │
    ├────────────────────────►│                         │
    │                         │                         │
    │                         │  Get all game modes     │
    │                         │  KEYS leaderboard:*     │
    │                         ├────────────────────────►│
    │                         │                         │
    │                         │◄────────────────────────┤
    │                         │                         │
    │                         │  For each leaderboard:  │
    │                         │  1. COPY to archive     │
    │                         │  2. EXPIRE archive 7d   │
    │                         │  3. DEL daily_lb        │
    │                         ├────────────────────────►│
    │                         │                         │
    │                         │◄────────────────────────┤
    │                         │                         │
    │                         │  Broadcast reset event  │
    │                         │  to all subscribers     │
    │                         │                         │
```

---

## Performance Strategy

### 1. Redis Sorted Sets

The core optimization is using Redis Sorted Sets (ZSET):

| Operation | Time Complexity | Description |
|-----------|-----------------|-------------|
| ZADD | O(log N) | Add/update score |
| ZREVRANK | O(log N) | Get player rank |
| ZREVRANGE | O(log N + M) | Get top M players |
| ZINCRBY | O(log N) | Increment score |
| ZCARD | O(1) | Get total count |

### 2. Pipeline Operations

Multiple Redis commands are batched in a single network round-trip:

```javascript
const pipeline = redis.pipeline();
pipeline.zadd(leaderboardKey, score, playerId);
pipeline.zadd(dailyLeaderboardKey, score, playerId);
pipeline.hset(playerKey, metadata);
await pipeline.exec();  // Single round-trip
```

### 3. Room-Based Broadcasts

WebSocket clients only receive updates for subscribed leaderboards:

```javascript
// Client subscribes to specific leaderboard
socket.join('leaderboard:ranked:NA');

// Server broadcasts only to relevant room
io.to('leaderboard:ranked:NA').emit('leaderboard:updated', data);
```

### 4. Caching Strategy

- **Player Metadata**: Stored in Redis hashes, fetched alongside rank queries
- **Leaderboard Keys**: Cached in memory, refreshed periodically
- **Connection Pooling**: ioredis manages connection pool automatically

### 5. Index Optimization

Redis inherently indexes sorted sets by score. Additional optimizations:

- Separate daily leaderboards avoid scanning entire dataset
- Region/game mode segmentation reduces set sizes
- Archive with TTL prevents unbounded growth

---

## Setup & Installation

### Prerequisites
- Node.js 18+
- Redis 6+

### Installation

```bash
# Clone repository
cd real-time_leaderboard_system

# Install dependencies
npm install

# Configure environment
cp .env.example .env
# Edit .env with your Redis credentials

# Start Redis (if not running)
redis-server

# Start development server
npm run dev

# Or production
npm start
```

---

## Configuration

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| PORT | 3000 | HTTP server port |
| NODE_ENV | development | Environment mode |
| REDIS_HOST | localhost | Redis server host |
| REDIS_PORT | 6379 | Redis server port |
| REDIS_PASSWORD | (empty) | Redis password |
| REDIS_DB | 0 | Redis database index |
| DEFAULT_LEADERBOARD_SIZE | 100 | Default top N limit |
| DAILY_RESET_ENABLED | true | Enable auto daily reset |
| DAILY_RESET_CRON | 0 0 * * * | Cron expression (midnight) |
| CORS_ORIGIN | * | Allowed CORS origins |

---

## Usage Examples

### JavaScript Client Example

```javascript
import { io } from 'socket.io-client';

const socket = io('http://localhost:3000');

// Subscribe to leaderboard updates
socket.emit('leaderboard:subscribe', {
  gameMode: 'ranked',
  region: 'NA'
});

// Listen for real-time updates
socket.on('leaderboard:updated', (data) => {
  if (data.type === 'score_update') {
    updateLeaderboardUI(data.player);
  }
});

// Update player score
function submitScore(playerId, score) {
  socket.emit('score:update', {
    playerId,
    score,
    incrementScore: true,
    gameMode: 'ranked',
    region: 'NA'
  }, (response) => {
    if (response.success) {
      console.log('New rank:', response.data.rank);
    }
  });
}

// Fetch top players
function getTopPlayers() {
  socket.emit('leaderboard:getTop', { limit: 10 }, (response) => {
    displayLeaderboard(response.data);
  });
}
```

### cURL Examples

```bash
# Update score
curl -X POST http://localhost:3000/api/leaderboard/score \
  -H "Content-Type: application/json" \
  -d '{"playerId":"player_001","score":1500,"gameMode":"ranked","region":"NA"}'

# Get top 10 players
curl "http://localhost:3000/api/leaderboard/top?limit=10&gameMode=ranked&region=NA"

# Get player rank
curl "http://localhost:3000/api/leaderboard/player/player_001/rank?gameMode=ranked&region=NA"
```

---

## Author

Vaibhav Dabral

---

## License

ISC

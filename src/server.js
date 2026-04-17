// src/server.js — Main entry point
require('dotenv').config();
const express = require('express');
const http = require('http');
const path = require('path');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const { register, login, authMiddleware } = require('./auth');
const { setupWebSocket } = require('./websocket');
const { initZone } = require('./world');
const { getDb } = require('./db');

// Run DB setup if tables don't exist
require('./setup-db');

const app = express();
const server = http.createServer(app);

// Security & middleware
app.use(helmet({ contentSecurityPolicy: false }));
app.use(compression());
app.use(cors({ origin: '*', methods: ['GET','POST','PUT','DELETE','OPTIONS'] }));
app.use(express.json({ limit: '1mb' }));
app.use(morgan('combined'));

// Rate limiting
const apiLimiter = rateLimit({ windowMs: 60 * 1000, max: 200, standardHeaders: true });
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, message: { error: 'Too many auth attempts' } });
app.use('/api/', apiLimiter);

// Static files
app.use(express.static(path.join(__dirname, '../public'), {
  maxAge: '1h',
  etag: true
}));

// === AUTH ROUTES ===
app.post('/api/auth/register', authLimiter, async (req, res) => {
  const { username, password, class: cls } = req.body;
  if (!username || !password || !cls) return res.status(400).json({ error: 'username, password, class required' });
  if (username.length < 3 || username.length > 20) return res.status(400).json({ error: 'Username must be 3-20 chars' });
  if (password.length < 6) return res.status(400).json({ error: 'Password min 6 chars' });
  if (!/^[a-zA-Z0-9_]+$/.test(username)) return res.status(400).json({ error: 'Alphanumeric usernames only' });
  try {
    const player = await register(username, password, cls);
    const { token } = await login(username, password);
    res.json({ success: true, token, player });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.post('/api/auth/login', authLimiter, async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'username and password required' });
  try {
    const result = await login(username, password);
    res.json(result);
  } catch (e) {
    res.status(401).json({ error: e.message });
  }
});

// === GAME ROUTES ===
app.use('/api/market',    require('./routes/market'));
app.use('/api/player',    require('./routes/player'));
app.use('/api/cosmetics', require('./routes/cosmetics'));

// === LEADERBOARD ===
app.get('/api/leaderboard', (req, res) => {
  const db = getDb();
  try {
    const rows = db.prepare('SELECT * FROM leaderboard LIMIT 20').all();
    res.json({ leaderboard: rows });
  } catch {
    res.json({ leaderboard: [] });
  }
});

// === HEALTH CHECK ===
app.get('/api/health', (req, res) => {
  const db = getDb();
  const playerCount = db.prepare('SELECT COUNT(*) as n FROM players').get();
  const onlineCount = db.prepare('SELECT COUNT(*) as n FROM players WHERE online=1').get();
  res.json({
    status: 'ok',
    uptime: process.uptime(),
    players_total: playerCount.n,
    players_online: onlineCount.n,
    memory: process.memoryUsage(),
    version: '1.0.0'
  });
});

// Catch-all SPA fallback
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// === WEBSOCKET ===
setupWebSocket(server);

// === WORLD INIT ===
initZone('zone_1');

// === START ===
const PORT = process.env.PORT || 8000;
const HOST = process.env.HOST || '0.0.0.0';
server.listen(PORT, HOST, () => {
  console.log(`\n🔥 DIABLO RPG SERVER RUNNING`);
  console.log(`   HTTP:      http://${HOST}:${PORT}`);
  console.log(`   WebSocket: ws://${HOST}:${PORT}/ws`);
  console.log(`   Health:    http://${HOST}:${PORT}/api/health\n`);
});

// Graceful shutdown
process.on('SIGTERM', () => { server.close(() => process.exit(0)); });
process.on('SIGINT',  () => { server.close(() => process.exit(0)); });

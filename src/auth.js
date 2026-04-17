// src/auth.js — JWT auth + player helpers
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('./db');
const config = require('../config/config.json');
const { applyLevelStats } = require('./combat');

const SECRET = process.env.JWT_SECRET || config.server.jwt_secret;

function signToken(payload) {
  return jwt.sign(payload, SECRET, { expiresIn: config.server.jwt_expires });
}

function verifyToken(token) {
  return jwt.verify(token, SECRET);
}

function authMiddleware(req, res, next) {
  const header = req.headers.authorization;
  if (!header) return res.status(401).json({ error: 'No token' });
  const token = header.startsWith('Bearer ') ? header.slice(7) : header;
  try {
    req.user = verifyToken(token);
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

async function register(username, password, playerClass) {
  const db = getDb();
  const existing = db.prepare('SELECT id FROM players WHERE username=?').get(username);
  if (existing) throw new Error('Username taken');

  if (!['warrior','rogue','mage'].includes(playerClass)) throw new Error('Invalid class');

  const hash = await bcrypt.hash(password, 10);
  const id = uuidv4();
  const cls = config.classes[playerClass];

  const levelStats = applyLevelStats({ level: 1, class: playerClass });

  db.prepare(`
    INSERT INTO players (id, username, password, class, level, exp, hp, max_hp, base_dmg, crit_chance, gold)
    VALUES (?, ?, ?, ?, 1, 0, ?, ?, ?, ?, ?)
  `).run(id, username, hash, playerClass, levelStats.max_hp, levelStats.max_hp, levelStats.base_dmg, levelStats.crit_chance, config.economy.starting_gold);

  return { id, username, class: playerClass };
}

async function login(username, password) {
  const db = getDb();
  const player = db.prepare('SELECT * FROM players WHERE username=?').get(username);
  if (!player) throw new Error('Invalid credentials');
  const valid = await bcrypt.compare(password, player.password);
  if (!valid) throw new Error('Invalid credentials');
  const token = signToken({ id: player.id, username: player.username, class: player.class });
  return { token, player: sanitizePlayer(player) };
}

function getPlayer(id) {
  const db = getDb();
  return db.prepare('SELECT * FROM players WHERE id=?').get(id);
}

function sanitizePlayer(p) {
  if (!p) return null;
  const { password, ...safe } = p;
  try { safe.inventory = JSON.parse(safe.inventory || '[]'); } catch {}
  try { safe.equipment = JSON.parse(safe.equipment || '{}'); } catch {}
  try { safe.cosmetics = JSON.parse(safe.cosmetics || '[]'); } catch {}
  return safe;
}

function wsAuth(token) {
  try { return verifyToken(token); }
  catch { return null; }
}

module.exports = { authMiddleware, register, login, getPlayer, sanitizePlayer, wsAuth, signToken };

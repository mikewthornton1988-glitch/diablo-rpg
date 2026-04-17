// src/routes/player.js — Player CRUD, inventory, vendor
const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db');
const { authMiddleware, sanitizePlayer } = require('../auth');
const { generateItem, rollDrops } = require('../loot');
const config = require('../../config/config.json');

// GET /api/player/me
router.get('/me', authMiddleware, (req, res) => {
  const db = getDb();
  const player = db.prepare('SELECT * FROM players WHERE id=?').get(req.user.id);
  if (!player) return res.status(404).json({ error: 'Player not found' });

  const safe = sanitizePlayer(player);

  // Attach full item objects for inventory
  if (safe.inventory && safe.inventory.length) {
    const placeholders = safe.inventory.map(() => '?').join(',');
    safe.inventory_items = db.prepare(`SELECT * FROM items WHERE id IN (${placeholders})`).all(...safe.inventory);
    safe.inventory_items.forEach(i => { try { i.stats = JSON.parse(i.stats); } catch {} });
  } else {
    safe.inventory_items = [];
  }

  res.json(safe);
});

// GET /api/player/:id — Public profile
router.get('/:id', (req, res) => {
  const db = getDb();
  const player = db.prepare('SELECT id,username,class,level,exp,kills,deaths,cosmetics FROM players WHERE id=?').get(req.params.id);
  if (!player) return res.status(404).json({ error: 'Not found' });
  try { player.cosmetics = JSON.parse(player.cosmetics || '[]'); } catch {}
  res.json(player);
});

// POST /api/player/equip — Equip an item
router.post('/equip', authMiddleware, (req, res) => {
  const db = getDb();
  const { item_id } = req.body;
  const player = db.prepare('SELECT * FROM players WHERE id=?').get(req.user.id);
  if (!player) return res.status(404).json({ error: 'Not found' });

  const inv = JSON.parse(player.inventory || '[]');
  if (!inv.includes(item_id)) return res.status(400).json({ error: 'Item not in inventory' });

  const item = db.prepare('SELECT * FROM items WHERE id=?').get(item_id);
  if (!item) return res.status(404).json({ error: 'Item not found' });

  let equip = JSON.parse(player.equipment || '{}');
  const slot = item.type; // sword, armor, helm, ring, etc.

  // Unequip old item for that slot (put back in inventory)
  if (equip[slot]) {
    // already there, that's fine
  }
  equip[slot] = item_id;

  db.prepare('UPDATE players SET equipment=? WHERE id=?').run(JSON.stringify(equip), req.user.id);
  res.json({ success: true, slot, item_id });
});

// POST /api/player/unequip
router.post('/unequip', authMiddleware, (req, res) => {
  const db = getDb();
  const { slot } = req.body;
  const player = db.prepare('SELECT equipment FROM players WHERE id=?').get(req.user.id);
  let equip = JSON.parse(player.equipment || '{}');
  delete equip[slot];
  db.prepare('UPDATE players SET equipment=? WHERE id=?').run(JSON.stringify(equip), req.user.id);
  res.json({ success: true });
});

// POST /api/player/vendor — Sell item to vendor
router.post('/vendor', authMiddleware, (req, res) => {
  const db = getDb();
  const { item_id } = req.body;
  const player = db.prepare('SELECT * FROM players WHERE id=?').get(req.user.id);
  if (!player) return res.status(404).json({ error: 'Not found' });

  const inv = JSON.parse(player.inventory || '[]');
  if (!inv.includes(item_id)) return res.status(400).json({ error: 'Not in inventory' });

  const item = db.prepare('SELECT * FROM items WHERE id=?').get(item_id);
  if (!item) return res.status(404).json({ error: 'Item not found' });

  let stats = {};
  try { stats = JSON.parse(item.stats); } catch {}

  const mult = config.economy.vendor_multiplier[item.rarity] || 1.0;
  const gold = Math.floor((stats.vendor_gold || 5) * mult);

  db.transaction(() => {
    const newInv = inv.filter(id => id !== item_id);
    db.prepare('UPDATE players SET inventory=?, gold=gold+? WHERE id=?').run(JSON.stringify(newInv), gold, req.user.id);
    db.prepare('DELETE FROM items WHERE id=?').run(item_id);
    db.prepare(`INSERT INTO transactions (id,type,player_id,item_id,amount,details) VALUES (?,?,?,?,?,?)`)
      .run(uuidv4(), 'vendor_sell', req.user.id, item_id, gold, JSON.stringify({ rarity: item.rarity, name: item.name }));
  })();

  res.json({ success: true, gold_received: gold });
});

// GET /api/player/leaderboard/top
router.get('/leaderboard/top', (req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM leaderboard LIMIT 20').all();
  res.json({ leaderboard: rows });
});

module.exports = router;

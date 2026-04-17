// src/world.js — Zone management, monster spawning, position tracking
const { v4: uuidv4 } = require('uuid');
const config = require('../config/config.json');
const { getDb } = require('./db');

const MAP_W = config.map.width;
const MAP_H = config.map.height;
const MAX_MONSTERS = config.map.max_monsters_per_zone;
const RESPAWN_MS = config.map.respawn_ms;

// In-memory monster state (synced to DB periodically)
const activeMonsters = new Map(); // id → monster state

function randPos(padding = 2) {
  return {
    x: padding + Math.random() * (MAP_W - padding * 2),
    y: padding + Math.random() * (MAP_H - padding * 2)
  };
}

function spawnMonster(templateId = null) {
  const templates = config.monsters;
  const tmpl = templateId
    ? templates.find(m => m.id === templateId)
    : templates[Math.floor(Math.random() * templates.length)];
  if (!tmpl) return null;

  const pos = randPos();
  const monster = {
    id: uuidv4(),
    template_id: tmpl.id,
    name: tmpl.name,
    level: tmpl.level,
    hp: tmpl.hp,
    max_hp: tmpl.hp,
    dmg: tmpl.dmg,
    xp: tmpl.xp,
    gold: tmpl.gold,
    rarity: tmpl.rarity,
    color: tmpl.color,
    pos_x: pos.x,
    pos_y: pos.y,
    zone_id: 'zone_1',
    alive: true,
    target_player: null,
    last_attack: 0
  };

  activeMonsters.set(monster.id, monster);

  // Persist to DB
  try {
    const db = getDb();
    db.prepare(`
      INSERT OR REPLACE INTO monsters (id, template_id, zone_id, hp, max_hp, pos_x, pos_y, alive)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    `).run(monster.id, monster.template_id, monster.zone_id, monster.hp, monster.max_hp, monster.pos_x, monster.pos_y);
  } catch (e) {}

  return monster;
}

function initZone(zoneId = 'zone_1') {
  const count = Math.floor(MAX_MONSTERS * 0.7) + Math.floor(Math.random() * MAX_MONSTERS * 0.3);
  for (let i = 0; i < count; i++) spawnMonster();
  console.log(`🗺️  Zone ${zoneId} spawned ${activeMonsters.size} monsters`);
}

function killMonster(monsterId) {
  const m = activeMonsters.get(monsterId);
  if (!m) return;
  m.alive = false;
  activeMonsters.set(monsterId, m);

  try {
    const db = getDb();
    db.prepare(`UPDATE monsters SET alive=0 WHERE id=?`).run(monsterId);
  } catch (e) {}

  // Respawn after delay
  setTimeout(() => {
    activeMonsters.delete(monsterId);
    spawnMonster(m.template_id);
  }, RESPAWN_MS);
}

function damageMonster(monsterId, dmg) {
  const m = activeMonsters.get(monsterId);
  if (!m || !m.alive) return null;
  m.hp = Math.max(0, m.hp - dmg);
  activeMonsters.set(monsterId, m);
  if (m.hp <= 0) {
    killMonster(monsterId);
    return { ...m, died: true };
  }
  return { ...m, died: false };
}

function getZoneState(zoneId = 'zone_1') {
  const monsters = [];
  for (const [, m] of activeMonsters) {
    if (m.zone_id === zoneId && m.alive) monsters.push(m);
  }
  return monsters;
}

function getMonster(id) {
  return activeMonsters.get(id) || null;
}

// Simple AI tick — monsters wander and attack nearby players
function aiTick(players) {
  const now = Date.now();
  for (const [id, m] of activeMonsters) {
    if (!m.alive) continue;
    // Wander if no target
    if (!m.target_player) {
      m.pos_x += (Math.random() - 0.5) * 0.3;
      m.pos_y += (Math.random() - 0.5) * 0.3;
      m.pos_x = Math.max(0, Math.min(MAP_W, m.pos_x));
      m.pos_y = Math.max(0, Math.min(MAP_H, m.pos_y));
    }
    // Find nearby player
    let closest = null; let closestDist = 3;
    for (const [, p] of players) {
      const dx = p.pos_x - m.pos_x;
      const dy = p.pos_y - m.pos_y;
      const dist = Math.sqrt(dx*dx + dy*dy);
      if (dist < closestDist) { closest = p; closestDist = dist; }
    }
    m.target_player = closest ? closest.id : null;
    activeMonsters.set(id, m);
  }
}

module.exports = { initZone, spawnMonster, killMonster, damageMonster, getZoneState, getMonster, aiTick };

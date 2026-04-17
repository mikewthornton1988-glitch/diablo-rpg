// src/websocket.js — Real-time WebSocket game loop
const WebSocket = require('ws');
const { wsAuth, getPlayer, sanitizePlayer } = require('./auth');
const { getDb } = require('./db');
const { resolveAttack, resolveSkill, calcXpGain, calcLevelUp, applyLevelStats } = require('./combat');
const { damageMonster, getZoneState, getMonster, aiTick } = require('./world');
const { rollDrops, rollGold } = require('./loot');
const { v4: uuidv4 } = require('uuid');
const config = require('../config/config.json');

// Online players: id → { ws, player, pos_x, pos_y, hp, lastAttack, buffDmg, buffExpiry }
const onlinePlayers = new Map();

function broadcast(zoneId, msg, excludeId = null) {
  const data = JSON.stringify(msg);
  for (const [id, p] of onlinePlayers) {
    if (excludeId && id === excludeId) continue;
    if (p.ws.readyState === WebSocket.OPEN) {
      p.ws.send(data);
    }
  }
}

function send(ws, msg) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
}

function setupWebSocket(server) {
  const wss = new WebSocket.Server({ server, path: '/ws' });

  // AI tick every 500ms
  setInterval(() => {
    aiTick(onlinePlayers);
    // Broadcast monster positions every 2s
  }, 500);

  // Monster state broadcast every 2s
  setInterval(() => {
    const monsters = getZoneState('zone_1');
    broadcast('zone_1', { type: 'monsters_update', monsters });
  }, 2000);

  // Online players broadcast every 3s
  setInterval(() => {
    const players = [];
    for (const [id, p] of onlinePlayers) {
      players.push({ id, username: p.username, class: p.class, pos_x: p.pos_x, pos_y: p.pos_y, hp: p.hp, max_hp: p.max_hp, level: p.level, cosmetics: p.cosmetics || [] });
    }
    broadcast('zone_1', { type: 'players_update', players });
  }, 3000);

  wss.on('connection', (ws, req) => {
    // Parse token from query string: /ws?token=xxx
    const url = new URL(req.url, `http://localhost`);
    const token = url.searchParams.get('token');
    const user = wsAuth(token);
    if (!user) { ws.close(4001, 'Unauthorized'); return; }

    const db = getDb();
    const playerRow = db.prepare('SELECT * FROM players WHERE id=?').get(user.id);
    if (!playerRow) { ws.close(4004, 'Player not found'); return; }

    const pState = {
      ws,
      id: playerRow.id,
      username: playerRow.username,
      class: playerRow.class,
      level: playerRow.level,
      exp: playerRow.exp,
      hp: playerRow.hp,
      max_hp: playerRow.max_hp,
      base_dmg: playerRow.base_dmg,
      crit_chance: playerRow.crit_chance,
      gold: playerRow.gold,
      pos_x: playerRow.pos_x,
      pos_y: playerRow.pos_y,
      equipment: JSON.parse(playerRow.equipment || '{}'),
      cosmetics: JSON.parse(playerRow.cosmetics || '[]'),
      lastAttack: 0,
      skillCooldowns: {},
      buffDmg: 1.0,
      buffExpiry: 0
    };

    onlinePlayers.set(user.id, pState);
    db.prepare('UPDATE players SET online=1 WHERE id=?').run(user.id);

    send(ws, { type: 'welcome', player: sanitizePlayer(playerRow), monsters: getZoneState('zone_1') });
    broadcast('zone_1', { type: 'player_joined', player: { id: pState.id, username: pState.username, class: pState.class, level: pState.level, pos_x: pState.pos_x, pos_y: pState.pos_y } }, user.id);

    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw); } catch { return; }
      handleMessage(ws, user.id, pState, msg);
    });

    ws.on('close', () => {
      onlinePlayers.delete(user.id);
      persistPlayer(user.id, pState);
      db.prepare('UPDATE players SET online=0 WHERE id=?').run(user.id);
      broadcast('zone_1', { type: 'player_left', id: user.id });
    });
  });

  return wss;
}

function handleMessage(ws, playerId, pState, msg) {
  const db = getDb();
  const now = Date.now();

  switch (msg.type) {

    case 'move': {
      const { x, y } = msg;
      if (typeof x !== 'number' || typeof y !== 'number') return;
      // Anti-cheat: max movement speed check
      const dx = x - pState.pos_x, dy = y - pState.pos_y;
      const dist = Math.sqrt(dx*dx+dy*dy);
      if (dist > config.anticheat.position_teleport_threshold) {
        send(ws, { type: 'error', msg: 'Movement rejected' }); return;
      }
      pState.pos_x = Math.max(0, Math.min(config.map.width, x));
      pState.pos_y = Math.max(0, Math.min(config.map.height, y));
      break;
    }

    case 'attack': {
      const { monster_id } = msg;
      if (!monster_id) return;
      if (now - pState.lastAttack < config.combat.auto_attack_interval_ms) {
        send(ws, { type: 'attack_denied', reason: 'cooldown' }); return;
      }

      const monster = getMonster(monster_id);
      if (!monster || !monster.alive) { send(ws, { type: 'error', msg: 'Monster not found' }); return; }

      // Distance check
      const dx2 = pState.pos_x - monster.pos_x, dy2 = pState.pos_y - monster.pos_y;
      if (Math.sqrt(dx2*dx2+dy2*dy2) > 3) { send(ws, { type: 'error', msg: 'Out of range' }); return; }

      const buffMult = (now < pState.buffExpiry) ? pState.buffDmg : 1.0;
      const atkDmg = Math.floor(pState.base_dmg * buffMult);
      const result = resolveAttack(atkDmg, pState.crit_chance, monster.hp);

      pState.lastAttack = now;

      const monsterState = damageMonster(monster_id, result.damage);

      send(ws, { type: 'attack_result', monster_id, damage: result.damage, isCrit: result.isCrit, monster_hp: monsterState ? monsterState.hp : 0, monster_died: monsterState ? monsterState.died : true });

      if (monsterState && monsterState.died) {
        handleMonsterDeath(ws, playerId, pState, monster);
      }

      // Monster counterattack
      if (monsterState && !monsterState.died) {
        const mDmg = Math.max(1, monster.dmg - Math.floor(pState.level * 0.5));
        pState.hp = Math.max(0, pState.hp - mDmg);
        send(ws, { type: 'player_damaged', damage: mDmg, hp: pState.hp, by: monster.name });
        if (pState.hp <= 0) handlePlayerDeath(ws, playerId, pState);
      }
      break;
    }

    case 'skill': {
      const { skill_name, target_id } = msg;
      const cdKey = skill_name;
      const lastUsed = pState.skillCooldowns[cdKey] || 0;
      const cdConfig = config.combat.skill_cooldowns[pState.class] || {};
      const cd = cdConfig[skill_name] || 8000;
      if (now - lastUsed < cd) { send(ws, { type: 'skill_denied', skill: skill_name, remaining: cd - (now - lastUsed) }); return; }

      const skillResult = resolveSkill(skill_name, pState.class, pState.base_dmg, pState.crit_chance);
      if (!skillResult) return;

      pState.skillCooldowns[cdKey] = now;

      // Apply buff if skill has buff effect
      if (skillResult.buffDmg) {
        pState.buffDmg = skillResult.buffDmg;
        pState.buffExpiry = now + skillResult.buffDur;
      }

      // Deal damage if targeted
      if (target_id && skillResult.damage > 0) {
        const monster = getMonster(target_id);
        if (monster && monster.alive) {
          const mState = damageMonster(target_id, skillResult.damage);
          send(ws, { type: 'skill_result', skill: skill_name, damage: skillResult.damage, target_id, monster_hp: mState ? mState.hp : 0, monster_died: mState ? mState.died : true });
          if (mState && mState.died) handleMonsterDeath(ws, playerId, pState, monster);
        }
      } else {
        send(ws, { type: 'skill_result', skill: skill_name, damage: 0, effect: skillResult });
      }
      break;
    }

    case 'chat': {
      const text = String(msg.text || '').slice(0, 200);
      if (!text.trim()) return;
      broadcast('zone_1', { type: 'chat', from: pState.username, text, class: pState.class });
      break;
    }

    case 'respawn': {
      if (pState.hp > 0) return;
      pState.hp = Math.floor(pState.max_hp * 0.3);
      pState.pos_x = 16 + (Math.random() - 0.5) * 4;
      pState.pos_y = 16 + (Math.random() - 0.5) * 4;
      send(ws, { type: 'respawned', hp: pState.hp, pos_x: pState.pos_x, pos_y: pState.pos_y });
      break;
    }

    case 'ping': send(ws, { type: 'pong', ts: now }); break;
  }
}

function handleMonsterDeath(ws, playerId, pState, monster) {
  const db = getDb();
  const xpGain = monster.xp || 10;
  const goldGain = rollGold(monster.gold || [1, 5]);
  const drops = rollDrops(monster.rarity || 'common', 1);

  // Update exp and level
  const { level, exp, leveledUp } = calcLevelUp(pState.level, pState.exp, xpGain);
  pState.level = level;
  pState.exp = exp;
  pState.gold += goldGain;

  if (leveledUp) {
    const newStats = applyLevelStats(pState);
    pState.max_hp = newStats.max_hp;
    pState.base_dmg = newStats.base_dmg;
    pState.crit_chance = newStats.crit_chance;
    pState.hp = newStats.max_hp; // Heal on level up
    send(ws, { type: 'level_up', level, max_hp: newStats.max_hp, base_dmg: newStats.base_dmg, crit_chance: newStats.crit_chance });
  }

  // Save drops to DB and inventory
  let inventory = [];
  try {
    const row = db.prepare('SELECT inventory FROM players WHERE id=?').get(playerId);
    inventory = JSON.parse(row.inventory || '[]');
  } catch {}

  const droppedItems = [];
  for (const item of drops) {
    item.owner_id = playerId;
    db.prepare(`INSERT INTO items (id, name, rarity, type, stats, owner_id, color) VALUES (?,?,?,?,?,?,?)`)
      .run(item.id, item.name, item.rarity, item.type, item.stats, playerId, item.color || '#fff');
    inventory.push(item.id);
    droppedItems.push({ ...item, stats: JSON.parse(item.stats) });
  }

  db.prepare(`UPDATE players SET level=?, exp=?, gold=gold+?, kills=kills+1, total_dmg=total_dmg+?, inventory=? WHERE id=?`)
    .run(level, exp, goldGain, monster.dmg || 0, JSON.stringify(inventory), playerId);

  send(ws, {
    type: 'kill_reward',
    monster: monster.name,
    xp: xpGain, gold: goldGain,
    drops: droppedItems,
    total_xp: exp, level,
    leveledUp
  });
}

function handlePlayerDeath(ws, playerId, pState) {
  const db = getDb();
  pState.hp = 0;
  db.prepare('UPDATE players SET deaths=deaths+1 WHERE id=?').run(playerId);
  // Drop 10% gold on death
  const goldLost = Math.floor(pState.gold * 0.1);
  pState.gold = Math.max(0, pState.gold - goldLost);
  db.prepare('UPDATE players SET gold=? WHERE id=?').run(pState.gold, playerId);
  send(ws, { type: 'player_died', gold_lost: goldLost });
}

function persistPlayer(playerId, pState) {
  try {
    const db = getDb();
    db.prepare(`UPDATE players SET level=?,exp=?,hp=?,gold=?,pos_x=?,pos_y=?,base_dmg=?,crit_chance=?,max_hp=?,last_seen=datetime('now') WHERE id=?`)
      .run(pState.level, pState.exp, pState.hp, pState.gold, pState.pos_x, pState.pos_y, pState.base_dmg, pState.crit_chance, pState.max_hp, playerId);
  } catch (e) { console.error('Persist error:', e); }
}

module.exports = { setupWebSocket, onlinePlayers };

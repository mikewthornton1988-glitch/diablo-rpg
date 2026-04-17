// src/setup-db.js — Initialize all database tables
const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const DB_PATH = path.join(__dirname, '../db/game.db');
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

const schema = `
-- PLAYERS
CREATE TABLE IF NOT EXISTS players (
  id           TEXT PRIMARY KEY,
  username     TEXT UNIQUE NOT NULL,
  password     TEXT NOT NULL,
  class        TEXT NOT NULL DEFAULT 'warrior',
  level        INTEGER NOT NULL DEFAULT 1,
  exp          INTEGER NOT NULL DEFAULT 0,
  hp           INTEGER NOT NULL DEFAULT 100,
  max_hp       INTEGER NOT NULL DEFAULT 100,
  base_dmg     INTEGER NOT NULL DEFAULT 10,
  crit_chance  REAL NOT NULL DEFAULT 3.0,
  gold         INTEGER NOT NULL DEFAULT 100,
  freecash_pts INTEGER NOT NULL DEFAULT 0,
  inventory    TEXT NOT NULL DEFAULT '[]',
  equipment    TEXT NOT NULL DEFAULT '{}',
  cosmetics    TEXT NOT NULL DEFAULT '[]',
  pos_x        REAL NOT NULL DEFAULT 16.0,
  pos_y        REAL NOT NULL DEFAULT 16.0,
  kills        INTEGER NOT NULL DEFAULT 0,
  deaths       INTEGER NOT NULL DEFAULT 0,
  total_dmg    INTEGER NOT NULL DEFAULT 0,
  online       INTEGER NOT NULL DEFAULT 0,
  last_seen    TEXT NOT NULL DEFAULT (datetime('now')),
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_players_username ON players(username);
CREATE INDEX IF NOT EXISTS idx_players_level ON players(level DESC);

-- ITEMS
CREATE TABLE IF NOT EXISTS items (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  rarity        TEXT NOT NULL,
  type          TEXT NOT NULL,
  stats         TEXT NOT NULL DEFAULT '{}',
  owner_id      TEXT REFERENCES players(id) ON DELETE SET NULL,
  listing_price INTEGER DEFAULT NULL,
  listed_at     TEXT DEFAULT NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_items_owner ON items(owner_id);
CREATE INDEX IF NOT EXISTS idx_items_rarity ON items(rarity);

-- MARKETPLACE
CREATE TABLE IF NOT EXISTS marketplace (
  id         TEXT PRIMARY KEY,
  item_id    TEXT NOT NULL REFERENCES items(id),
  seller_id  TEXT NOT NULL REFERENCES players(id),
  price      INTEGER NOT NULL,
  status     TEXT NOT NULL DEFAULT 'active',
  buyer_id   TEXT REFERENCES players(id),
  fee_paid   INTEGER NOT NULL DEFAULT 0,
  listed_at  TEXT NOT NULL DEFAULT (datetime('now')),
  sold_at    TEXT DEFAULT NULL
);
CREATE INDEX IF NOT EXISTS idx_market_status ON marketplace(status);
CREATE INDEX IF NOT EXISTS idx_market_seller ON marketplace(seller_id);

-- COSMETICS
CREATE TABLE IF NOT EXISTS cosmetics (
  id          TEXT PRIMARY KEY,
  name        TEXT UNIQUE NOT NULL,
  price_cents INTEGER NOT NULL,
  rarity      TEXT NOT NULL,
  supply      INTEGER NOT NULL DEFAULT 0,
  sold_count  INTEGER NOT NULL DEFAULT 0,
  type        TEXT NOT NULL,
  color       TEXT NOT NULL DEFAULT '#ffffff',
  active      INTEGER NOT NULL DEFAULT 1
);

-- MONSTERS (runtime state, can be reset)
CREATE TABLE IF NOT EXISTS monsters (
  id          TEXT PRIMARY KEY,
  template_id TEXT NOT NULL,
  zone_id     TEXT NOT NULL DEFAULT 'zone_1',
  hp          INTEGER NOT NULL,
  max_hp      INTEGER NOT NULL,
  pos_x       REAL NOT NULL,
  pos_y       REAL NOT NULL,
  alive       INTEGER NOT NULL DEFAULT 1,
  last_spawn  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_monsters_zone ON monsters(zone_id, alive);

-- LEADERBOARD VIEW
CREATE VIEW IF NOT EXISTS leaderboard AS
  SELECT id, username, class, level, exp, kills, deaths,
         CASE WHEN deaths = 0 THEN kills ELSE CAST(kills AS REAL)/deaths END as kd_ratio
  FROM players
  ORDER BY level DESC, exp DESC
  LIMIT 100;

-- TRANSACTION LOG
CREATE TABLE IF NOT EXISTS transactions (
  id          TEXT PRIMARY KEY,
  type        TEXT NOT NULL,
  player_id   TEXT REFERENCES players(id),
  item_id     TEXT REFERENCES items(id),
  amount      INTEGER NOT NULL DEFAULT 0,
  details     TEXT NOT NULL DEFAULT '{}',
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_tx_player ON transactions(player_id);
CREATE INDEX IF NOT EXISTS idx_tx_type ON transactions(type);
`;

db.exec(schema);

// Seed cosmetics from config
const config = require('../config/config.json');
const insertCosmetic = db.prepare(`
  INSERT OR IGNORE INTO cosmetics (id, name, price_cents, rarity, supply, type, color)
  VALUES (@id, @name, @price_cents, @rarity, @supply, @type, @color)
`);
const seedCosmetics = db.transaction(() => {
  for (const c of config.cosmetics) {
    insertCosmetic.run(c);
  }
});
seedCosmetics();

console.log('✅ Database initialized at', DB_PATH);
db.close();

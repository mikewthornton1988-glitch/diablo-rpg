// src/db.js — singleton database connection
const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const DB_PATH = path.join(__dirname, '../db/game.db');

let _db = null;

function getDb() {
  if (!_db) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    _db = new Database(DB_PATH);
    _db.pragma('journal_mode = WAL');
    _db.pragma('foreign_keys = ON');
    _db.pragma('cache_size = -8000');
    _db.pragma('synchronous = NORMAL');
  }
  return _db;
}

module.exports = { getDb };

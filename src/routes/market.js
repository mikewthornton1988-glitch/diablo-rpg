// src/routes/market.js — Marketplace API routes
const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db');
const { authMiddleware } = require('../auth');
const config = require('../../config/config.json');

const FEE = config.economy.market_fee_percent / 100;

// GET /api/market — List active listings
router.get('/', (req, res) => {
  const db = getDb();
  const { rarity, type, minPrice, maxPrice, sort = 'newest', limit = 50, offset = 0 } = req.query;

  let query = `
    SELECT m.id, m.price, m.listed_at,
           i.id as item_id, i.name, i.rarity, i.type, i.stats, i.color,
           p.username as seller
    FROM marketplace m
    JOIN items i ON m.item_id = i.id
    JOIN players p ON m.seller_id = p.id
    WHERE m.status = 'active'
  `;
  const params = [];

  if (rarity) { query += ` AND i.rarity = ?`; params.push(rarity); }
  if (type)   { query += ` AND i.type = ?`;   params.push(type); }
  if (minPrice) { query += ` AND m.price >= ?`; params.push(parseInt(minPrice)); }
  if (maxPrice) { query += ` AND m.price <= ?`; params.push(parseInt(maxPrice)); }

  const sortMap = {
    newest: 'm.listed_at DESC',
    oldest: 'm.listed_at ASC',
    price_asc: 'm.price ASC',
    price_desc: 'm.price DESC',
    rarity: `CASE i.rarity WHEN 'legendary' THEN 1 WHEN 'epic' THEN 2 WHEN 'rare' THEN 3 WHEN 'uncommon' THEN 4 ELSE 5 END`
  };
  query += ` ORDER BY ${sortMap[sort] || sortMap.newest}`;
  query += ` LIMIT ? OFFSET ?`;
  params.push(parseInt(limit), parseInt(offset));

  const listings = db.prepare(query).all(...params);
  listings.forEach(l => {
    try { l.stats = JSON.parse(l.stats); } catch {}
  });
  res.json({ listings, count: listings.length });
});

// POST /api/market/list — List an item for sale
router.post('/list', authMiddleware, (req, res) => {
  const db = getDb();
  const { item_id, price } = req.body;
  if (!item_id || !price || price < 1) return res.status(400).json({ error: 'item_id and price required' });

  const item = db.prepare('SELECT * FROM items WHERE id=? AND owner_id=?').get(item_id, req.user.id);
  if (!item) return res.status(404).json({ error: 'Item not found or not owned' });

  const existing = db.prepare("SELECT id FROM marketplace WHERE item_id=? AND status='active'").get(item_id);
  if (existing) return res.status(400).json({ error: 'Item already listed' });

  const listingId = uuidv4();
  db.prepare(`
    INSERT INTO marketplace (id, item_id, seller_id, price) VALUES (?, ?, ?, ?)
  `).run(listingId, item_id, req.user.id, Math.floor(price));

  db.prepare(`UPDATE items SET listing_price=? WHERE id=?`).run(Math.floor(price), item_id);

  res.json({ success: true, listing_id: listingId });
});

// POST /api/market/buy — Buy a listing
router.post('/buy', authMiddleware, (req, res) => {
  const db = getDb();
  const { listing_id } = req.body;
  if (!listing_id) return res.status(400).json({ error: 'listing_id required' });

  const listing = db.prepare(`
    SELECT m.*, i.name as item_name, i.rarity, i.type
    FROM marketplace m JOIN items i ON m.item_id = i.id
    WHERE m.id=? AND m.status='active'
  `).get(listing_id);

  if (!listing) return res.status(404).json({ error: 'Listing not found or already sold' });
  if (listing.seller_id === req.user.id) return res.status(400).json({ error: 'Cannot buy own listing' });

  const buyer = db.prepare('SELECT id, gold FROM players WHERE id=?').get(req.user.id);
  if (!buyer || buyer.gold < listing.price) return res.status(400).json({ error: 'Insufficient gold' });

  const fee = Math.floor(listing.price * FEE);
  const sellerReceives = listing.price - fee;

  // Atomic transaction
  const buyTx = db.transaction(() => {
    db.prepare('UPDATE players SET gold = gold - ? WHERE id=?').run(listing.price, req.user.id);
    db.prepare('UPDATE players SET gold = gold + ? WHERE id=?').run(sellerReceives, listing.seller_id);
    db.prepare(`UPDATE marketplace SET status='sold', buyer_id=?, fee_paid=?, sold_at=datetime('now') WHERE id=?`)
      .run(req.user.id, fee, listing_id);
    db.prepare('UPDATE items SET owner_id=?, listing_price=NULL WHERE id=?').run(req.user.id, listing.item_id);

    // Transfer item in inventory
    const seller = db.prepare('SELECT inventory FROM players WHERE id=?').get(listing.seller_id);
    const buyer2 = db.prepare('SELECT inventory FROM players WHERE id=?').get(req.user.id);
    let sInv = JSON.parse(seller.inventory || '[]');
    let bInv = JSON.parse(buyer2.inventory || '[]');
    sInv = sInv.filter(id => id !== listing.item_id);
    bInv.push(listing.item_id);
    db.prepare('UPDATE players SET inventory=? WHERE id=?').run(JSON.stringify(sInv), listing.seller_id);
    db.prepare('UPDATE players SET inventory=? WHERE id=?').run(JSON.stringify(bInv), req.user.id);

    // Log transaction
    db.prepare(`INSERT INTO transactions (id, type, player_id, item_id, amount, details) VALUES (?,?,?,?,?,?)`)
      .run(uuidv4(), 'market_buy', req.user.id, listing.item_id, listing.price, JSON.stringify({ fee, sellerReceives, listing_id }));
  });

  buyTx();
  res.json({ success: true, item: { id: listing.item_id, name: listing.item_name }, gold_spent: listing.price, fee });
});

// POST /api/market/cancel — Cancel a listing
router.post('/cancel', authMiddleware, (req, res) => {
  const db = getDb();
  const { listing_id } = req.body;
  const listing = db.prepare("SELECT * FROM marketplace WHERE id=? AND status='active' AND seller_id=?").get(listing_id, req.user.id);
  if (!listing) return res.status(404).json({ error: 'Listing not found' });
  db.prepare("UPDATE marketplace SET status='cancelled' WHERE id=?").run(listing_id);
  db.prepare("UPDATE items SET listing_price=NULL WHERE id=?").run(listing.item_id);
  res.json({ success: true });
});

// GET /api/market/my — My listings
router.get('/my', authMiddleware, (req, res) => {
  const db = getDb();
  const listings = db.prepare(`
    SELECT m.*, i.name, i.rarity, i.type, i.stats, i.color
    FROM marketplace m JOIN items i ON m.item_id=i.id
    WHERE m.seller_id=?
    ORDER BY m.listed_at DESC LIMIT 50
  `).all(req.user.id);
  listings.forEach(l => { try { l.stats = JSON.parse(l.stats); } catch {} });
  res.json({ listings });
});

module.exports = router;

// src/routes/cosmetics.js — Cosmetics shop + freecash
const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db');
const { authMiddleware } = require('../auth');
const config = require('../../config/config.json');

// GET /api/cosmetics — List all cosmetics
router.get('/', (req, res) => {
  const db = getDb();
  const cosmetics = db.prepare('SELECT * FROM cosmetics WHERE active=1 ORDER BY price_cents ASC').all();
  res.json({ cosmetics });
});

// POST /api/cosmetics/buy — Buy with real money (stub for payment gateway)
router.post('/buy', authMiddleware, (req, res) => {
  const db = getDb();
  const { cosmetic_id, payment_token } = req.body;

  if (!cosmetic_id) return res.status(400).json({ error: 'cosmetic_id required' });

  const cosmetic = db.prepare('SELECT * FROM cosmetics WHERE id=?').get(cosmetic_id);
  if (!cosmetic) return res.status(404).json({ error: 'Cosmetic not found' });

  if (cosmetic.supply > 0 && cosmetic.sold_count >= cosmetic.supply) {
    return res.status(400).json({ error: 'Sold out' });
  }

  // TODO: Integrate Stripe/PayPal payment_token verification here
  // For now: simulate successful payment
  const paymentSuccess = true; // Replace with real payment check

  if (!paymentSuccess) return res.status(402).json({ error: 'Payment failed' });

  const player = db.prepare('SELECT cosmetics FROM players WHERE id=?').get(req.user.id);
  let owned = [];
  try { owned = JSON.parse(player.cosmetics || '[]'); } catch {}

  if (owned.includes(cosmetic_id)) return res.status(400).json({ error: 'Already owned' });

  owned.push(cosmetic_id);
  db.transaction(() => {
    db.prepare('UPDATE players SET cosmetics=? WHERE id=?').run(JSON.stringify(owned), req.user.id);
    db.prepare('UPDATE cosmetics SET sold_count=sold_count+1 WHERE id=?').run(cosmetic_id);
    db.prepare(`INSERT INTO transactions (id,type,player_id,amount,details) VALUES (?,?,?,?,?)`)
      .run(uuidv4(), 'cosmetic_purchase', req.user.id, cosmetic.price_cents,
           JSON.stringify({ cosmetic_id, name: cosmetic.name }));
  })();

  res.json({ success: true, cosmetic: { id: cosmetic_id, name: cosmetic.name } });
});

// POST /api/cosmetics/redeem-freecash — Redeem freecash points for cosmetics
router.post('/redeem-freecash', authMiddleware, (req, res) => {
  const db = getDb();
  const { cosmetic_id } = req.body;

  const cosmetic = db.prepare('SELECT * FROM cosmetics WHERE id=?').get(cosmetic_id);
  if (!cosmetic) return res.status(404).json({ error: 'Not found' });

  const player = db.prepare('SELECT freecash_pts, cosmetics FROM players WHERE id=?').get(req.user.id);
  const requiredPts = cosmetic.price_cents; // 1pt = $0.01

  if (player.freecash_pts < requiredPts) {
    return res.status(400).json({
      error: 'Insufficient FreeCash points',
      have: player.freecash_pts,
      need: requiredPts,
      earn_link: config.economy.affiliate_link
    });
  }

  let owned = [];
  try { owned = JSON.parse(player.cosmetics || '[]'); } catch {}
  if (owned.includes(cosmetic_id)) return res.status(400).json({ error: 'Already owned' });

  owned.push(cosmetic_id);
  db.transaction(() => {
    db.prepare('UPDATE players SET cosmetics=?, freecash_pts=freecash_pts-? WHERE id=?')
      .run(JSON.stringify(owned), requiredPts, req.user.id);
    db.prepare('UPDATE cosmetics SET sold_count=sold_count+1 WHERE id=?').run(cosmetic_id);
  })();

  res.json({ success: true, pts_spent: requiredPts, cosmetic: { id: cosmetic_id, name: cosmetic.name } });
});

// POST /api/cosmetics/freecash-callback — Webhook from FreeCash (add points)
router.post('/freecash-callback', (req, res) => {
  // TODO: Verify FreeCash HMAC signature
  const { player_id, amount_cents } = req.body;
  if (!player_id || !amount_cents) return res.status(400).json({ error: 'Invalid payload' });
  try {
    const db = getDb();
    db.prepare('UPDATE players SET freecash_pts=freecash_pts+? WHERE id=?').run(amount_cents, player_id);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// GET /api/cosmetics/my — Player's owned cosmetics
router.get('/my', authMiddleware, (req, res) => {
  const db = getDb();
  const player = db.prepare('SELECT cosmetics FROM players WHERE id=?').get(req.user.id);
  let owned = [];
  try { owned = JSON.parse(player.cosmetics || '[]'); } catch {}
  if (!owned.length) return res.json({ cosmetics: [] });
  const placeholders = owned.map(() => '?').join(',');
  const cosmetics = db.prepare(`SELECT * FROM cosmetics WHERE id IN (${placeholders})`).all(...owned);
  res.json({ cosmetics });
});

module.exports = router;

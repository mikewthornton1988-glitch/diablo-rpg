# ⚔ DIABLO RPG — Realm of Darkness

A complete Diablo-inspired multiplayer RPG with real-time WebSocket gameplay, marketplace economy, and cosmetics monetization.

## Stack
- **Backend**: Node.js + Express + WebSocket (ws)
- **Database**: SQLite via better-sqlite3 (WAL mode, production-ready)
- **Auth**: JWT + bcrypt
- **Frontend**: Vanilla JS canvas game engine (no dependencies)
- **Deploy**: Render.com one-click

## Quick Start (Termux / Local)

```bash
# 1. Install deps
npm install

# 2. Initialize database
node src/setup-db.js

# 3. Start server
npm start
# → http://0.0.0.0:8000
```

## Deploy to Render.com

1. Push this folder to a GitHub repo
2. Go to render.com → New Web Service
3. Connect your repo → It detects `render.yaml` automatically
4. Deploy — live in ~2 minutes

## Game Systems

### Combat
- Click-to-move or WASD
- Auto-attack on monster click
- 3 class skills (1/2/3 hotkeys)
- Server-authoritative anti-cheat
- 8 monster types with respawning

### Economy
- Loot drops with 5 rarity tiers
- Vendor sell with rarity multipliers
- Player-to-player marketplace (2% fee)
- Gold earned from kills

### Classes
| Class | HP | DMG | Crit | Style |
|-------|-----|------|------|-------|
| Warrior | 120 | 12 | 3% | Tank/Melee |
| Rogue | 80 | 18 | 8% | Speed/Crit |
| Mage | 60 | 25 | 5% | AOE/Magic |

### Monetization
- Cosmetics shop ($0.99–$4.99)
- No pay-to-win (visual only)
- FreeCash affiliate integration
- 2% marketplace transaction fee

## API Endpoints

```
POST /api/auth/register  — Create account
POST /api/auth/login     — Get JWT token
GET  /api/player/me      — Full player state
POST /api/player/equip   — Equip item
POST /api/player/vendor  — Sell to vendor
GET  /api/market         — Browse listings
POST /api/market/list    — List item for sale
POST /api/market/buy     — Buy listing
GET  /api/cosmetics      — Cosmetics shop
GET  /api/leaderboard    — Top players
GET  /api/health         — Server health
WS   /ws?token=JWT       — Game WebSocket
```

## Revenue Model
1. **Cosmetics**: $0.99–$4.99 per item, limited editions
2. **FreeCash Affiliate**: Users earn points to buy cosmetics free → you earn affiliate commission
3. **Marketplace Fees**: 2% on every player-to-player trade (passive)

## File Structure
```
diablo-rpg/
├── src/
│   ├── server.js       # Express entry + routes
│   ├── websocket.js    # Real-time game loop
│   ├── combat.js       # Server-auth combat engine
│   ├── loot.js         # Item generation + drop rates
│   ├── world.js        # Zone/monster management
│   ├── auth.js         # JWT + player helpers
│   ├── db.js           # SQLite singleton
│   ├── setup-db.js     # Schema initialization
│   └── routes/
│       ├── market.js   # Marketplace API
│       ├── player.js   # Player CRUD
│       └── cosmetics.js # Shop + FreeCash
├── public/
│   └── index.html      # Full game client (canvas)
├── config/
│   └── config.json     # All game constants (tunable)
├── db/                 # SQLite files (auto-created)
├── render.yaml         # One-click Render deploy
└── package.json
```

// src/loot.js — Loot table, item generation, drop resolution
const { v4: uuidv4 } = require('uuid');
const config = require('../config/config.json');

const ITEM_TEMPLATES = {
  sword: [
    { name: 'Rusty Sword', type: 'sword' },
    { name: 'Iron Sword', type: 'sword' },
    { name: 'Mithril Blade', type: 'sword' },
    { name: 'Excalibur', type: 'sword' },
    { name: 'Cursed Blade of Doom', type: 'sword' }
  ],
  axe: [
    { name: 'Hatchet', type: 'axe' },
    { name: 'War Axe', type: 'axe' },
    { name: 'Rune Axe', type: 'axe' },
    { name: 'Chaos Cleaver', type: 'axe' },
    { name: 'Worldbreaker', type: 'axe' }
  ],
  staff: [
    { name: 'Crooked Staff', type: 'staff' },
    { name: 'Oak Staff', type: 'staff' },
    { name: 'Crystal Staff', type: 'staff' },
    { name: 'Arcane Focus', type: 'staff' },
    { name: 'Staff of Eternity', type: 'staff' }
  ],
  armor: [
    { name: 'Tattered Robe', type: 'armor' },
    { name: 'Leather Armor', type: 'armor' },
    { name: 'Chain Mail', type: 'armor' },
    { name: 'Plate Armor', type: 'armor' },
    { name: 'Infernal Plate', type: 'armor' }
  ],
  ring: [
    { name: 'Copper Ring', type: 'ring' },
    { name: 'Silver Band', type: 'ring' },
    { name: 'Sapphire Ring', type: 'ring' },
    { name: 'Dragon Ring', type: 'ring' },
    { name: 'Ring of the Ancients', type: 'ring' }
  ],
  helm: [
    { name: 'Torn Hood', type: 'helm' },
    { name: 'Iron Helm', type: 'helm' },
    { name: 'Demonhead Helm', type: 'helm' },
    { name: 'Valkyrie Helm', type: 'helm' },
    { name: 'Crown of Damnation', type: 'helm' }
  ]
};

const RARITY_ORDER = ['common','uncommon','rare','epic','legendary'];
const RARITY_COLORS = {
  common: '#9e9e9e', uncommon: '#4caf50', rare: '#2196f3',
  epic: '#9c27b0', legendary: '#ff9800'
};

function rollRarity() {
  const roll = Math.random() * 100;
  let cumulative = 0;
  const rates = config.loot.drop_rates;
  for (const rarity of RARITY_ORDER) {
    cumulative += rates[rarity];
    if (roll < cumulative) return rarity;
  }
  return 'common';
}

function randBetween(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function generateItem(forcedRarity = null, forcedType = null) {
  const rarity = forcedRarity || rollRarity();
  const rarityIdx = RARITY_ORDER.indexOf(rarity);
  const baseStats = config.loot.base_stats[rarity];

  const typeKeys = Object.keys(ITEM_TEMPLATES);
  const type = forcedType || typeKeys[Math.floor(Math.random() * typeKeys.length)];
  const templates = ITEM_TEMPLATES[type];
  // Pick template based on rarity index
  const templateIdx = Math.min(rarityIdx, templates.length - 1);
  const template = templates[templateIdx];

  const stats = {
    dmg: randBetween(baseStats.dmg[0], baseStats.dmg[1]),
    hp: randBetween(baseStats.hp[0], baseStats.hp[1]),
    crit: baseStats.crit + (Math.random() * 2).toFixed(1) * 1,
    vendor_gold: baseStats.vendor_gold + randBetween(0, Math.floor(baseStats.vendor_gold * 0.5))
  };

  // Special suffix for high-rarity
  const SUFFIXES = {
    rare: ['of Power', 'of Storms', 'of the Serpent', 'of Valor'],
    epic: ['of Annihilation', 'of the Void', 'of Cataclysm', 'of Infinity'],
    legendary: ['of the Ancients', 'of Damnation', 'of Eternity', 'of the Apocalypse']
  };
  let name = template.name;
  if (SUFFIXES[rarity]) {
    const sfx = SUFFIXES[rarity];
    name += ' ' + sfx[Math.floor(Math.random() * sfx.length)];
  }

  return {
    id: uuidv4(),
    name,
    rarity,
    type,
    color: RARITY_COLORS[rarity],
    stats: JSON.stringify(stats),
    owner_id: null,
    listing_price: null
  };
}

function rollDrops(monsterRarity, quantity = 1) {
  const drops = [];
  // Each monster has a base 60% drop chance, scaling with rarity
  const dropChances = { common: 0.5, uncommon: 0.65, rare: 0.8, epic: 0.95, legendary: 1.0 };
  const chance = dropChances[monsterRarity] || 0.5;
  for (let i = 0; i < quantity; i++) {
    if (Math.random() < chance) {
      drops.push(generateItem());
    }
  }
  return drops;
}

function rollGold(goldRange) {
  return randBetween(goldRange[0], goldRange[1]);
}

module.exports = { generateItem, rollDrops, rollGold, RARITY_COLORS, RARITY_ORDER };

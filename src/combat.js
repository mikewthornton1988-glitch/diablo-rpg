// src/combat.js — Server-authoritative combat resolution
const config = require('../config/config.json');

const SKILLS = {
  warrior: {
    Cleave:      { dmgMult: 1.8, aoe: true,  heal: 0,    desc: 'Hits all nearby enemies', cd: 8000 },
    'Shield Bash': { dmgMult: 1.2, stun: 2000, heal: 0,  desc: 'Stuns target briefly',   cd: 12000 },
    'War Cry':   { dmgMult: 0,   buffDmg: 1.3, buffDur: 10000, desc: '+30% DMG 10s',     cd: 20000 }
  },
  rogue: {
    Backstab:    { dmgMult: 3.0, critBonus: 20, heal: 0,  desc: '3x damage + crit',       cd: 6000 },
    'Smoke Bomb':{ dmgMult: 0,   evade: 3000, heal: 0,   desc: 'Evade attacks 3s',        cd: 15000 },
    'Shadow Step':{ dmgMult: 1.5, teleport: true, desc: 'Teleport + strike',             cd: 10000 }
  },
  mage: {
    Fireball:    { dmgMult: 2.5, burn: 500, burnTicks: 3, desc: 'Burn 3 ticks',           cd: 5000 },
    'Ice Nova':  { dmgMult: 1.5, aoe: true, slow: 2000,   desc: 'AOE slow 2s',            cd: 12000 },
    Teleport:    { dmgMult: 0,   blink: true, heal: 0,     desc: 'Instant position swap',  cd: 8000 }
  }
};

function calcPlayerDmg(player, equippedItem) {
  const cls = config.classes[player.class] || config.classes.warrior;
  let dmg = player.base_dmg || cls.base_dmg;
  if (equippedItem) {
    try {
      const stats = typeof equippedItem.stats === 'string'
        ? JSON.parse(equippedItem.stats)
        : equippedItem.stats;
      dmg += stats.dmg || 0;
    } catch {}
  }
  return dmg;
}

function rollCrit(critChance) {
  return Math.random() * 100 < critChance;
}

function resolveAttack(attackerDmg, attackerCrit, defenderHP, antiCheatMult = 5) {
  const maxAllowedDmg = attackerDmg * antiCheatMult;
  let finalDmg = Math.min(attackerDmg, maxAllowedDmg);
  let isCrit = rollCrit(attackerCrit);
  if (isCrit) finalDmg = Math.floor(finalDmg * 2);
  return {
    damage: finalDmg,
    isCrit,
    newHp: Math.max(0, defenderHP - finalDmg)
  };
}

function resolveSkill(skillName, playerClass, attackerDmg, attackerCrit) {
  const classSkills = SKILLS[playerClass];
  if (!classSkills || !classSkills[skillName]) return null;
  const skill = classSkills[skillName];
  let damage = 0;
  if (skill.dmgMult > 0) {
    const extraCrit = skill.critBonus || 0;
    const isCrit = rollCrit(attackerCrit + extraCrit);
    damage = Math.floor(attackerDmg * skill.dmgMult * (isCrit ? 2 : 1));
  }
  return {
    ...skill,
    damage,
    skillName
  };
}

function calcXpGain(monsterTemplate) {
  return config.combat.xp_per_kill[monsterTemplate.rarity] || 10;
}

function calcLevelUp(currentLevel, currentExp, xpGain) {
  const base = config.combat.level_xp_base;
  const mult = config.combat.level_xp_multiplier;
  let level = currentLevel;
  let exp = currentExp + xpGain;
  let leveledUp = false;
  while (true) {
    const required = base * Math.pow(mult, level - 1);
    if (exp >= required) {
      exp -= required;
      level++;
      leveledUp = true;
    } else break;
  }
  return { level, exp, leveledUp };
}

function applyLevelStats(player) {
  const cls = config.classes[player.class] || config.classes.warrior;
  const spL = config.combat.stats_per_level;
  const lvBonus = player.level - 1;
  return {
    max_hp: cls.base_hp + Math.floor(spL.hp * lvBonus),
    base_dmg: cls.base_dmg + Math.floor(spL.dmg * lvBonus),
    crit_chance: cls.base_crit + (spL.crit * lvBonus)
  };
}

module.exports = { calcPlayerDmg, resolveAttack, resolveSkill, calcXpGain, calcLevelUp, applyLevelStats, SKILLS };

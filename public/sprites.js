// ============================================================
// PROCEDURAL PIXEL ART SPRITE ENGINE
// Generates all game sprites at runtime — no external assets
// ============================================================

const SpriteEngine = (() => {

  // Cache: key → ImageBitmap/OffscreenCanvas
  const CACHE = new Map();

  // Scale factor: base sprites are 16x16, rendered at 3x = 48px
  const BASE = 16;
  const SCALE = 3;
  const SIZE = BASE * SCALE; // 48px

  // ── Palette ──────────────────────────────────────────────
  const PAL = {
    // Skin tones
    skin:      ['#f0c080','#d4956a','#b06a3a'],
    skin_dark: ['#c8784a','#a05830','#803818'],
    // Warrior
    warrior_armor: ['#7a3030','#b04040','#d06060','#501818'],
    warrior_trim:  ['#c8942a','#e0b840','#a07020'],
    // Rogue
    rogue_leather: ['#3a2a18','#5a3a20','#7a4a28','#201408'],
    rogue_accent:  ['#602040','#802860','#a03080'],
    // Mage
    mage_robe:  ['#1a1a4a','#2a2a7a','#3a3aaa','#0a0a2a'],
    mage_trim:  ['#6a1a8a','#9a2aaa','#ca3aca'],
    mage_glow:  ['#60a0ff','#80c0ff','#a0e0ff'],
    // Monsters
    zombie:     ['#4a6a2a','#6a8a3a','#3a5220','#8aaa4a'],
    skeleton:   ['#d0c8b0','#e8e0c8','#b0a888','#f0e8d0'],
    demon:      ['#8a1818','#c02828','#e03838','#601010'],
    lich:       ['#3a1a5a','#6a2a9a','#9a3aca','#1a0a2a'],
    diablo:     ['#6a0000','#aa1010','#cc2020','#400000'],
    fallen:     ['#8a4410','#c05a18','#e07020','#603008'],
    goatman:    ['#5a3a18','#7a5028','#9a6838','#3a2008'],
    bloodlord:  ['#4a0808','#880010','#cc1818','#200004'],
    // Environment
    floor:      ['#1a1018','#1e141a','#221620','#160c14'],
    floor_alt:  ['#1e1020','#221224','#261428','#1a0e1c'],
    wall:       ['#0e080c','#120a0e','#160c10','#0a0608'],
    wall_stone: ['#2a1e28','#241a22','#201620','#2e2230'],
    blood:      ['#3a0808','#500a0a','#2a0606','#660c0c'],
    rock:       ['#2a2028','#302630','#382e38','#221820'],
    // Items
    common:     ['#808080','#a0a0a0','#606060','#c0c0c0'],
    uncommon:   ['#206020','#308030','#40a040','#104010'],
    rare:       ['#102080','#1830a0','#2040c0','#081040'],
    epic:       ['#501080','#7018a0','#9020c0','#300860'],
    legendary:  ['#804000','#a05800','#c07000','#603000'],
    // Effects
    gold:       ['#c8942a','#e0b840','#f0d060','#a07020'],
    fire:       ['#c03000','#e05000','#f07000','#ff9000'],
    ice:        ['#4080c0','#60a0e0','#80c0ff','#2060a0'],
    magic:      ['#8020c0','#a030e0','#c040ff','#6010a0'],
  };

  function hex2rgb(hex) {
    const r = parseInt(hex.slice(1,3),16);
    const g = parseInt(hex.slice(3,5),16);
    const b = parseInt(hex.slice(5,7),16);
    return [r,g,b];
  }

  function rgb2hex(r,g,b) {
    return '#'+[r,g,b].map(v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,'0')).join('');
  }

  function darken(hex, amt=0.3) {
    const [r,g,b]=hex2rgb(hex);
    return rgb2hex(r*(1-amt),g*(1-amt),b*(1-amt));
  }

  function lighten(hex, amt=0.3) {
    const [r,g,b]=hex2rgb(hex);
    return rgb2hex(r+(255-r)*amt, g+(255-g)*amt, b+(255-b)*amt);
  }

  // ── Core pixel draw ──────────────────────────────────────
  function makeCanvas(w=BASE, h=BASE) {
    const c = document.createElement('canvas');
    c.width = w * SCALE; c.height = h * SCALE;
    return c;
  }

  function px(ctx, x, y, color, s=SCALE) {
    if (!color || color === 'transparent' || color === '_') return;
    ctx.fillStyle = color;
    ctx.fillRect(x*s, y*s, s, s);
  }

  function drawPixels(ctx, pixels, palette, ox=0, oy=0, s=SCALE) {
    // pixels: 2D array of palette indices or color strings
    for (let y=0; y<pixels.length; y++) {
      for (let x=0; x<pixels[y].length; x++) {
        const v = pixels[y][x];
        if (v === 0 || v === '_' || v === null) continue;
        const color = typeof v === 'string' ? v : (palette[v-1] || '#ff00ff');
        px(ctx, ox+x, oy+y, color, s);
      }
    }
  }

  // ── PLAYER SPRITES ───────────────────────────────────────

  function drawWarrior(ctx, variant=0) {
    const A = PAL.warrior_armor;
    const T = PAL.warrior_trim;
    const S = PAL.skin;
    const v = variant % 3;

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(7.5*SCALE, 15.5*SCALE, 5*SCALE, 2*SCALE, 0, 0, Math.PI*2); ctx.fill();

    const sprite = [
      //0123456789012345
      [0,0,0,0,0,2,2,2,2,2,0,0,0,0,0,0], // helm top
      [0,0,0,0,2,2,1,1,1,2,2,0,0,0,0,0], // helm
      [0,0,0,0,2,3,1,1,1,3,2,0,0,0,0,0], // face
      [0,0,0,0,2,1,4,4,4,1,2,0,0,0,0,0], // face/visor
      [0,0,0,3,3,3,3,3,3,3,3,3,0,0,0,0], // shoulders
      [0,0,3,1,1,1,1,1,1,1,1,1,3,0,0,0], // chest top
      [0,0,3,1,2,1,1,1,1,2,1,1,3,0,0,0], // chest
      [0,0,3,1,1,2,1,1,2,1,1,1,3,0,0,0], // chest mid
      [0,0,0,1,1,1,1,1,1,1,1,1,0,0,0,0], // waist
      [0,0,0,2,1,1,2,2,1,1,2,0,0,0,0,0], // belt
      [0,0,2,1,1,1,0,0,1,1,1,2,0,0,0,0], // legs top
      [0,0,2,1,1,0,0,0,0,1,1,2,0,0,0,0], // legs
      [0,0,2,1,0,0,0,0,0,0,1,2,0,0,0,0], // legs low
      [0,0,2,2,0,0,0,0,0,0,2,2,0,0,0,0], // boots top
      [0,0,3,3,0,0,0,0,0,0,3,3,0,0,0,0], // boots
      [0,3,3,3,0,0,0,0,0,0,3,3,3,0,0,0], // boots sole
    ];

    const palette = [A[1], A[0], T[0], S[0], A[3]];
    drawPixels(ctx, sprite, palette);

    // Sword
    const swordX = 12, swordPal = [T[0], T[1], T[2], '#c0c0c0'];
    for (let i=3; i<13; i++) px(ctx, swordX+1, i, '#c0d0d0');
    px(ctx, swordX, 5, T[0]); px(ctx, swordX+2, 5, T[0]);
    px(ctx, swordX+1, 3, T[1]); px(ctx, swordX+1, 2, lighten(T[1],0.5));

    // Shield
    const shX = 1;
    [[0,1,1,0],[1,1,1,1],[1,2,2,1],[1,1,1,1],[0,1,0,0]].forEach((row,ry) => {
      row.forEach((v,rx) => { if(v) px(ctx, shX+rx, 5+ry, v===1?A[0]:T[0]); });
    });
  }

  function drawRogue(ctx, variant=0) {
    const L = PAL.rogue_leather;
    const AC = PAL.rogue_accent;
    const S = PAL.skin;

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(7.5*SCALE, 15.5*SCALE, 4.5*SCALE, 1.8*SCALE, 0, 0, Math.PI*2); ctx.fill();

    const sprite = [
      [0,0,0,0,0,1,1,1,1,0,0,0,0,0,0,0],
      [0,0,0,0,1,2,2,2,2,1,0,0,0,0,0,0],
      [0,0,0,0,1,3,3,3,3,1,0,0,0,0,0,0],
      [0,0,0,0,1,3,4,4,3,1,0,0,0,0,0,0],
      [0,0,0,1,2,2,2,2,2,2,1,0,0,0,0,0],
      [0,0,1,2,2,1,1,1,1,2,2,1,0,0,0,0],
      [0,0,1,2,1,2,1,1,2,1,2,1,0,0,0,0],
      [0,0,1,2,2,1,1,1,1,2,2,1,0,0,0,0],
      [0,0,0,2,2,2,2,2,2,2,2,0,0,0,0,0],
      [0,0,0,1,2,5,2,2,5,2,1,0,0,0,0,0],
      [0,1,2,2,2,0,0,0,0,2,2,2,1,0,0,0],
      [0,1,2,2,0,0,0,0,0,0,2,2,1,0,0,0],
      [0,0,2,2,0,0,0,0,0,0,2,2,0,0,0,0],
      [0,0,1,2,0,0,0,0,0,0,2,1,0,0,0,0],
      [0,0,1,1,0,0,0,0,0,0,1,1,0,0,0,0],
      [0,1,1,0,0,0,0,0,0,0,0,1,1,0,0,0],
    ];
    const palette = [L[1], L[0], S[0], '#1a1018', AC[1], AC[0]];
    drawPixels(ctx, sprite, palette);

    // Dual daggers
    for (let i=2; i<10; i++) { px(ctx, 13, i, '#c0c0c0'); px(ctx, 0, i+3, '#c0c0c0'); }
    px(ctx, 13, 1, L[0]); px(ctx, 0, 2, L[0]);
    px(ctx, 12, 6, AC[0]); px(ctx, 14, 6, AC[0]);
    px(ctx, 0-1+1, 8, AC[0]); // dagger guard
  }

  function drawMage(ctx, variant=0) {
    const R = PAL.mage_robe;
    const T = PAL.mage_trim;
    const G = PAL.mage_glow;
    const S = PAL.skin;

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(7.5*SCALE, 15.5*SCALE, 5*SCALE, 2*SCALE, 0, 0, Math.PI*2); ctx.fill();

    // Staff glow behind
    const grd = ctx.createRadialGradient(14*SCALE, 2*SCALE, 0, 14*SCALE, 2*SCALE, 3*SCALE);
    grd.addColorStop(0, G[2]+'aa'); grd.addColorStop(1, 'transparent');
    ctx.fillStyle = grd; ctx.fillRect(11*SCALE, 0, 6*SCALE, 5*SCALE);

    const sprite = [
      [0,0,0,0,2,2,2,2,2,2,0,0,0,0,0,0],
      [0,0,0,2,1,1,1,1,1,1,2,0,0,0,0,0],
      [0,0,0,2,1,3,3,3,3,1,2,0,0,0,0,0],
      [0,0,0,2,3,4,4,4,4,3,2,0,0,0,0,0],
      [0,0,2,2,2,2,2,2,2,2,2,2,0,0,0,0],
      [0,2,1,1,1,1,1,1,1,1,1,1,2,0,0,0],
      [0,2,1,2,5,1,1,1,1,5,2,1,2,0,0,0],
      [0,2,1,1,1,2,1,1,2,1,1,1,2,0,0,0],
      [0,0,2,1,1,1,2,2,1,1,1,2,0,0,0,0],
      [0,0,2,1,1,1,1,1,1,1,1,2,0,0,0,0],
      [0,0,2,2,1,1,1,1,1,1,2,2,0,0,0,0],
      [0,0,0,2,2,1,1,1,1,2,2,0,0,0,0,0],
      [0,0,0,2,2,1,1,1,1,2,2,0,0,0,0,0],
      [0,0,0,2,1,1,1,1,1,1,2,0,0,0,0,0],
      [0,0,0,2,1,0,0,0,0,1,2,0,0,0,0,0],
      [0,0,2,2,2,0,0,0,0,2,2,2,0,0,0,0],
    ];
    const palette = [R[1], R[0], S[0], '#1a1018', T[1], T[0]];
    drawPixels(ctx, sprite, palette);

    // Staff
    for (let i=1; i<14; i++) px(ctx, 13, i, i<3 ? T[1] : R[2]);
    // Orb
    px(ctx, 13, 0, G[2]); px(ctx, 13, 1, G[1]);
    px(ctx, 12, 0, G[1]); px(ctx, 14, 0, G[1]);
  }

  // ── MONSTER SPRITES ──────────────────────────────────────

  function drawZombie(ctx) {
    const Z = PAL.zombie; const S = PAL.skin;
    ctx.fillStyle='rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(8*SCALE,15.5*SCALE,5*SCALE,2*SCALE,0,0,Math.PI*2); ctx.fill();
    const sprite = [
      [0,0,0,0,1,1,1,1,1,1,0,0,0,0,0,0],
      [0,0,0,1,2,2,2,2,2,2,1,0,0,0,0,0],
      [0,0,0,1,2,2,3,3,2,2,1,0,0,0,0,0],
      [0,0,0,1,2,2,4,4,2,2,1,0,0,0,0,0],
      [0,0,0,0,2,2,2,2,2,2,0,0,0,0,0,0],
      [0,0,1,1,1,1,1,1,1,1,1,1,0,0,0,0],
      [0,1,2,2,1,2,2,2,2,1,2,2,1,0,0,0],
      [1,2,2,2,1,2,2,2,2,1,2,2,2,1,0,0],
      [1,2,2,2,2,2,2,2,2,2,2,2,2,1,0,0],
      [0,1,2,2,2,2,2,2,2,2,2,2,1,0,0,0],
      [0,0,1,2,2,2,0,0,2,2,2,1,0,0,0,0],
      [0,0,1,2,2,0,0,0,0,2,2,1,0,0,0,0],
      [0,0,1,1,2,0,0,0,0,2,1,1,0,0,0,0],
      [0,0,0,1,2,0,0,0,0,2,1,0,0,0,0,0],
      [0,0,0,1,1,0,0,0,0,1,1,0,0,0,0,0],
      [0,0,1,1,0,0,0,0,0,0,1,1,0,0,0,0],
    ];
    const palette=[Z[0],Z[1],Z[2],'#1a0808'];
    drawPixels(ctx,sprite,palette);
    // Exposed bone
    px(ctx,6,2,'#d0c8a0'); px(ctx,8,4,'#d0c8a0');
  }

  function drawSkeleton(ctx) {
    const SK = PAL.skeleton;
    ctx.fillStyle='rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(8*SCALE,15.5*SCALE,4.5*SCALE,1.8*SCALE,0,0,Math.PI*2); ctx.fill();
    const sprite = [
      [0,0,0,0,1,1,1,1,1,0,0,0,0,0,0,0],
      [0,0,0,1,2,2,2,2,2,1,0,0,0,0,0,0],
      [0,0,0,1,2,3,2,3,2,1,0,0,0,0,0,0],
      [0,0,0,1,2,2,4,2,2,1,0,0,0,0,0,0],
      [0,0,0,0,1,2,2,2,1,0,0,0,0,0,0,0],
      [0,0,0,1,1,1,1,1,1,1,0,0,0,0,0,0],
      [0,0,1,2,2,2,2,2,2,2,2,1,0,0,0,0],
      [0,1,2,0,1,2,2,2,2,1,0,2,1,0,0,0],
      [0,1,2,0,1,2,2,2,2,1,0,2,1,0,0,0],
      [0,0,2,0,0,1,2,2,1,0,0,2,0,0,0,0],
      [0,0,1,2,0,0,0,0,0,0,2,1,0,0,0,0],
      [0,0,0,2,1,0,0,0,0,1,2,0,0,0,0,0],
      [0,0,0,2,1,0,0,0,0,1,2,0,0,0,0,0],
      [0,0,0,2,2,0,0,0,0,2,2,0,0,0,0,0],
      [0,0,0,1,2,0,0,0,0,2,1,0,0,0,0,0],
      [0,0,1,2,1,0,0,0,0,1,2,1,0,0,0,0],
    ];
    const palette=[SK[0],SK[1],SK[3],'#1a1818'];
    drawPixels(ctx,sprite,palette);
    // Sword arm
    for(let i=4;i<12;i++) px(ctx,13,i,'#c0c8b8');
    px(ctx,12,6,'#c0c8b8'); px(ctx,14,6,'#c0c8b8');
  }

  function drawDemon(ctx) {
    const D = PAL.demon;
    ctx.fillStyle='rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(8*SCALE,15.5*SCALE,5.5*SCALE,2.2*SCALE,0,0,Math.PI*2); ctx.fill();
    const sprite = [
      [0,0,1,0,0,0,0,0,0,0,0,1,0,0,0,0],
      [0,0,1,1,0,1,1,1,1,0,1,1,0,0,0,0],
      [0,0,0,1,2,2,2,2,2,2,1,0,0,0,0,0],
      [0,0,0,2,2,2,3,3,2,2,2,0,0,0,0,0],
      [0,0,0,2,2,2,2,2,2,2,2,0,0,0,0,0],
      [0,1,2,2,2,2,2,2,2,2,2,2,1,0,0,0],
      [1,2,2,3,2,2,2,2,2,2,3,2,2,1,0,0],
      [1,2,2,2,2,2,2,2,2,2,2,2,2,1,0,0],
      [1,2,2,2,2,2,2,2,2,2,2,2,2,1,0,0],
      [0,1,2,2,2,2,2,2,2,2,2,2,1,0,0,0],
      [0,1,2,2,2,0,0,0,0,2,2,2,1,0,0,0],
      [0,0,1,2,2,0,0,0,0,2,2,1,0,0,0,0],
      [0,0,1,2,2,0,0,0,0,2,2,1,0,0,0,0],
      [0,0,1,2,2,0,0,0,0,2,2,1,0,0,0,0],
      [0,0,1,1,2,0,0,0,0,2,1,1,0,0,0,0],
      [0,0,1,1,1,0,0,0,0,1,1,1,0,0,0,0],
    ];
    const palette=[D[1],D[0],D[3]];
    drawPixels(ctx,sprite,palette);
    // Horns
    px(ctx,4,0,D[0]); px(ctx,3,0,D[0]); px(ctx,3,1,D[0]);
    px(ctx,10,0,D[0]); px(ctx,11,0,D[0]); px(ctx,11,1,D[0]);
    // Eyes glow
    px(ctx,5,3,'#ff4400'); px(ctx,5,3,D[3]);
    px(ctx,8,3,'#ff4400');
    // Claws
    px(ctx,0,10,'#c09080'); px(ctx,0,11,'#c09080');
    px(ctx,14,10,'#c09080'); px(ctx,14,11,'#c09080');
  }

  function drawLich(ctx) {
    const L = PAL.lich;
    ctx.fillStyle='rgba(80,0,120,0.3)'; ctx.beginPath(); ctx.ellipse(8*SCALE,15.5*SCALE,5*SCALE,2*SCALE,0,0,Math.PI*2); ctx.fill();
    // Magic aura
    const grd=ctx.createRadialGradient(8*SCALE,7*SCALE,0,8*SCALE,7*SCALE,7*SCALE);
    grd.addColorStop(0,L[1]+'44'); grd.addColorStop(1,'transparent');
    ctx.fillStyle=grd; ctx.fillRect(0,0,16*SCALE,16*SCALE);

    const sprite = [
      [0,0,0,0,2,2,2,2,2,0,0,0,0,0,0,0],
      [0,0,0,2,1,1,1,1,1,2,0,0,0,0,0,0],
      [0,0,0,2,1,3,1,3,1,2,0,0,0,0,0,0],
      [0,0,0,2,1,1,4,1,1,2,0,0,0,0,0,0],
      [0,0,0,0,2,1,1,1,2,0,0,0,0,0,0,0],
      [0,0,2,2,2,2,2,2,2,2,2,0,0,0,0,0],
      [0,2,1,1,2,1,1,1,1,2,1,1,2,0,0,0],
      [2,1,1,1,2,1,1,1,1,2,1,1,1,2,0,0],
      [2,1,1,1,1,2,2,2,2,1,1,1,1,2,0,0],
      [0,2,1,1,1,1,1,1,1,1,1,1,2,0,0,0],
      [0,0,2,1,1,0,0,0,0,1,1,2,0,0,0,0],
      [0,0,2,1,0,0,0,0,0,0,1,2,0,0,0,0],
      [0,0,2,2,0,0,0,0,0,0,2,2,0,0,0,0],
      [0,0,2,1,0,0,0,0,0,0,1,2,0,0,0,0],
      [0,0,2,2,0,0,0,0,0,0,2,2,0,0,0,0],
      [0,2,2,0,0,0,0,0,0,0,0,2,2,0,0,0],
    ];
    const palette=[L[1],L[0],PAL.mage_glow[0],L[3]];
    drawPixels(ctx,sprite,palette);
    // Staff of death
    for(let i=0;i<14;i++) px(ctx,13,i,i<2?PAL.mage_glow[0]:L[2]);
    px(ctx,12,1,PAL.mage_glow[1]); px(ctx,14,1,PAL.mage_glow[1]);
  }

  function drawDiablo(ctx) {
    // Diablo is bigger — rendered at 16x16 but drawn larger
    const D = PAL.diablo;
    // Full body aura
    const grd=ctx.createRadialGradient(8*SCALE,8*SCALE,0,8*SCALE,8*SCALE,9*SCALE);
    grd.addColorStop(0,D[1]+'66'); grd.addColorStop(1,'transparent');
    ctx.fillStyle=grd; ctx.fillRect(0,0,16*SCALE,16*SCALE);

    ctx.fillStyle='rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.ellipse(8*SCALE,15.5*SCALE,7*SCALE,3*SCALE,0,0,Math.PI*2); ctx.fill();

    const sprite = [
      [0,1,0,0,0,0,0,0,0,0,0,0,1,0,0,0],
      [0,1,1,0,1,1,1,1,1,1,0,1,1,0,0,0],
      [0,0,1,2,2,2,2,2,2,2,2,1,0,0,0,0],
      [0,0,2,2,2,3,3,3,3,2,2,2,0,0,0,0],
      [0,0,2,2,3,4,3,3,4,3,2,2,0,0,0,0],
      [0,1,2,2,2,2,2,2,2,2,2,2,1,0,0,0],
      [1,2,2,3,2,2,2,2,2,2,3,2,2,1,0,0],
      [1,2,2,2,2,2,2,2,2,2,2,2,2,1,0,0],
      [1,2,2,2,2,2,2,2,2,2,2,2,2,1,0,0],
      [1,2,2,2,2,2,2,2,2,2,2,2,2,1,0,0],
      [0,1,2,2,2,2,0,0,2,2,2,2,1,0,0,0],
      [0,0,1,2,2,0,0,0,0,2,2,1,0,0,0,0],
      [0,0,1,2,2,0,0,0,0,2,2,1,0,0,0,0],
      [0,0,2,2,2,0,0,0,0,2,2,2,0,0,0,0],
      [0,0,2,2,2,0,0,0,0,2,2,2,0,0,0,0],
      [0,1,1,2,0,0,0,0,0,0,2,1,1,0,0,0],
    ];
    const palette=[D[1],D[0],D[2],'#ff2200'];
    drawPixels(ctx,sprite,palette);
    // Crown/horns
    px(ctx,3,0,D[0]); px(ctx,4,0,D[0]); px(ctx,2,0,D[0]);
    px(ctx,11,0,D[0]); px(ctx,12,0,D[0]); px(ctx,13,0,D[0]);
    // Fire eyes
    px(ctx,5,4,'#ff6600'); px(ctx,8,4,'#ff6600');
    // Tail
    for(let i=10;i<16;i++) px(ctx,14,i,D[1]);
    px(ctx,15,12,D[0]); px(ctx,15,13,D[0]);
  }

  function drawFallen(ctx) {
    const F = PAL.fallen;
    ctx.fillStyle='rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(8*SCALE,15.5*SCALE,4*SCALE,1.5*SCALE,0,0,Math.PI*2); ctx.fill();
    const sprite = [
      [0,0,0,0,0,1,1,1,1,0,0,0,0,0,0,0],
      [0,0,0,0,1,2,2,2,2,1,0,0,0,0,0,0],
      [0,0,0,0,1,2,3,3,2,1,0,0,0,0,0,0],
      [0,0,0,0,1,2,2,2,2,1,0,0,0,0,0,0],
      [0,0,0,1,2,2,2,2,2,2,1,0,0,0,0,0],
      [0,0,1,2,2,2,2,2,2,2,2,1,0,0,0,0],
      [0,1,2,2,1,2,2,2,2,1,2,2,1,0,0,0],
      [0,1,2,2,1,2,2,2,2,1,2,2,1,0,0,0],
      [0,0,1,2,2,2,2,2,2,2,2,1,0,0,0,0],
      [0,0,0,2,2,2,0,0,2,2,2,0,0,0,0,0],
      [0,0,0,2,2,0,0,0,0,2,2,0,0,0,0,0],
      [0,0,0,2,2,0,0,0,0,2,2,0,0,0,0,0],
      [0,0,0,2,2,0,0,0,0,2,2,0,0,0,0,0],
      [0,0,0,2,2,0,0,0,0,2,2,0,0,0,0,0],
      [0,0,0,1,2,0,0,0,0,2,1,0,0,0,0,0],
      [0,0,1,1,0,0,0,0,0,0,1,1,0,0,0,0],
    ];
    const palette=[F[1],F[0],F[3]];
    drawPixels(ctx,sprite,palette);
    // Little sword
    for(let i=3;i<10;i++) px(ctx,12,i,'#c0a060');
    px(ctx,11,6,'#8a6030'); px(ctx,13,6,'#8a6030');
  }

  function drawGoatman(ctx) {
    const G = PAL.goatman;
    ctx.fillStyle='rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(8*SCALE,15.5*SCALE,5*SCALE,2*SCALE,0,0,Math.PI*2); ctx.fill();
    const sprite = [
      [0,0,0,1,0,0,1,1,0,0,1,0,0,0,0,0],
      [0,0,0,1,1,0,1,1,0,1,1,0,0,0,0,0],
      [0,0,0,0,1,2,2,2,2,1,0,0,0,0,0,0],
      [0,0,0,0,2,2,3,3,2,2,0,0,0,0,0,0],
      [0,0,0,0,2,2,2,2,2,2,0,0,0,0,0,0],
      [0,0,1,2,2,2,2,2,2,2,2,1,0,0,0,0],
      [0,1,2,2,1,2,2,2,2,1,2,2,1,0,0,0],
      [1,2,2,2,1,2,2,2,2,1,2,2,2,1,0,0],
      [1,2,2,2,2,2,2,2,2,2,2,2,2,1,0,0],
      [0,1,2,2,2,2,2,2,2,2,2,2,1,0,0,0],
      [0,0,2,2,2,0,0,0,0,2,2,2,0,0,0,0],
      [0,0,2,2,0,0,0,0,0,0,2,2,0,0,0,0],
      [0,0,2,2,0,0,0,0,0,0,2,2,0,0,0,0],
      [0,0,1,2,0,0,0,0,0,0,2,1,0,0,0,0],
      [0,0,1,1,0,0,0,0,0,0,1,1,0,0,0,0],
      [0,1,1,0,0,0,0,0,0,0,0,1,1,0,0,0],
    ];
    const palette=[G[1],G[0],G[3]];
    drawPixels(ctx,sprite,palette);
    // Axe
    for(let i=3;i<13;i++) px(ctx,13,i,'#8a7060');
    [[0,1,1,0],[1,1,1,1],[0,1,1,0]].forEach((row,ry)=>row.forEach((v,rx)=>{if(v)px(ctx,12+rx,4+ry,'#a09080');}));
  }

  function drawBloodlord(ctx) {
    const B = PAL.bloodlord;
    const grd=ctx.createRadialGradient(8*SCALE,8*SCALE,0,8*SCALE,8*SCALE,8*SCALE);
    grd.addColorStop(0,B[2]+'55'); grd.addColorStop(1,'transparent');
    ctx.fillStyle=grd; ctx.fillRect(0,0,16*SCALE,16*SCALE);
    ctx.fillStyle='rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(8*SCALE,15.5*SCALE,6*SCALE,2.5*SCALE,0,0,Math.PI*2); ctx.fill();

    const sprite = [
      [0,0,0,1,1,1,1,1,1,1,0,0,0,0,0,0],
      [0,0,1,2,2,2,2,2,2,2,2,1,0,0,0,0],
      [0,0,1,2,2,3,2,2,3,2,2,1,0,0,0,0],
      [0,0,1,2,2,2,4,4,2,2,2,1,0,0,0,0],
      [0,0,0,1,2,2,2,2,2,2,1,0,0,0,0,0],
      [0,1,2,2,2,2,2,2,2,2,2,2,1,0,0,0],
      [1,2,2,3,2,2,2,2,2,2,3,2,2,1,0,0],
      [1,2,2,2,2,2,2,2,2,2,2,2,2,1,0,0],
      [1,2,2,2,2,2,2,2,2,2,2,2,2,1,0,0],
      [1,2,2,2,2,2,2,2,2,2,2,2,2,1,0,0],
      [0,1,2,2,2,0,0,0,0,2,2,2,1,0,0,0],
      [0,0,1,2,2,0,0,0,0,2,2,1,0,0,0,0],
      [0,0,2,2,2,0,0,0,0,2,2,2,0,0,0,0],
      [0,0,2,2,2,0,0,0,0,2,2,2,0,0,0,0],
      [0,0,1,2,2,0,0,0,0,2,2,1,0,0,0,0],
      [0,1,1,2,0,0,0,0,0,0,2,1,1,0,0,0],
    ];
    const palette=[B[1],B[0],'#ff2020',B[3]];
    drawPixels(ctx,sprite,palette);
    // Blood drips
    px(ctx,6,5,B[2]); px(ctx,9,6,B[2]); px(ctx,7,4,B[2]);
  }

  // ── ITEM ICONS ───────────────────────────────────────────

  function drawItem(type, rarity) {
    const c = makeCanvas(10,10);
    const ctx2 = c.getContext('2d');
    const rc = { common:'#9e9e9e', uncommon:'#4caf50', rare:'#2196f3', epic:'#9c27b0', legendary:'#ff9800' };
    const col = rc[rarity] || '#888';
    const dark = darken(col, 0.4);
    const light = lighten(col, 0.4);
    const S = SCALE;

    // Glow for rare+
    if (rarity === 'epic' || rarity === 'legendary') {
      const g = ctx2.createRadialGradient(5*S,5*S,0,5*S,5*S,5*S);
      g.addColorStop(0, col+'55'); g.addColorStop(1,'transparent');
      ctx2.fillStyle=g; ctx2.fillRect(0,0,10*S,10*S);
    }

    const icons = {
      sword: [
        [0,0,0,0,0,2,0,0,0,0],
        [0,0,0,0,2,1,2,0,0,0],
        [0,0,0,2,1,2,0,0,0,0],
        [0,0,2,1,2,0,0,0,0,0],
        [0,2,1,2,0,0,0,0,0,0],
        [2,1,2,0,0,0,0,0,0,0],
        [1,2,0,3,3,0,0,0,0,0],
        [2,0,3,3,0,0,0,0,0,0],
        [0,0,0,2,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
      ],
      axe: [
        [0,0,0,0,2,0,0,0,0,0],
        [0,0,0,2,1,2,0,0,0,0],
        [0,0,2,1,2,2,2,0,0,0],
        [0,2,1,2,1,1,1,2,0,0],
        [0,2,1,2,1,1,2,0,0,0],
        [0,0,2,1,2,2,0,0,0,0],
        [0,0,0,2,1,0,0,0,0,0],
        [0,0,0,2,1,0,0,0,0,0],
        [0,0,0,2,2,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
      ],
      staff: [
        [0,0,0,0,0,4,0,0,0,0],
        [0,0,0,0,4,4,4,0,0,0],
        [0,0,0,0,0,4,0,0,0,0],
        [0,0,0,0,0,2,0,0,0,0],
        [0,0,0,0,0,2,0,0,0,0],
        [0,0,0,0,0,2,0,0,0,0],
        [0,0,0,0,0,2,0,0,0,0],
        [0,0,0,0,0,2,0,0,0,0],
        [0,0,0,0,0,1,0,0,0,0],
        [0,0,0,0,1,1,1,0,0,0],
      ],
      armor: [
        [0,0,2,2,2,2,2,0,0,0],
        [0,2,1,1,1,1,1,2,0,0],
        [2,1,3,1,1,1,3,1,2,0],
        [2,1,1,1,1,1,1,1,2,0],
        [2,1,1,2,2,2,1,1,2,0],
        [0,2,1,1,1,1,1,2,0,0],
        [0,0,2,1,1,1,2,0,0,0],
        [0,0,0,2,1,2,0,0,0,0],
        [0,0,0,0,2,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
      ],
      helm: [
        [0,0,0,2,2,2,2,0,0,0],
        [0,0,2,1,1,1,1,2,0,0],
        [0,2,1,3,1,1,3,1,2,0],
        [0,2,1,1,4,4,1,1,2,0],
        [0,2,1,1,1,1,1,1,2,0],
        [2,1,1,1,1,1,1,1,1,2],
        [2,2,2,2,2,2,2,2,2,2],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
      ],
      ring: [
        [0,0,0,1,1,1,0,0,0,0],
        [0,0,1,0,0,0,1,0,0,0],
        [0,1,0,0,2,0,0,1,0,0],
        [0,1,0,2,2,2,0,1,0,0],
        [0,1,0,0,2,0,0,1,0,0],
        [0,0,1,0,0,0,1,0,0,0],
        [0,0,0,1,1,1,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
      ],
    };

    const grid = icons[type] || icons.sword;
    const palette = [dark, col, light, darken(col,0.6), lighten(col,0.6)];
    drawPixels(ctx2, grid, palette);
    return c;
  }

  // ── TILE TEXTURES ────────────────────────────────────────

  function drawFloorTile(variant=0) {
    const c = makeCanvas(1,1); // 1x1 tile = SCALE × SCALE
    const ctx2 = c.getContext('2d');
    c.width = SCALE * 16; c.height = SCALE * 16;
    const cols = variant === 0 ? PAL.floor : PAL.floor_alt;

    // Base fill
    ctx2.fillStyle = cols[0];
    ctx2.fillRect(0,0,c.width,c.height);

    // Subtle noise
    for (let y=0;y<16;y++) for (let x=0;x<16;x++) {
      if (Math.random() < 0.12) {
        const ci = Math.floor(Math.random()*cols.length);
        ctx2.fillStyle = cols[ci];
        ctx2.fillRect(x*SCALE, y*SCALE, SCALE, SCALE);
      }
    }
    // Crack lines
    if (Math.random() < 0.4) {
      const cx2b = Math.floor(Math.random()*14)+1;
      ctx2.fillStyle = cols[3]||'#0a0608';
      for (let i=0;i<4;i++) ctx2.fillRect((cx2b+i)*SCALE, (2+i)*SCALE, SCALE, SCALE);
    }
    return c;
  }

  function drawWallTile() {
    const c = document.createElement('canvas');
    c.width = SCALE*16; c.height = SCALE*16;
    const ctx2 = c.getContext('2d');
    const W = PAL.wall; const S = PAL.wall_stone;

    ctx2.fillStyle = W[0]; ctx2.fillRect(0,0,c.width,c.height);

    // Stone brick pattern
    const bricks = [
      // row 0
      {x:0,y:0,w:8,h:5},{x:9,y:0,w:7,h:5},
      // row 1
      {x:0,y:6,w:4,h:5},{x:5,y:6,w:7,h:5},{x:13,y:6,w:3,h:5},
      // row 2
      {x:0,y:12,w:9,h:4},{x:10,y:12,w:6,h:4},
    ];
    bricks.forEach(b => {
      ctx2.fillStyle = S[Math.floor(Math.random()*S.length)];
      ctx2.fillRect(b.x*SCALE, b.y*SCALE, b.w*SCALE, b.h*SCALE);
      ctx2.fillStyle = W[0];
      ctx2.fillRect(b.x*SCALE+SCALE, b.y*SCALE+SCALE, (b.w-1)*SCALE, (b.h-1)*SCALE);
    });
    // Mortar lines
    ctx2.fillStyle = W[1];
    [5,11].forEach(y => ctx2.fillRect(0, y*SCALE, c.width, SCALE));
    [4,9,13].forEach(x => ctx2.fillRect(x*SCALE, 0, SCALE, c.height));
    return c;
  }

  function drawBloodTile() {
    const c = document.createElement('canvas');
    c.width = SCALE*16; c.height = SCALE*16;
    const ctx2 = c.getContext('2d');
    const B = PAL.blood; const F = PAL.floor;
    ctx2.fillStyle = F[0]; ctx2.fillRect(0,0,c.width,c.height);
    // Blood pool
    ctx2.fillStyle = B[0];
    ctx2.beginPath();
    ctx2.ellipse(8*SCALE, 9*SCALE, 6*SCALE, 4*SCALE, 0.3, 0, Math.PI*2);
    ctx2.fill();
    ctx2.fillStyle = B[2];
    ctx2.beginPath();
    ctx2.ellipse(7*SCALE, 8*SCALE, 3*SCALE, 2*SCALE, -0.2, 0, Math.PI*2);
    ctx2.fill();
    // Drips
    [[3,2],[11,3],[13,6],[2,12]].forEach(([x,y])=>{
      ctx2.fillStyle=B[1];
      ctx2.beginPath(); ctx2.ellipse(x*SCALE,y*SCALE,SCALE,2*SCALE,0,0,Math.PI*2); ctx2.fill();
    });
    return c;
  }

  function drawRockTile() {
    const c = document.createElement('canvas');
    c.width = SCALE*16; c.height = SCALE*16;
    const ctx2 = c.getContext('2d');
    const R = PAL.rock; const F = PAL.floor;
    ctx2.fillStyle = F[0]; ctx2.fillRect(0,0,c.width,c.height);
    ctx2.fillStyle = R[0];
    ctx2.beginPath();
    ctx2.moveTo(4*SCALE,10*SCALE);
    ctx2.lineTo(7*SCALE,3*SCALE);
    ctx2.lineTo(12*SCALE,4*SCALE);
    ctx2.lineTo(13*SCALE,11*SCALE);
    ctx2.lineTo(8*SCALE,14*SCALE);
    ctx2.closePath(); ctx2.fill();
    ctx2.fillStyle = R[1];
    ctx2.beginPath();
    ctx2.moveTo(6*SCALE,10*SCALE);
    ctx2.lineTo(8*SCALE,5*SCALE);
    ctx2.lineTo(11*SCALE,6*SCALE);
    ctx2.lineTo(11*SCALE,10*SCALE);
    ctx2.closePath(); ctx2.fill();
    ctx2.fillStyle = R[3];
    ctx2.beginPath();
    ctx2.moveTo(5*SCALE,11*SCALE);
    ctx2.lineTo(5*SCALE,9*SCALE);
    ctx2.lineTo(9*SCALE,9*SCALE);
    ctx2.lineTo(8*SCALE,12*SCALE);
    ctx2.closePath(); ctx2.fill();
    return c;
  }

  // ── PUBLIC API ───────────────────────────────────────────

  function getPlayer(cls, variant=0) {
    const key = `player_${cls}_${variant}`;
    if (CACHE.has(key)) return CACHE.get(key);
    const c = makeCanvas();
    const ctx2 = c.getContext('2d');
    if (cls==='warrior') drawWarrior(ctx2, variant);
    else if (cls==='rogue') drawRogue(ctx2, variant);
    else drawMage(ctx2, variant);
    CACHE.set(key, c);
    return c;
  }

  function getMonster(type) {
    const key = `monster_${type}`;
    if (CACHE.has(key)) return CACHE.get(key);
    const c = makeCanvas();
    const ctx2 = c.getContext('2d');
    const drawFns = { zombie:drawZombie, skeleton:drawSkeleton, demon:drawDemon, lich:drawLich, diablo:drawDiablo, fallen:drawFallen, goatman:drawGoatman, bloodlord:drawBloodlord };
    const fn = drawFns[type] || drawDemon;
    fn(ctx2);
    CACHE.set(key, c);
    return c;
  }

  function getTile(type, variant=0) {
    const key = `tile_${type}_${variant}`;
    if (CACHE.has(key)) return CACHE.get(key);
    let c;
    if (type===0) c = drawFloorTile(variant);
    else if (type===1) c = drawWallTile();
    else if (type===2) c = drawRockTile();
    else if (type===3) c = drawBloodTile();
    else c = drawFloorTile(0);
    CACHE.set(key, c);
    return c;
  }

  function getItemIcon(type, rarity) {
    const key = `item_${type}_${rarity}`;
    if (CACHE.has(key)) return CACHE.get(key);
    const c = drawItem(type, rarity);
    CACHE.set(key, c);
    return c;
  }

  // Pregenerate all tiles (floor variants per cell) — called once at init
  const tileVariants = [];
  function prewarmTiles(tileMap, W, H) {
    for (let y=0;y<H;y++) {
      tileVariants[y] = [];
      for (let x=0;x<W;x++) {
        tileVariants[y][x] = Math.floor(Math.random()*4); // 4 floor variants
        getTile(tileMap[y][x], tileVariants[y][x]); // cache it
      }
    }
    // Prewarm all monsters
    ['zombie','skeleton','demon','lich','diablo','fallen','goatman','bloodlord'].forEach(m=>getMonster(m));
    // Prewarm players
    ['warrior','rogue','mage'].forEach((c,i)=>getPlayer(c,i));
    console.log(`🎨 SpriteEngine: ${CACHE.size} sprites generated`);
  }

  function getTileVariant(x,y) {
    return (tileVariants[y]||[])[x] || 0;
  }

  return { getPlayer, getMonster, getTile, getItemIcon, prewarmTiles, getTileVariant, SIZE, SCALE, BASE };
})();

// The world and everything that moves in it: the guardian turtle, the reef
// pests, bullets, enemy bolts, pickups, particles and floating score text.
// Combat (who hurts whom, and what it pays) lives in combat.js; this file
// only moves things and runs each creature's behaviour.

import { ARENA, BOSSES, COMBO, ENEMY_TYPES, OVERDRIVE, PLAYER, WEAPON } from './config.js';

export function createWorld(rng) {
  return {
    rng,
    time: 0,
    player: {
      x: 480,
      y: 340,
      vx: 0,
      vy: 0,
      radius: PLAYER.radius,
      hearts: PLAYER.startHearts,
      // The guardian starts with three hearts and three slots; THICK SHELL
      // raises the cap toward PLAYER.maxHearts. Drawing six slots from the
      // first frame would read as three hearts already lost.
      maxHearts: PLAYER.startHearts,
      shield: 0,
      invulnerableT: 0,
      dashT: 0,
      dashCooldownT: 0,
      dashId: 0,
      dashDirX: 1,
      dashDirY: 0,
      fireT: 0,
      aimAngle: -Math.PI / 2,
      hurtFlashT: 0,
      dead: false,
    },
    build: {
      damage: WEAPON.baseDamage,
      fireInterval: WEAPON.fireInterval,
      ricochets: WEAPON.baseRicochets,
      projectiles: 1,
      speedMul: 1,
      dashCooldownMul: 1,
      magnetRadius: 70,
      overdriveMul: 1,
      shieldMax: 0,
    },
    stats: {
      score: 0,
      kills: 0,
      shotsFired: 0,
      shotsHit: 0,
      bankKills: 0,
      pointBlankKills: 0,
      comboCount: 0,
      comboT: 0,
      multiplier: 1,
      maxMultiplier: 1,
      overdrive: 0,
      pearls: 0,
      timeAlive: 0,
      nextExtraLifeAt: PLAYER.extraLifeEvery,
      causeOfDeath: '',
    },
    enemies: [],
    bullets: [],
    bolts: [],
    pickups: [],
    particles: [],
    floaters: [],
    portals: [],
    director: null,
    shake: 0,
    hitStopT: 0,
    slowmoT: 0,
    novaT: 0,
    events: [],
  };
}

export function emit(state, kind, data) {
  state.events.push({ kind, ...(data || {}) });
}

export function addParticles(state, x, y, count, color, speed, size, life) {
  for (let i = 0; i < count; i += 1) {
    const angle = state.rng.range(0, Math.PI * 2);
    const velocity = state.rng.range(speed * 0.25, speed);
    state.particles.push({
      x,
      y,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity,
      life: state.rng.range(life * 0.5, life),
      maxLife: life,
      color,
      size: state.rng.range(size * 0.5, size),
      bubble: state.rng.chance(0.3),
    });
  }
}

export function addFloater(state, x, y, text, color, size) {
  state.floaters.push({ x, y, text, color, size: size || 16, t: 0, life: 1.1 });
}

export function spawnEnemy(state, type, x, y, hpScale) {
  const spec = ENEMY_TYPES[type];
  const hp = Math.max(1, Math.round(spec.hp * (hpScale || 1)));
  const enemy = {
    type,
    boss: false,
    x,
    y,
    vx: 0,
    vy: 0,
    hp,
    maxHp: hp,
    radius: spec.radius,
    speed: spec.speed * state.rng.range(0.9, 1.1),
    score: spec.score,
    color: spec.color,
    dark: spec.dark,
    name: spec.name,
    fireT: state.rng.range(1.2, 2.4),
    telegraphT: 0,
    phase: 'stalk',
    phaseT: 0,
    facing: 0,
    wobble: state.rng.range(0, Math.PI * 2),
    flashT: 0,
    healT: 1.5,
    dashCountedId: -1,
    bornT: 0,
  };
  state.enemies.push(enemy);
  addParticles(state, x, y, 10, spec.color, 90, 4, 0.4);
  return enemy;
}

export function spawnBoss(state, kind, x, y, hpScale) {
  const spec = BOSSES[kind];
  const hp = Math.max(10, Math.round(spec.hp * (hpScale || 1)));
  const boss = {
    type: kind,
    boss: true,
    x,
    y,
    vx: 0,
    vy: 0,
    hp,
    maxHp: hp,
    radius: spec.radius,
    speed: spec.speed,
    score: spec.score,
    color: spec.color,
    dark: spec.dark,
    name: spec.name,
    fireT: 2,
    telegraphT: 0,
    phase: 'stalk',
    phaseT: 0,
    facing: 0,
    wobble: state.rng.range(0, Math.PI * 2),
    flashT: 0,
    healT: 0,
    dashCountedId: -1,
    bornT: 0,
    spiralAngle: 0,
    summonT: 6,
  };
  state.enemies.push(boss);
  emit(state, 'bossAlarm');
  addFloater(state, x, y - spec.radius - 18, spec.name.toUpperCase(), '#ffd166', 24);
  return boss;
}

export function queuePortal(state, type, x, y, hpScale) {
  state.portals.push({ type, x, y, t: 0.85, hpScale: hpScale || 1 });
}

export function updatePortals(state, dt) {
  for (let i = state.portals.length - 1; i >= 0; i -= 1) {
    const portal = state.portals[i];
    portal.t -= dt;
    if (portal.t <= 0) {
      spawnEnemy(state, portal.type, portal.x, portal.y, portal.hpScale);
      state.portals.splice(i, 1);
    }
  }
}

function clampToArena(body) {
  body.x = Math.min(ARENA.right - body.radius, Math.max(ARENA.left + body.radius, body.x));
  body.y = Math.min(ARENA.bottom - body.radius, Math.max(ARENA.top + body.radius, body.y));
}

export function updatePlayer(state, input, dt) {
  const player = state.player;
  // The hurt flash fades even after death, so the game-over screen is not
  // left tinted red by the killing blow.
  player.hurtFlashT = Math.max(0, player.hurtFlashT - dt);
  if (player.dead) return;
  player.invulnerableT = Math.max(0, player.invulnerableT - dt);
  player.dashCooldownT = Math.max(0, player.dashCooldownT - dt);
  player.fireT -= dt;

  player.aimAngle = Math.atan2(input.aimY - player.y, input.aimX - player.x);

  if (input.dashQueued && player.dashCooldownT <= 0 && player.dashT <= 0) {
    let dirX = input.moveX;
    let dirY = input.moveY;
    if (dirX === 0 && dirY === 0) {
      dirX = Math.cos(player.aimAngle);
      dirY = Math.sin(player.aimAngle);
    }
    const length = Math.hypot(dirX, dirY) || 1;
    player.dashDirX = dirX / length;
    player.dashDirY = dirY / length;
    player.dashT = PLAYER.dashSeconds;
    player.dashCooldownT = PLAYER.dashCooldownSeconds * state.build.dashCooldownMul;
    player.dashId += 1;
    emit(state, 'dash');
  }

  if (player.dashT > 0) {
    player.dashT -= dt;
    player.vx = player.dashDirX * PLAYER.dashSpeed;
    player.vy = player.dashDirY * PLAYER.dashSpeed;
    addParticles(state, player.x, player.y, 2, '#bfefff', 30, 5, 0.3);
  } else {
    const length = Math.hypot(input.moveX, input.moveY);
    const speed = PLAYER.speed * state.build.speedMul;
    if (length > 0) {
      player.vx = (input.moveX / length) * speed;
      player.vy = (input.moveY / length) * speed;
    } else {
      player.vx = 0;
      player.vy = 0;
    }
  }
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  clampToArena(player);

  if (input.firing && player.fireT <= 0) {
    player.fireT = state.build.fireInterval;
    const count = state.build.projectiles;
    for (let i = 0; i < count; i += 1) {
      const offset = count === 1 ? 0 : (i - (count - 1) / 2) * WEAPON.spreadRadians;
      const angle = player.aimAngle + offset;
      state.bullets.push({
        x: player.x + Math.cos(angle) * (player.radius + 6),
        y: player.y + Math.sin(angle) * (player.radius + 6),
        vx: Math.cos(angle) * WEAPON.bulletSpeed,
        vy: Math.sin(angle) * WEAPON.bulletSpeed,
        radius: WEAPON.bulletRadius,
        damage: state.build.damage,
        ricochets: state.build.ricochets,
        bounced: false,
        life: WEAPON.bulletLifeSeconds,
      });
      state.stats.shotsFired += 1;
    }
    addParticles(state, player.x + Math.cos(player.aimAngle) * 20, player.y + Math.sin(player.aimAngle) * 20, 2, '#fff3b0', 60, 3, 0.15);
    emit(state, 'shoot');
  }
}

function seekVelocity(enemy, targetX, targetY, speed) {
  const dx = targetX - enemy.x;
  const dy = targetY - enemy.y;
  const distance = Math.hypot(dx, dy) || 1;
  return { vx: (dx / distance) * speed, vy: (dy / distance) * speed, distance };
}

function fireBolt(state, enemy, angle, speed) {
  state.bolts.push({
    x: enemy.x + Math.cos(angle) * (enemy.radius + 4),
    y: enemy.y + Math.sin(angle) * (enemy.radius + 4),
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius: 5,
    life: 4,
    grazed: false,
    sourceName: enemy.name,
  });
}

function updateDrifter(state, enemy, dt) {
  enemy.wobble += dt * 3;
  const wobbleX = Math.cos(enemy.wobble) * 22;
  const wobbleY = Math.sin(enemy.wobble * 1.3) * 22;
  const move = seekVelocity(enemy, state.player.x + wobbleX, state.player.y + wobbleY, enemy.speed);
  enemy.vx = move.vx;
  enemy.vy = move.vy;
}

function updateSpitter(state, enemy, dt) {
  const player = state.player;
  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  const distance = Math.hypot(dx, dy) || 1;
  const wanted = 265;
  const radial = distance > wanted + 30 ? 1 : distance < wanted - 30 ? -1 : 0;
  const strafe = Math.sin(state.time * 0.7 + enemy.wobble) * 0.5;
  enemy.vx = (dx / distance) * enemy.speed * radial + (-dy / distance) * enemy.speed * strafe;
  enemy.vy = (dy / distance) * enemy.speed * radial + (dx / distance) * enemy.speed * strafe;
  enemy.fireT -= dt;
  enemy.telegraphT = enemy.fireT < 0.45 ? 0.45 - enemy.fireT : 0;
  if (enemy.fireT <= 0) {
    enemy.fireT = state.rng.range(2.0, 2.6);
    fireBolt(state, enemy, Math.atan2(dy, dx), 235);
    emit(state, 'enemyShoot');
  }
}

function updateDasher(state, enemy, dt) {
  const player = state.player;
  enemy.phaseT -= dt;
  if (enemy.phase === 'stalk') {
    const move = seekVelocity(enemy, player.x, player.y, enemy.speed);
    enemy.vx = move.vx;
    enemy.vy = move.vy;
    enemy.facing = Math.atan2(player.y - enemy.y, player.x - enemy.x);
    if (move.distance < 230 && enemy.phaseT <= 0) {
      enemy.phase = 'telegraph';
      enemy.phaseT = 0.55;
      enemy.telegraphT = 0.55;
    }
  } else if (enemy.phase === 'telegraph') {
    enemy.vx *= 0.8;
    enemy.vy *= 0.8;
    enemy.facing = Math.atan2(player.y - enemy.y, player.x - enemy.x);
    enemy.telegraphT = Math.max(0, enemy.phaseT);
    if (enemy.phaseT <= 0) {
      enemy.phase = 'charge';
      enemy.phaseT = 0.42;
      enemy.vx = Math.cos(enemy.facing) * 540;
      enemy.vy = Math.sin(enemy.facing) * 540;
      emit(state, 'enemyCharge');
    }
  } else if (enemy.phase === 'charge') {
    addParticles(state, enemy.x, enemy.y, 1, '#ff8fab', 20, 4, 0.25);
    if (enemy.phaseT <= 0) {
      enemy.phase = 'stalk';
      enemy.phaseT = state.rng.range(0.9, 1.5);
    }
  }
}

function updateMender(state, enemy, dt) {
  const player = state.player;
  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  const distance = Math.hypot(dx, dy) || 1;
  const flee = distance < 170 ? -1 : distance > 300 ? 0.6 : 0;
  enemy.vx = (dx / distance) * enemy.speed * flee + Math.sin(state.time + enemy.wobble) * 18;
  enemy.vy = (dy / distance) * enemy.speed * flee + Math.cos(state.time * 0.8 + enemy.wobble) * 18;
  enemy.healT -= dt;
  if (enemy.healT <= 0) {
    enemy.healT = 1.5;
    let patient = null;
    for (const ally of state.enemies) {
      if (ally === enemy || ally.hp >= ally.maxHp) continue;
      const gap = Math.hypot(ally.x - enemy.x, ally.y - enemy.y);
      if (gap < 175 && (!patient || ally.hp / ally.maxHp < patient.hp / patient.maxHp)) patient = ally;
    }
    if (patient) {
      patient.hp = Math.min(patient.maxHp, patient.hp + 1);
      addParticles(state, patient.x, patient.y, 6, '#95d5b2', 50, 4, 0.5);
      addFloater(state, patient.x, patient.y - patient.radius - 8, '+1', '#95d5b2', 13);
      emit(state, 'mend', { x: enemy.x, y: enemy.y, x2: patient.x, y2: patient.y });
    }
  }
}

function updateBulwark(state, enemy, dt) {
  const move = seekVelocity(enemy, state.player.x, state.player.y, enemy.speed);
  enemy.vx = move.vx;
  enemy.vy = move.vy;
  const targetFacing = Math.atan2(state.player.y - enemy.y, state.player.x - enemy.x);
  let turn = targetFacing - enemy.facing;
  while (turn > Math.PI) turn -= Math.PI * 2;
  while (turn < -Math.PI) turn += Math.PI * 2;
  enemy.facing += Math.max(-1.1 * dt, Math.min(1.1 * dt, turn));
}

function updateTitan(state, enemy, dt) {
  const move = seekVelocity(enemy, state.player.x, state.player.y, enemy.speed);
  enemy.vx = move.vx;
  enemy.vy = move.vy;
  enemy.fireT -= dt;
  if (enemy.fireT <= 0) {
    enemy.fireT = 4;
    for (let i = 0; i < 12; i += 1) {
      fireBolt(state, enemy, (i / 12) * Math.PI * 2 + state.time * 0.3, 175);
    }
    emit(state, 'enemyShoot');
  }
  enemy.summonT -= dt;
  if (enemy.summonT <= 0) {
    enemy.summonT = 7;
    const adds = state.enemies.filter((e) => !e.boss).length;
    if (adds < 6) {
      queuePortal(state, 'drifter', enemy.x - 70, enemy.y + 30, 1);
      queuePortal(state, 'drifter', enemy.x + 70, enemy.y + 30, 1);
    }
  }
}

function updateEel(state, enemy, dt) {
  const player = state.player;
  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  const distance = Math.hypot(dx, dy) || 1;
  const orbitDir = enemy.wobble > Math.PI ? 1 : -1;
  const radial = distance > 240 ? 0.7 : distance < 180 ? -0.5 : 0;
  enemy.vx = (dx / distance) * enemy.speed * radial + (-dy / distance) * enemy.speed * orbitDir;
  enemy.vy = (dy / distance) * enemy.speed * radial + (dx / distance) * enemy.speed * orbitDir;
  enemy.spiralAngle += dt * 2.4;
  enemy.fireT -= dt;
  if (enemy.fireT <= 0) {
    enemy.fireT = 0.55;
    fireBolt(state, enemy, enemy.spiralAngle, 190);
    fireBolt(state, enemy, enemy.spiralAngle + Math.PI, 190);
  }
  enemy.phaseT -= dt;
  if (enemy.phaseT <= 0) {
    enemy.phaseT = state.rng.range(5, 7);
    const burst = seekVelocity(enemy, player.x, player.y, 430);
    enemy.vx = burst.vx;
    enemy.vy = burst.vy;
    emit(state, 'enemyCharge');
  }
}

function updateBell(state, enemy, dt) {
  const fraction = enemy.hp / enemy.maxHp;
  const enraged = fraction < 0.3;
  const move = seekVelocity(enemy, state.player.x, state.player.y, enemy.speed * (enraged ? 1.7 : 1));
  enemy.vx = move.vx;
  enemy.vy = move.vy;
  enemy.fireT -= dt;
  if (enemy.fireT <= 0) {
    enemy.fireT = enraged ? 2.2 : 3.2;
    const bolts = enraged ? 18 : 14;
    for (let i = 0; i < bolts; i += 1) {
      fireBolt(state, enemy, (i / bolts) * Math.PI * 2 + state.rng.range(0, 0.2), 185);
    }
    const aim = Math.atan2(state.player.y - enemy.y, state.player.x - enemy.x);
    fireBolt(state, enemy, aim - 0.16, 250);
    fireBolt(state, enemy, aim, 250);
    fireBolt(state, enemy, aim + 0.16, 250);
    emit(state, 'enemyShoot');
  }
  enemy.summonT -= dt;
  if (enemy.summonT <= 0) {
    enemy.summonT = enraged ? 6 : 8;
    const adds = state.enemies.filter((e) => !e.boss).length;
    if (adds < 7) queuePortal(state, enraged ? 'dasher' : 'splitter', enemy.x, enemy.y + 80, 1.1);
  }
}

const BEHAVIOURS = {
  drifter: updateDrifter,
  mini: updateDrifter,
  splitter: updateDrifter,
  spitter: updateSpitter,
  dasher: updateDasher,
  mender: updateMender,
  bulwark: updateBulwark,
  titan: updateTitan,
  eel: updateEel,
  bell: updateBell,
};

export function updateEnemies(state, dt) {
  for (const enemy of state.enemies) {
    enemy.bornT += dt;
    enemy.flashT = Math.max(0, enemy.flashT - dt);
    const behaviour = BEHAVIOURS[enemy.type];
    if (behaviour) behaviour(state, enemy, dt);
    enemy.x += enemy.vx * dt;
    enemy.y += enemy.vy * dt;
    clampToArena(enemy);
  }
  // Gentle separation so a swarm reads as individuals, not one blob.
  const list = state.enemies;
  for (let i = 0; i < list.length; i += 1) {
    for (let j = i + 1; j < list.length; j += 1) {
      const a = list[i];
      const b = list[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const minGap = a.radius + b.radius;
      const gapSq = dx * dx + dy * dy;
      if (gapSq > 0.01 && gapSq < minGap * minGap) {
        const gap = Math.sqrt(gapSq);
        const push = ((minGap - gap) / gap) * 0.5;
        a.x -= dx * push * 0.5;
        a.y -= dy * push * 0.5;
        b.x += dx * push * 0.5;
        b.y += dy * push * 0.5;
      }
    }
  }
}

export function updateBullets(state, dt) {
  for (let i = state.bullets.length - 1; i >= 0; i -= 1) {
    const bullet = state.bullets[i];
    bullet.life -= dt;
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
    let bouncedNow = false;
    if (bullet.x < ARENA.left + bullet.radius && bullet.vx < 0) {
      bullet.x = ARENA.left + bullet.radius;
      bullet.vx = -bullet.vx;
      bouncedNow = true;
    } else if (bullet.x > ARENA.right - bullet.radius && bullet.vx > 0) {
      bullet.x = ARENA.right - bullet.radius;
      bullet.vx = -bullet.vx;
      bouncedNow = true;
    }
    if (bullet.y < ARENA.top + bullet.radius && bullet.vy < 0) {
      bullet.y = ARENA.top + bullet.radius;
      bullet.vy = -bullet.vy;
      bouncedNow = true;
    } else if (bullet.y > ARENA.bottom - bullet.radius && bullet.vy > 0) {
      bullet.y = ARENA.bottom - bullet.radius;
      bullet.vy = -bullet.vy;
      bouncedNow = true;
    }
    if (bouncedNow) {
      if (bullet.ricochets > 0) {
        bullet.ricochets -= 1;
        bullet.bounced = true;
        bullet.life = Math.max(bullet.life, 0.5);
        addParticles(state, bullet.x, bullet.y, 3, '#ffe29a', 70, 3, 0.2);
        emit(state, 'ricochet');
      } else {
        bullet.life = 0;
      }
    }
    if (bullet.life <= 0) state.bullets.splice(i, 1);
  }
}

export function updateBolts(state, dt) {
  for (let i = state.bolts.length - 1; i >= 0; i -= 1) {
    const bolt = state.bolts[i];
    bolt.life -= dt;
    bolt.x += bolt.vx * dt;
    bolt.y += bolt.vy * dt;
    if (bolt.x < ARENA.left - 20 || bolt.x > ARENA.right + 20 || bolt.y < ARENA.top - 20 || bolt.y > ARENA.bottom + 20) {
      bolt.life = 0;
    }
    if (bolt.life <= 0) state.bolts.splice(i, 1);
  }
}

export function dropPickup(state, kind, x, y) {
  state.pickups.push({ kind, x, y, vx: state.rng.range(-30, 30), vy: state.rng.range(-30, 30), t: 0, life: 12 });
}

export function updatePickups(state, dt) {
  const player = state.player;
  for (let i = state.pickups.length - 1; i >= 0; i -= 1) {
    const pickup = state.pickups[i];
    pickup.t += dt;
    pickup.life -= dt;
    const dx = player.x - pickup.x;
    const dy = player.y - pickup.y;
    const distance = Math.hypot(dx, dy) || 1;
    if (!player.dead && distance < state.build.magnetRadius) {
      const pull = 340;
      pickup.vx = (dx / distance) * pull;
      pickup.vy = (dy / distance) * pull;
    } else {
      pickup.vx *= 0.92;
      pickup.vy *= 0.92;
    }
    pickup.x += pickup.vx * dt;
    pickup.y += pickup.vy * dt;
    if (!player.dead && distance < player.radius + 13) {
      collectPickup(state, pickup);
      state.pickups.splice(i, 1);
    } else if (pickup.life <= 0) {
      state.pickups.splice(i, 1);
    }
  }
}

function collectPickup(state, pickup) {
  const stats = state.stats;
  if (pickup.kind === 'pearl') {
    stats.pearls += 1;
    addScore(state, 50, pickup.x, pickup.y);
    emit(state, 'pickup');
  } else if (pickup.kind === 'heart') {
    state.player.hearts = Math.min(state.player.maxHearts, state.player.hearts + 1);
    addFloater(state, pickup.x, pickup.y - 14, '+1 HEART', '#ff8fab', 16);
    emit(state, 'heartPickup');
  } else if (pickup.kind === 'orb') {
    gainOverdrive(state, 16);
    addFloater(state, pickup.x, pickup.y - 14, 'OVERDRIVE +', '#7bf1ff', 14);
    emit(state, 'pickup');
  }
  addParticles(state, pickup.x, pickup.y, 7, '#fff6e5', 80, 3.5, 0.35);
}

export function addScore(state, base, x, y) {
  const stats = state.stats;
  const gained = base * stats.multiplier;
  stats.score += gained;
  if (x !== undefined) addFloater(state, x, y - 10, `+${gained}`, '#fff6e5', base >= 300 ? 19 : 14);
  if (stats.score >= stats.nextExtraLifeAt) {
    stats.nextExtraLifeAt += PLAYER.extraLifeEvery;
    if (state.player.hearts < state.player.maxHearts) {
      state.player.hearts += 1;
      addFloater(state, state.player.x, state.player.y - 34, 'EXTRA LIFE!', '#95d5b2', 20);
      emit(state, 'extraLife');
    }
  }
  return gained;
}

export function gainOverdrive(state, amount) {
  const stats = state.stats;
  const before = stats.overdrive;
  stats.overdrive = Math.min(OVERDRIVE.max, stats.overdrive + amount * state.build.overdriveMul);
  if (before < OVERDRIVE.max && stats.overdrive >= OVERDRIVE.max) emit(state, 'overdriveReady');
}

export function updateCombo(state, dt) {
  const stats = state.stats;
  if (stats.comboCount > 0) {
    stats.comboT -= dt;
    if (stats.comboT <= 0) {
      stats.comboCount = 0;
      stats.multiplier = 1;
    }
  }
}

export function registerKillCombo(state, bankKill, pointBlank) {
  const stats = state.stats;
  stats.comboCount += 1 + (bankKill ? COMBO.bankKillBonus : 0) + (pointBlank ? COMBO.pointBlankBonus : 0);
  stats.comboT = COMBO.windowSeconds;
  stats.multiplier = Math.min(COMBO.maxMultiplier, 1 + Math.floor(stats.comboCount / COMBO.killsPerStep));
  stats.maxMultiplier = Math.max(stats.maxMultiplier, stats.multiplier);
}

export function updateParticles(state, dt) {
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const particle = state.particles[i];
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vx *= 0.94;
    particle.vy = particle.vy * 0.94 - (particle.bubble ? 26 * dt : 0);
    if (particle.life <= 0) state.particles.splice(i, 1);
  }
}

export function updateFloaters(state, dt) {
  for (let i = state.floaters.length - 1; i >= 0; i -= 1) {
    const floater = state.floaters[i];
    floater.t += dt;
    floater.y -= 34 * dt;
    if (floater.t >= floater.life) state.floaters.splice(i, 1);
  }
}

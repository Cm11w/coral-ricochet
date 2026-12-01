// Combat: who hurts whom, and what it pays. The scoring heart of Coral
// Ricochet is risk: bank-shot kills (a pearl that bounced off a wall first)
// and point-blank kills feed the combo multiplier faster than safe kills,
// and grazing enemy bolts or dashing through pests charges the overdrive.

import { COMBO, OVERDRIVE } from './config.js';
import {
  addFloater,
  addParticles,
  addScore,
  dropPickup,
  emit,
  gainOverdrive,
  registerKillCombo,
  spawnEnemy,
} from './entities.js';

function angleGap(a, b) {
  let gap = a - b;
  while (gap > Math.PI) gap -= Math.PI * 2;
  while (gap < -Math.PI) gap += Math.PI * 2;
  return Math.abs(gap);
}

function shieldBlocks(enemy, bullet) {
  if (enemy.type !== 'bulwark') return false;
  const fromAngle = Math.atan2(bullet.y - enemy.y, bullet.x - enemy.x);
  return angleGap(fromAngle, enemy.facing) < 1.15;
}

function killEnemy(state, enemy, bullet) {
  const stats = state.stats;
  const player = state.player;
  stats.kills += 1;
  const bankKill = Boolean(bullet && bullet.bounced);
  const distance = Math.hypot(enemy.x - player.x, enemy.y - player.y);
  const pointBlank = distance < COMBO.pointBlankRange;
  if (bankKill) {
    stats.bankKills += 1;
    addFloater(state, enemy.x, enemy.y - enemy.radius - 16, 'BANK SHOT!', '#ffe29a', 17);
  }
  if (pointBlank) {
    stats.pointBlankKills += 1;
    addFloater(state, enemy.x, enemy.y - enemy.radius - 32, 'POINT BLANK!', '#ff8fab', 15);
  }
  registerKillCombo(state, bankKill, pointBlank);
  gainOverdrive(state, OVERDRIVE.perKill);
  addScore(state, enemy.score, enemy.x, enemy.y);
  addParticles(state, enemy.x, enemy.y, enemy.boss ? 46 : 14, enemy.color, enemy.boss ? 240 : 150, enemy.boss ? 6 : 4.5, 0.6);
  addParticles(state, enemy.x, enemy.y, 8, '#fff6e5', 110, 3, 0.4);

  if (enemy.type === 'splitter') {
    for (let i = 0; i < 3; i += 1) {
      const angle = (i / 3) * Math.PI * 2 + state.rng.range(0, 0.6);
      spawnEnemy(state, 'mini', enemy.x + Math.cos(angle) * 16, enemy.y + Math.sin(angle) * 16, 1);
    }
  }
  if (state.rng.chance(0.38)) dropPickup(state, 'pearl', enemy.x, enemy.y);
  if (state.rng.chance(0.09)) dropPickup(state, 'orb', enemy.x, enemy.y);
  if (player.hearts < player.maxHearts && state.rng.chance(0.035)) dropPickup(state, 'heart', enemy.x, enemy.y);

  if (enemy.boss) {
    state.shake = Math.min(14, state.shake + 10);
    state.hitStopT = 0.09;
    emit(state, 'bigDown');
    addFloater(state, enemy.x, enemy.y, `${enemy.name.toUpperCase()} DOWN!`, '#ffd166', 24);
  } else {
    if (enemy.score >= 300) state.hitStopT = Math.max(state.hitStopT, 0.035);
    emit(state, 'enemyDown');
  }
}

export function damageEnemy(state, enemy, amount, bullet) {
  enemy.hp -= amount;
  enemy.flashT = 0.09;
  if (enemy.hp <= 0) {
    killEnemy(state, enemy, bullet);
    return true;
  }
  emit(state, 'enemyHit');
  return false;
}

export function hurtPlayer(state, sourceName) {
  const player = state.player;
  if (player.dead || player.invulnerableT > 0 || player.dashT > 0) return false;
  if (player.shield > 0) {
    player.shield -= 1;
    player.invulnerableT = 1.0;
    addParticles(state, player.x, player.y, 16, '#7bf1ff', 160, 4, 0.4);
    addFloater(state, player.x, player.y - 30, 'SHIELD BLOCK!', '#7bf1ff', 16);
    emit(state, 'shieldBlock');
    return true;
  }
  player.hearts -= 1;
  player.hurtFlashT = 0.35;
  player.invulnerableT = 1.3;
  state.shake = Math.min(12, state.shake + 7);
  state.stats.comboCount = 0;
  state.stats.multiplier = 1;
  addParticles(state, player.x, player.y, 20, '#ff5964', 180, 5, 0.5);
  addFloater(state, player.x, player.y - 32, sourceName ? `HIT BY ${sourceName.toUpperCase()}` : 'HIT!', '#ff5964', 15);
  emit(state, 'playerHurt');
  if (player.hearts <= 0) {
    player.dead = true;
    state.stats.causeOfDeath = sourceName || 'the reef swarm';
    state.slowmoT = 0.7;
    addParticles(state, player.x, player.y, 60, '#fff6e5', 260, 6, 0.9);
    emit(state, 'playerDown');
  }
  return true;
}

export function resolveBulletHits(state) {
  for (let i = state.bullets.length - 1; i >= 0; i -= 1) {
    const bullet = state.bullets[i];
    let consumed = false;
    for (let j = state.enemies.length - 1; j >= 0; j -= 1) {
      const enemy = state.enemies[j];
      const dx = enemy.x - bullet.x;
      const dy = enemy.y - bullet.y;
      const reach = enemy.radius + bullet.radius;
      if (dx * dx + dy * dy > reach * reach) continue;
      if (shieldBlocks(enemy, bullet)) {
        addParticles(state, bullet.x, bullet.y, 5, '#bfefff', 90, 3, 0.2);
        addFloater(state, enemy.x, enemy.y - enemy.radius - 10, 'BLOCKED — BANK IT!', '#bfefff', 13);
        emit(state, 'shieldBlock');
        consumed = true;
        break;
      }
      state.stats.shotsHit += 1;
      if (!enemy.boss) {
        enemy.x += bullet.vx * 0.012;
        enemy.y += bullet.vy * 0.012;
      }
      const died = damageEnemy(state, enemy, bullet.damage, bullet);
      if (died) state.enemies.splice(j, 1);
      consumed = true;
      break;
    }
    if (consumed) state.bullets.splice(i, 1);
  }
}

export function resolvePlayerHits(state) {
  const player = state.player;
  if (player.dead) return;

  for (let i = state.bolts.length - 1; i >= 0; i -= 1) {
    const bolt = state.bolts[i];
    const distance = Math.hypot(bolt.x - player.x, bolt.y - player.y);
    if (distance < player.radius + bolt.radius) {
      if (hurtPlayer(state, bolt.sourceName)) {
        state.bolts.splice(i, 1);
        if (player.dead) return;
      }
    } else if (!bolt.grazed && distance < player.radius + OVERDRIVE.grazeRange && player.dashT <= 0) {
      bolt.grazed = true;
      gainOverdrive(state, OVERDRIVE.perGraze);
      addFloater(state, player.x, player.y - 24, 'GRAZE +', '#7bf1ff', 12);
    }
  }

  for (let j = state.enemies.length - 1; j >= 0; j -= 1) {
    const enemy = state.enemies[j];
    const distance = Math.hypot(enemy.x - player.x, enemy.y - player.y);
    if (player.dashT > 0) {
      if (distance < enemy.radius + player.radius + 12 && enemy.dashCountedId !== player.dashId) {
        enemy.dashCountedId = player.dashId;
        gainOverdrive(state, OVERDRIVE.perDashThrough);
        addFloater(state, enemy.x, enemy.y - enemy.radius - 8, 'DASH THROUGH +', '#7bf1ff', 13);
      }
      continue;
    }
    if (distance < enemy.radius + player.radius - 2) {
      const wasInvulnerable = player.invulnerableT > 0;
      if (hurtPlayer(state, enemy.name)) {
        if (!enemy.boss) {
          state.enemies.splice(j, 1);
          addParticles(state, enemy.x, enemy.y, 12, enemy.color, 130, 4, 0.4);
        } else {
          damageEnemy(state, enemy, 2, null);
        }
        if (player.dead) return;
      } else if (!wasInvulnerable) {
        enemy.x += (enemy.x - player.x) * 0.2;
        enemy.y += (enemy.y - player.y) * 0.2;
      }
    }
  }
}

export function fireOverdriveNova(state) {
  const stats = state.stats;
  if (stats.overdrive < OVERDRIVE.max || state.player.dead) return false;
  stats.overdrive = 0;
  state.novaT = 0.55;
  state.shake = Math.min(14, state.shake + 8);
  for (const bolt of state.bolts) {
    addParticles(state, bolt.x, bolt.y, 3, '#7bf1ff', 70, 3, 0.3);
  }
  state.bolts.length = 0;
  for (let j = state.enemies.length - 1; j >= 0; j -= 1) {
    const enemy = state.enemies[j];
    addParticles(state, enemy.x, enemy.y, 8, '#7bf1ff', 150, 4, 0.4);
    if (damageEnemy(state, enemy, OVERDRIVE.novaDamage, null)) state.enemies.splice(j, 1);
  }
  addFloater(state, state.player.x, state.player.y - 44, 'OVERDRIVE NOVA!', '#7bf1ff', 22);
  emit(state, 'overdriveNova');
  return true;
}

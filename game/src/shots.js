// Screenshot scenes. Each one plays the real game forward from a fresh
// world with a seeded autopilot (kite the nearest pest, lead the target,
// dash out of bolt lines, spend overdrive into crowds), then keeps the
// richest frame it saw. Nothing is mocked up: the frame is a moment a
// player could genuinely reach, and the same seed stages it again.

import { ARENA, FIELD, STEP } from './config.js';
import { createWorld } from './entities.js';
import { makeRandom } from './random.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_UPGRADE } from './render.js';
import { applyUpgrade, rollUpgradeChoices, startWave } from './waves.js';

const UPGRADE_PREFERENCE = ['extra-ricochet', 'twin-stream', 'heavy-pearls', 'rapid-current', 'reef-shield', 'quick-dash', 'swift-fins', 'overdrive-cell', 'pearl-magnet', 'thick-shell'];

function makeControls() {
  return {
    moveX: 0,
    moveY: 0,
    aimX: FIELD.width / 2,
    aimY: 150,
    firing: false,
    dashQueued: false,
    overdriveQueued: false,
    pauseQueued: false,
    muteQueued: false,
    restartQueued: false,
    confirmQueued: false,
    choiceQueued: 0,
    typedChars: [],
    clickedAt: null,
  };
}

function nearestEnemy(state) {
  const player = state.player;
  let best = null;
  let bestScore = Infinity;
  for (const enemy of state.enemies) {
    const distance = Math.hypot(enemy.x - player.x, enemy.y - player.y);
    const score = distance + enemy.hp * 6 - (enemy.type === 'mender' ? 60 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = enemy;
    }
  }
  return best;
}

function autopilot(state, controls, style) {
  const player = state.player;
  controls.dashQueued = false;
  controls.overdriveQueued = false;
  controls.firing = false;
  if (player.dead) {
    controls.moveX = 0;
    controls.moveY = 0;
    return;
  }
  const target = nearestEnemy(state);
  if (target) {
    const distance = Math.hypot(target.x - player.x, target.y - player.y);
    const lead = Math.min(0.35, distance / 640);
    controls.aimX = target.x + target.vx * lead;
    controls.aimY = target.y + target.vy * lead;
    // The showcase pilot fires in bursts, the way a player pacing shots
    // does, so the wave visibly builds up around the guardian.
    controls.firing = style === 'showcase' ? state.time % 1.25 < 0.6 : style !== 'doomed';
  }

  let moveX = 0;
  let moveY = 0;
  if (style === 'doomed') {
    controls.moveX = 0;
    controls.moveY = 0;
    return;
  }
  if (target) {
    const dx = player.x - target.x;
    const dy = player.y - target.y;
    const distance = Math.hypot(dx, dy) || 1;
    const wanted = 205;
    // A pest one pearl from death gets finished up close: that is where
    // the point-blank bonus lives, and the pilot plays for it.
    const finisher = target.hp <= state.build.damage && distance < 150;
    const radial = finisher ? -1 : distance < wanted ? 1 : distance > wanted + 90 ? -0.55 : 0;
    const orbit = Math.sin(state.time * 0.6) > 0 ? 0.65 : -0.65;
    moveX = (dx / distance) * radial + (-dy / distance) * orbit;
    moveY = (dy / distance) * radial + (dx / distance) * orbit;
  }
  // Sidestep bolts on a collision line; dash when one is about to land.
  for (const bolt of state.bolts) {
    const dx = player.x - bolt.x;
    const dy = player.y - bolt.y;
    const distance = Math.hypot(dx, dy);
    if (distance > 130) continue;
    const closing = (bolt.vx * dx + bolt.vy * dy) / (distance || 1);
    if (closing <= 0) continue;
    const side = bolt.vx * dy - bolt.vy * dx > 0 ? 1 : -1;
    moveX += (-bolt.vy / 235) * side * 1.6;
    moveY += (bolt.vx / 235) * side * 1.6;
    if (distance < 58 && player.dashCooldownT <= 0) controls.dashQueued = true;
  }
  // Drift toward the nearest pearl when nothing is close.
  if (!target || Math.hypot(target.x - player.x, target.y - player.y) > 240) {
    let pearl = null;
    let pearlDistance = Infinity;
    for (const pickup of state.pickups) {
      const distance = Math.hypot(pickup.x - player.x, pickup.y - player.y);
      if (distance < pearlDistance) {
        pearlDistance = distance;
        pearl = pickup;
      }
    }
    if (pearl) {
      moveX += (pearl.x - player.x) / (pearlDistance || 1);
      moveY += (pearl.y - player.y) / (pearlDistance || 1);
    }
  }
  // Stay off the walls: a cornered guardian has nowhere to dash, and the
  // pilot knows it.
  if (player.x < ARENA.left + 115) moveX += 1.1;
  if (player.x > ARENA.right - 115) moveX -= 1.1;
  if (player.y < ARENA.top + 100) moveY += 1.1;
  if (player.y > ARENA.bottom - 100) moveY -= 1.1;
  const length = Math.hypot(moveX, moveY);
  if (length > 0.2) {
    controls.moveX = moveX / length;
    controls.moveY = moveY / length;
  } else {
    controls.moveX = 0;
    controls.moveY = 0;
  }
  if (state.stats.overdrive >= 100 && state.enemies.length >= 5) controls.overdriveQueued = true;
}

function snapshot(state, beams) {
  const copy = JSON.parse(JSON.stringify(state));
  copy.rng = makeRandom(1);
  copy.events = [];
  return { state: copy, beams: beams.map((beam) => ({ ...beam })) };
}

function frameRichness(state) {
  const boss = state.enemies.find((enemy) => enemy.boss);
  // A cover frame lives or dies by how much of the game is visible at once:
  // pests on screen dominate, then incoming fire, then the combo readout.
  let score = state.bolts.length * 2.2 + state.bullets.length * 0.7 + state.particles.length / 10;
  for (const enemy of state.enemies) score += enemy.type === 'mini' ? 3 : 9;
  score += state.stats.multiplier * 4 + state.pickups.length * 2.5 + state.portals.length * 3;
  // Variety and spread: a frame showing four pest types across the whole
  // arena tells the game's story better than a cluster in one corner.
  const types = new Set(state.enemies.map((enemy) => enemy.type));
  score += types.size * 4;
  if (state.enemies.length > 1) {
    let spread = 0;
    for (let i = 0; i < state.enemies.length; i += 1) {
      for (let j = i + 1; j < state.enemies.length; j += 1) {
        spread += Math.hypot(state.enemies[i].x - state.enemies[j].x, state.enemies[i].y - state.enemies[j].y);
      }
    }
    score += Math.min(16, spread / (state.enemies.length * 55));
  }
  // The guardian belongs in the middle of the action, not pinned to a wall,
  // and a boss caught mid-flash reads as a white blob, so both cost points.
  const player = state.player;
  const central = player.x > 220 && player.x < 740 && player.y > 190 && player.y < 420;
  const cornered = player.x < 130 || player.x > 830 || player.y < 165 || player.y > 435;
  score += central ? 14 : cornered ? -16 : 0;
  // The cover shows the guardian winning: a frame caught mid-hurt, with
  // the combo reset and pests piled on the shell, argues the opposite.
  if (player.hurtFlashT > 0.02) score -= 26;
  if (state.stats.multiplier >= 3) score += 9;
  for (const enemy of state.enemies) {
    const gap = Math.hypot(enemy.x - player.x, enemy.y - player.y);
    if (gap < enemy.radius + player.radius + 6) score -= 10;
    else if (gap < 78) score -= 4;
  }
  // A wall of overlapping score text reads as clutter at contact-sheet size.
  if (state.floaters.length > 4) score -= (state.floaters.length - 4) * 3;
  if (boss) {
    score += (1 - boss.hp / boss.maxHp) * 40 + 8;
    if (boss.flashT > 0) score -= 34;
  }
  // Showcase the signature mechanics when they happen to be on screen:
  // a shielded bulwark, a telegraphing dasher, a mender mid-heal.
  if (state.enemies.some((enemy) => enemy.type === 'bulwark')) score += 7;
  if (state.enemies.some((enemy) => enemy.type === 'dasher' && enemy.phase === 'telegraph')) score += 5;
  if (state.enemies.some((enemy) => enemy.type === 'mender')) score += 3;
  if (state.player.dashT > 0) score += 5;
  if (state.novaT > 0) score += 6;
  return score;
}

function pickUpgrade(state, choices) {
  for (const id of UPGRADE_PREFERENCE) {
    const found = choices.find((choice) => choice.id === id);
    if (found) return found;
  }
  return choices[0];
}

function simulate(seed, stepWorld, plan) {
  const state = createWorld(makeRandom(seed));
  startWave(state, 1);
  const controls = makeControls();
  const beams = [];
  let bestFrame = null;
  let bestScore = -Infinity;
  let waveTime = 0;
  let lastWave = 1;
  const maxSteps = Math.floor(420 / STEP);
  for (let step = 0; step < maxSteps; step += 1) {
    const wave = state.director ? state.director.wave : 1;
    if (wave !== lastWave) {
      lastWave = wave;
      waveTime = 0;
    }
    waveTime += STEP;
    const style = plan.styleFor(state, wave, waveTime);
    autopilot(state, controls, style);
    const cleared = stepWorld(state, controls, STEP);
    for (const event of state.events) {
      if (event.kind === 'mend') beams.push({ x: event.x, y: event.y, x2: event.x2, y2: event.y2, t: 0.35 });
    }
    state.events.length = 0;
    for (let i = beams.length - 1; i >= 0; i -= 1) {
      beams[i].t -= STEP;
      if (beams[i].t <= 0) beams.splice(i, 1);
    }
    if (plan.captureAt(state, wave, waveTime)) {
      const richness = frameRichness(state);
      if (richness > bestScore) {
        bestScore = richness;
        bestFrame = snapshot(state, beams);
      }
    }
    if (plan.done(state, wave, waveTime, bestFrame)) break;
    if (cleared && !state.player.dead) {
      const choices = rollUpgradeChoices(state);
      if (plan.stopAtUpgrade(state, wave)) {
        return { state, screen: SCREEN_UPGRADE, choices, beams, bestFrame };
      }
      if (choices.length > 0) applyUpgrade(state, pickUpgrade(state, choices));
      startWave(state, wave + 1);
    }
    if (state.player.dead && plan.stopAtDeath) break;
  }
  return { state, screen: SCREEN_PLAY, choices: [], beams, bestFrame };
}

const DEFAULT_TABLE = [
  { name: 'ACE', score: 12000, wave: 7 },
  { name: 'MOL', score: 8000, wave: 5 },
  { name: 'TID', score: 5000, wave: 4 },
  { name: 'REX', score: 2500, wave: 3 },
  { name: 'PIP', score: 1000, wave: 2 },
];

export function stageShot(name, seed, stepWorld, storage) {
  const base = {
    choices: [],
    scores: [...DEFAULT_TABLE],
    best: 12000,
    initials: '',
    enteringInitials: false,
    newEntryIndex: -1,
    beams: [],
    aimHint: null,
  };

  if (name === 'upgrade') {
    const result = simulate(seed, stepWorld, {
      styleFor: () => 'skilled',
      captureAt: () => false,
      done: () => false,
      stopAtUpgrade: (state, wave) => wave >= 4,
      stopAtDeath: true,
    });
    return {
      ...base,
      state: result.state,
      screen: SCREEN_UPGRADE,
      choices: result.choices,
      beams: result.beams,
      best: Math.max(base.best, result.state.stats.score),
      aimHint: { x: 480, y: 300 },
    };
  }

  if (name === 'boss') {
    const result = simulate(seed, stepWorld, {
      styleFor: () => 'skilled',
      captureAt: (state, wave) => wave === 4 && state.enemies.some((enemy) => enemy.boss && enemy.hp / enemy.maxHp <= 0.85),
      done: (state, wave, waveTime, bestFrame) => wave > 4 || (wave === 4 && waveTime > 26 && bestFrame !== null),
      stopAtUpgrade: () => false,
      stopAtDeath: true,
    });
    const frame = result.bestFrame || snapshot(result.state, result.beams);
    return { ...base, state: frame.state, screen: SCREEN_PLAY, beams: frame.beams, best: Math.max(base.best, frame.state.stats.score) };
  }

  if (name === 'gameover') {
    const result = simulate(seed, stepWorld, {
      styleFor: (state, wave) => (wave >= 6 ? 'doomed' : 'skilled'),
      captureAt: () => false,
      done: (state) => state.player.dead,
      stopAtUpgrade: () => false,
      stopAtDeath: true,
    });
    const state = result.state;
    // Let the death settle the way it does in play: the slow-motion beat
    // passes, hit floaters fade, and the screen the player reads is calm.
    const idle = makeControls();
    for (let i = 0; i < Math.floor(1.7 / STEP); i += 1) stepWorld(state, idle, STEP);
    state.events.length = 0;
    const entry = { name: 'FIN', score: state.stats.score, wave: state.director ? state.director.wave : 1 };
    const scores = [...DEFAULT_TABLE, entry].sort((a, b) => b.score - a.score).slice(0, 5);
    return {
      ...base,
      state,
      screen: SCREEN_OVER,
      scores,
      best: Math.max(base.best, state.stats.score),
      initials: 'FIN',
      enteringInitials: false,
      newEntryIndex: scores.indexOf(entry),
      beams: result.beams,
    };
  }

  // Default: the cover action frame, mid wave five.
  const result = simulate(seed, stepWorld, {
    styleFor: (state, wave) => (wave >= 5 ? 'showcase' : 'skilled'),
    captureAt: (state, wave, waveTime) => {
      if (wave < 5 || wave > 10 || waveTime <= 2.5) return false;
      const fullSize = state.enemies.filter((enemy) => enemy.type !== 'mini').length;
      const types = new Set(state.enemies.map((enemy) => enemy.type)).size;
      return state.enemies.length >= 5 && fullSize >= 4 && types >= 3;
    },
    done: (state, wave, waveTime, bestFrame) => wave > 10 || (wave === 10 && waveTime > 10 && bestFrame !== null),
    stopAtUpgrade: () => false,
    stopAtDeath: true,
  });
  const frame = result.bestFrame || snapshot(result.state, result.beams);
  return { ...base, state: frame.state, screen: SCREEN_PLAY, beams: frame.beams, best: Math.max(base.best, frame.state.stats.score) };
}

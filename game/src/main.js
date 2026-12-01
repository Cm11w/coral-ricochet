// Coral Ricochet entry point: the fixed-step loop, the screen state machine
// (title, play, upgrade, pause, game over), the local legends table, and the
// bridge from world events to sound. Screenshot scenes (?shot=...) reuse the
// same step function through shots.js, so a screenshot is the game itself.

import { createAudio } from './audio.js';
import { fireOverdriveNova, resolveBulletHits, resolvePlayerHits } from './combat.js';
import { FIELD, STORAGE_KEY, STEP, VIEW } from './config.js';
import {
  createWorld,
  updateBolts,
  updateBullets,
  updateCombo,
  updateEnemies,
  updateFloaters,
  updateParticles,
  updatePickups,
  updatePlayer,
  updatePortals,
} from './entities.js';
import { createInput } from './input.js';
import { makeRandom, seedFromQuery } from './random.js';
import { render, SCREEN_OVER, SCREEN_PAUSE, SCREEN_PLAY, SCREEN_TITLE, SCREEN_UPGRADE } from './render.js';
import { stageShot } from './shots.js';
import { applyUpgrade, rollUpgradeChoices, startWave, updateDirector } from './waves.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const input = createInput(canvas, FIELD.width, FIELD.height);
const audio = createAudio();
const fx = { beams: [] };

const DEFAULT_SCORES = [
  { name: 'ACE', score: 12000, wave: 7 },
  { name: 'MOL', score: 8000, wave: 5 },
  { name: 'TID', score: 5000, wave: 4 },
  { name: 'REX', score: 2500, wave: 3 },
  { name: 'PIP', score: 1000, wave: 2 },
];

function loadScores() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [...DEFAULT_SCORES];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_SCORES];
    return parsed
      .filter((entry) => entry && typeof entry.score === 'number')
      .map((entry) => ({ name: String(entry.name || 'YOU').slice(0, 3), score: entry.score, wave: entry.wave || 1 }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);
  } catch {
    return [...DEFAULT_SCORES];
  }
}

function saveScores(scores) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(scores));
  } catch {
    // Storage can be unavailable in sandboxed frames; the table still
    // works for this session, it just does not persist.
  }
}

let scores = loadScores();
let best = scores.length > 0 ? scores[0].score : 0;
let state = createWorld(makeRandom(Date.now() % 2147483647));
let screen = SCREEN_TITLE;
let choices = [];
let initials = '';
let enteringInitials = false;
let newEntryIndex = -1;
let deathT = 0;
let overAnnounced = false;

function announce(text) {
  if (statusLine) statusLine.textContent = text;
}

function startRun(seed) {
  state = createWorld(makeRandom(seed));
  choices = [];
  initials = '';
  enteringInitials = false;
  newEntryIndex = -1;
  deathT = 0;
  overAnnounced = false;
  fx.beams.length = 0;
  startWave(state, 1);
  screen = SCREEN_PLAY;
  announce('Wave 1. Defend the reef.');
}

function drainEvents() {
  for (const event of state.events) {
    if (event.kind === 'mend') {
      fx.beams.push({ x: event.x, y: event.y, x2: event.x2, y2: event.y2, t: 0.35 });
    } else if (event.kind === 'shoot') audio.shoot();
    else if (event.kind === 'ricochet') audio.ricochet();
    else if (event.kind === 'enemyHit') audio.enemyHit();
    else if (event.kind === 'enemyDown') audio.enemyDown();
    else if (event.kind === 'bigDown') audio.bigDown();
    else if (event.kind === 'playerHurt') audio.playerHurt();
    else if (event.kind === 'dash') audio.dash();
    else if (event.kind === 'pickup') audio.pickup();
    else if (event.kind === 'heartPickup') audio.heartPickup();
    else if (event.kind === 'shieldBlock') audio.shieldBlock();
    else if (event.kind === 'overdriveReady') audio.overdriveReady();
    else if (event.kind === 'overdriveNova') audio.overdriveNova();
    else if (event.kind === 'bossAlarm' || event.kind === 'bossWave') audio.bossAlarm();
    else if (event.kind === 'upgradePick') audio.upgradePick();
    else if (event.kind === 'extraLife') audio.extraLife();
    else if (event.kind === 'playerDown') audio.gameOver();
  }
  state.events.length = 0;
}

export function stepWorld(world, controls, dt) {
  if (world.hitStopT > 0) {
    world.hitStopT -= dt;
    updateFloaters(world, dt);
    return false;
  }
  let step = dt;
  if (world.slowmoT > 0) {
    world.slowmoT -= dt;
    step = dt * 0.35;
  }
  world.time += step;
  world.shake = Math.max(0, world.shake - step * 26);
  world.novaT = Math.max(0, world.novaT - step);
  if (controls.overdriveQueued) fireOverdriveNova(world);
  updatePlayer(world, controls, step);
  const cleared = updateDirector(world, step);
  updatePortals(world, step);
  updateEnemies(world, step);
  updateBullets(world, step);
  updateBolts(world, step);
  resolveBulletHits(world);
  resolvePlayerHits(world);
  updatePickups(world, step);
  updateCombo(world, step);
  updateParticles(world, step);
  updateFloaters(world, step);
  if (!world.player.dead) world.stats.timeAlive += step;
  return cleared;
}

function hoveredCardIndex() {
  const cardWidth = 252;
  const gap = 22;
  const startX = FIELD.width / 2 - (cardWidth * 3 + gap * 2) / 2;
  for (let i = 0; i < choices.length; i += 1) {
    const x = startX + i * (cardWidth + gap);
    if (input.aimX >= x && input.aimX <= x + cardWidth && input.aimY >= 212 && input.aimY <= 402) return i;
  }
  return -1;
}

function takeUpgrade(index) {
  const choice = choices[index];
  if (!choice) return;
  applyUpgrade(state, choice);
  const nextWave = (state.director ? state.director.wave : 1) + 1;
  choices = [];
  startWave(state, nextWave);
  screen = SCREEN_PLAY;
  announce(`Wave ${nextWave}.`);
}

function finishRun() {
  screen = SCREEN_OVER;
  const score = state.stats.score;
  best = Math.max(best, score);
  const qualifies = score > 0 && (scores.length < 5 || score > scores[scores.length - 1].score);
  enteringInitials = qualifies;
  initials = '';
  newEntryIndex = -1;
  announce(`Game over. Final score ${score}.`);
}

function saveInitials() {
  const name = (initials || 'YOU').padEnd(3, '·').slice(0, 3);
  const entry = { name, score: state.stats.score, wave: state.director ? state.director.wave : 1 };
  scores = [...scores, entry].sort((a, b) => b.score - a.score).slice(0, 5);
  newEntryIndex = scores.indexOf(entry);
  best = scores.length > 0 ? scores[0].score : best;
  saveScores(scores);
  enteringInitials = false;
}

function handleScreenInput() {
  if (input.muteQueued) {
    const muted = audio.toggleMute();
    announce(muted ? 'Sound off.' : 'Sound on.');
  }
  if (screen === SCREEN_TITLE) {
    if (input.confirmQueued || input.clickedAt) {
      audio.unlock();
      startRun((Date.now() % 2147483647) || 1);
    }
  } else if (screen === SCREEN_PLAY) {
    if (input.pauseQueued) screen = SCREEN_PAUSE;
  } else if (screen === SCREEN_PAUSE) {
    if (input.pauseQueued || input.confirmQueued) screen = SCREEN_PLAY;
    else if (input.restartQueued) startRun((Date.now() % 2147483647) || 1);
  } else if (screen === SCREEN_UPGRADE) {
    if (input.choiceQueued >= 1 && input.choiceQueued <= choices.length) {
      takeUpgrade(input.choiceQueued - 1);
    } else if (input.clickedAt) {
      const index = hoveredCardIndex();
      if (index >= 0) takeUpgrade(index);
    }
  } else if (screen === SCREEN_OVER) {
    if (enteringInitials) {
      for (const ch of input.typedChars) {
        if (ch === '\b') initials = initials.slice(0, -1);
        else if (initials.length < 3) initials += ch;
      }
      if (input.confirmQueued && initials.length > 0) saveInitials();
      else if (initials.length === 3 && input.confirmQueued) saveInitials();
    } else if (input.restartQueued || input.confirmQueued || input.clickedAt) {
      audio.unlock();
      startRun((Date.now() % 2147483647) || 1);
    }
  }
}

function update(dt) {
  input.poll();
  handleScreenInput();
  if (screen === SCREEN_PLAY) {
    const cleared = stepWorld(state, input, dt);
    if (state.player.dead) {
      deathT += dt;
      if (deathT > 1.4 && !overAnnounced) {
        overAnnounced = true;
        finishRun();
      }
    } else if (cleared) {
      choices = rollUpgradeChoices(state);
      if (choices.length === 0) {
        startWave(state, state.director.wave + 1);
      } else {
        screen = SCREEN_UPGRADE;
        audio.waveClear();
        announce('Wave clear. Choose an upgrade.');
      }
    }
  } else if (screen === SCREEN_TITLE) {
    state.time += dt;
    updateParticles(state, dt);
    updateFloaters(state, dt);
  } else if (screen === SCREEN_UPGRADE || screen === SCREEN_OVER) {
    state.time += dt;
    updateParticles(state, dt);
    updateFloaters(state, dt);
  }
  for (let i = fx.beams.length - 1; i >= 0; i -= 1) {
    fx.beams[i].t -= dt;
    if (fx.beams[i].t <= 0) fx.beams.splice(i, 1);
  }
  drainEvents();
  input.consumeQueues();
}

function draw() {
  render(ctx, state, screen, {
    best,
    choices,
    hoverIndex: screen === SCREEN_UPGRADE ? hoveredCardIndex() : -1,
    scores,
    initials,
    enteringInitials,
    newEntryIndex,
    fx,
  });
}

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
if (shotName) {
  const staged = stageShot(shotName, seedFromQuery(window.location.search), stepWorld, { loadScores, saveScores });
  state = staged.state;
  screen = staged.screen;
  choices = staged.choices;
  scores = staged.scores;
  best = staged.best;
  initials = staged.initials;
  enteringInitials = staged.enteringInitials;
  newEntryIndex = staged.newEntryIndex;
  fx.beams.push(...staged.beams);
  if (staged.aimHint) {
    input.aimX = staged.aimHint.x;
    input.aimY = staged.aimHint.y;
  }
  draw();
  window.__shotReady = true;
} else {
  let last = performance.now();
  let accumulator = 0;
  function frame(now) {
    accumulator += Math.min(0.25, (now - last) / 1000);
    last = now;
    let steps = 0;
    while (accumulator >= STEP && steps < 6) {
      update(STEP);
      accumulator -= STEP;
      steps += 1;
    }
    if (steps === 6) accumulator = 0;
    draw();
    window.requestAnimationFrame(frame);
  }
  window.requestAnimationFrame(frame);
}

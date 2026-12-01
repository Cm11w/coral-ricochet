// The wave director: twelve hand-built waves that teach one pest at a time
// and then combine them, a boss every fourth wave, and an endless climb
// after wave twelve. Between waves the reef offers three upgrades; taking
// one is the build-crafting half of the game.

import { ARENA } from './config.js';
import { addFloater, emit, queuePortal, spawnBoss } from './entities.js';

const WAVE_TABLE = {
  1: { drifter: 6 },
  2: { drifter: 8, spitter: 2 },
  3: { drifter: 8, splitter: 3, spitter: 2 },
  4: { boss: 'titan', drifter: 6 },
  5: { drifter: 10, dasher: 3, spitter: 3 },
  6: { splitter: 5, bulwark: 2, drifter: 8 },
  7: { dasher: 5, mender: 2, spitter: 4, drifter: 8 },
  8: { boss: 'eel', bossCount: 2, spitter: 4 },
  9: { bulwark: 3, splitter: 6, dasher: 4, mender: 2 },
  10: { drifter: 14, spitter: 6, dasher: 5, bulwark: 2 },
  11: { mender: 3, splitter: 7, dasher: 6, bulwark: 3, spitter: 5 },
  12: { boss: 'bell', drifter: 6, dasher: 3 },
};

export const FINAL_WAVE = 12;

export function waveHpScale(wave) {
  if (wave <= FINAL_WAVE) return 1 + (wave - 1) * 0.04;
  return 1.44 + (wave - FINAL_WAVE) * 0.09;
}

function endlessComposition(state, wave) {
  const over = wave - FINAL_WAVE;
  const table = {
    drifter: 10 + over,
    spitter: 4 + Math.floor(over / 2),
    splitter: 4 + Math.floor(over / 2),
    dasher: 4 + Math.floor(over / 2),
    bulwark: 2 + Math.floor(over / 3),
    mender: 2 + Math.floor(over / 3),
  };
  if (wave % 4 === 0) {
    table.boss = state.rng.pick(['titan', 'eel', 'bell']);
    table.bossCount = table.boss === 'eel' ? 2 : 1;
  }
  return table;
}

function spawnPoint(state) {
  const player = state.player;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const edge = state.rng.int(0, 3);
    let x;
    let y;
    if (edge === 0) {
      x = state.rng.range(ARENA.left + 30, ARENA.right - 30);
      y = ARENA.top + 26;
    } else if (edge === 1) {
      x = state.rng.range(ARENA.left + 30, ARENA.right - 30);
      y = ARENA.bottom - 26;
    } else if (edge === 2) {
      x = ARENA.left + 26;
      y = state.rng.range(ARENA.top + 30, ARENA.bottom - 30);
    } else {
      x = ARENA.right - 26;
      y = state.rng.range(ARENA.top + 30, ARENA.bottom - 30);
    }
    if (Math.hypot(x - player.x, y - player.y) > 190) return { x, y };
  }
  return { x: ARENA.left + 40, y: ARENA.top + 40 };
}

export function startWave(state, wave) {
  const table = WAVE_TABLE[wave] || endlessComposition(state, wave);
  const queue = [];
  for (const [type, count] of Object.entries(table)) {
    if (type === 'boss' || type === 'bossCount') continue;
    for (let i = 0; i < count; i += 1) queue.push(type);
  }
  // Shuffle the queue so a wave mixes its pests instead of arriving in blocks.
  for (let i = queue.length - 1; i > 0; i -= 1) {
    const j = Math.floor(state.rng.next() * (i + 1));
    [queue[i], queue[j]] = [queue[j], queue[i]];
  }
  state.director = {
    wave,
    queue,
    spawnT: 0.6,
    spawnInterval: Math.max(0.5, 1.15 - wave * 0.05),
    bossPending: table.boss ? { kind: table.boss, count: table.bossCount || 1, delay: 1.6 } : null,
    cleared: false,
  };
  if (state.build.shieldMax > 0) state.player.shield = state.build.shieldMax;
  addFloater(state, 480, 210, wave <= FINAL_WAVE ? `WAVE ${wave}` : `WAVE ${wave} — ENDLESS`, '#ffd166', 34);
  emit(state, table.boss ? 'bossWave' : 'waveStart');
}

export function updateDirector(state, dt) {
  const director = state.director;
  if (!director || director.cleared) return false;
  if (director.bossPending) {
    director.bossPending.delay -= dt;
    if (director.bossPending.delay <= 0) {
      const scale = waveHpScale(director.wave);
      for (let i = 0; i < director.bossPending.count; i += 1) {
        const x = director.bossPending.count === 1 ? 480 : 330 + i * 300;
        spawnBoss(state, director.bossPending.kind, x, ARENA.top + 90, scale);
      }
      director.bossPending = null;
    }
  }
  director.spawnT -= dt;
  const aliveCap = 15;
  if (director.queue.length > 0 && director.spawnT <= 0 && state.enemies.length + state.portals.length < aliveCap) {
    director.spawnT = director.spawnInterval;
    const type = director.queue.shift();
    const point = spawnPoint(state);
    queuePortal(state, type, point.x, point.y, waveHpScale(director.wave));
  }
  if (director.queue.length === 0 && !director.bossPending && state.enemies.length === 0 && state.portals.length === 0) {
    director.cleared = true;
    return true;
  }
  return false;
}

export function enemiesRemaining(state) {
  const director = state.director;
  if (!director) return 0;
  return director.queue.length + state.enemies.length + state.portals.length + (director.bossPending ? director.bossPending.count : 0);
}

export const UPGRADE_POOL = [
  {
    id: 'heavy-pearls',
    title: 'HEAVY PEARLS',
    blurb: '+1 damage on every pearl shot.',
    canTake: () => true,
    apply: (state) => {
      state.build.damage += 1;
    },
  },
  {
    id: 'rapid-current',
    title: 'RAPID CURRENT',
    blurb: 'Fire 25% faster.',
    canTake: (state) => state.build.fireInterval > 0.07,
    apply: (state) => {
      state.build.fireInterval *= 0.8;
    },
  },
  {
    id: 'extra-ricochet',
    title: 'EXTRA RICOCHET',
    blurb: 'Pearls bounce one more wall. Bank shots pay combo.',
    canTake: (state) => state.build.ricochets < 4,
    apply: (state) => {
      state.build.ricochets += 1;
    },
  },
  {
    id: 'twin-stream',
    title: 'TWIN STREAM',
    blurb: '+1 pearl per shot, in a tight fan.',
    canTake: (state) => state.build.projectiles < 3,
    apply: (state) => {
      state.build.projectiles += 1;
    },
  },
  {
    id: 'swift-fins',
    title: 'SWIFT FINS',
    blurb: 'Swim 12% faster.',
    canTake: (state) => state.build.speedMul < 1.5,
    apply: (state) => {
      state.build.speedMul *= 1.12;
    },
  },
  {
    id: 'quick-dash',
    title: 'QUICK DASH',
    blurb: 'Dash recharges 28% sooner.',
    canTake: (state) => state.build.dashCooldownMul > 0.45,
    apply: (state) => {
      state.build.dashCooldownMul *= 0.72;
    },
  },
  {
    id: 'pearl-magnet',
    title: 'PEARL MAGNET',
    blurb: 'Pickups drift to you from much farther.',
    canTake: (state) => state.build.magnetRadius < 220,
    apply: (state) => {
      state.build.magnetRadius += 55;
    },
  },
  {
    id: 'reef-shield',
    title: 'REEF SHIELD',
    blurb: 'A shield that blocks one hit, refilled each wave.',
    canTake: (state) => state.build.shieldMax < 2,
    apply: (state) => {
      state.build.shieldMax += 1;
      state.player.shield = state.build.shieldMax;
    },
  },
  {
    id: 'thick-shell',
    title: 'THICK SHELL',
    blurb: '+1 max heart and heal 1 now.',
    canTake: (state) => state.player.maxHearts < 6,
    apply: (state) => {
      state.player.maxHearts += 1;
      state.player.hearts = Math.min(state.player.maxHearts, state.player.hearts + 1);
    },
  },
  {
    id: 'overdrive-cell',
    title: 'OVERDRIVE CELL',
    blurb: 'Overdrive charges 30% faster.',
    canTake: (state) => state.build.overdriveMul < 2.2,
    apply: (state) => {
      state.build.overdriveMul *= 1.3;
    },
  },
];

export function rollUpgradeChoices(state) {
  const available = UPGRADE_POOL.filter((upgrade) => upgrade.canTake(state));
  const choices = [];
  const pool = [...available];
  while (choices.length < 3 && pool.length > 0) {
    const index = Math.floor(state.rng.next() * pool.length);
    choices.push(pool.splice(index, 1)[0]);
  }
  return choices;
}

export function applyUpgrade(state, upgrade) {
  upgrade.apply(state);
  addFloater(state, state.player.x, state.player.y - 40, upgrade.title, '#ffd166', 20);
  emit(state, 'upgradePick');
}

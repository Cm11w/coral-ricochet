// Coral Ricochet: every shared constant in one place. The field is a 960x540
// logical reef arena; the canvas backing store is 1280x720 and render.js
// scales between the two, so gameplay numbers never depend on window size.

export const FIELD = { width: 960, height: 540 };
export const ARENA = { left: 36, right: 924, top: 86, bottom: 504 };
export const STEP = 1 / 60;
export const VIEW = { width: 1280, height: 720 };

export const PLAYER = {
  radius: 14,
  speed: 268,
  startHearts: 3,
  maxHearts: 6,
  invulnerableSeconds: 1.3,
  dashSeconds: 0.16,
  dashSpeed: 780,
  dashCooldownSeconds: 1.6,
  extraLifeEvery: 25000,
};

export const WEAPON = {
  fireInterval: 0.16,
  bulletSpeed: 640,
  bulletRadius: 4.5,
  bulletLifeSeconds: 1.6,
  baseDamage: 1,
  baseRicochets: 1,
  spreadRadians: 0.09,
};

export const COMBO = {
  windowSeconds: 3.2,
  killsPerStep: 6,
  maxMultiplier: 12,
  bankKillBonus: 2,
  pointBlankBonus: 2,
  pointBlankRange: 96,
};

export const OVERDRIVE = {
  max: 100,
  perKill: 3,
  perGraze: 7,
  perDashThrough: 10,
  grazeRange: 30,
  novaDamage: 6,
};

export const ENEMY_TYPES = {
  drifter: { hp: 2, speed: 84, radius: 15, score: 100, color: '#ff7a59', dark: '#8f2f1d', name: 'Drifter Crab' },
  spitter: { hp: 3, speed: 58, radius: 15, score: 150, color: '#b388ff', dark: '#4a2a7a', name: 'Spitter Eel' },
  splitter: { hp: 4, speed: 66, radius: 19, score: 200, color: '#ffd166', dark: '#8a5a12', name: 'Splitter Jelly' },
  mini: { hp: 1, speed: 138, radius: 9, score: 50, color: '#ffe29a', dark: '#8a5a12', name: 'Mini Jelly' },
  bulwark: { hp: 11, speed: 40, radius: 22, score: 400, color: '#4ecdc4', dark: '#14524d', name: 'Bulwark Clam' },
  dasher: { hp: 3, speed: 76, radius: 14, score: 250, color: '#ff5d8f', dark: '#7a1f3d', name: 'Dasher Shark' },
  mender: { hp: 3, speed: 62, radius: 14, score: 300, color: '#95d5b2', dark: '#1b4332', name: 'Mender Anemone' },
};

export const BOSSES = {
  titan: { hp: 130, speed: 34, radius: 46, score: 3000, color: '#ff9f1c', dark: '#7a3c00', name: 'Reefback Titan' },
  eel: { hp: 95, speed: 92, radius: 30, score: 2500, color: '#c77dff', dark: '#3c096c', name: 'Current Eel' },
  bell: { hp: 280, speed: 26, radius: 54, score: 6000, color: '#f4d35e', dark: '#6b4e00', name: 'The Drowned Bell' },
};

export const PALETTE = {
  seaTop: '#0a3d47',
  seaBottom: '#052229',
  sand: '#e9c46a',
  sandDark: '#b98a2e',
  ink: '#10222b',
  cream: '#fff6e5',
  coral: '#ff7a59',
  teal: '#4ecdc4',
  gold: '#ffd166',
  danger: '#ff5964',
  hudBand: 'rgba(4, 26, 33, 0.88)',
  hudLine: '#e9c46a',
};

export const STORAGE_KEY = 'coral-ricochet-scores-v1';

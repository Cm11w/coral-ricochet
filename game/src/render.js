// Rendering: bold outlined sprites on a deep-teal reef, a HUD that always
// shows score, lives and wave at a glance, and the title, upgrade, pause
// and game-over screens. Everything is drawn with canvas shapes; the game
// ships no image files, so what the screenshots show is this code running.

import { ARENA, FIELD, PALETTE, VIEW } from './config.js';
import { enemiesRemaining } from './waves.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_UPGRADE = 'upgrade';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_OVER = 'over';

function outlinedText(ctx, text, x, y, size, color, align, weight) {
  ctx.font = `${weight || 'bold'} ${size}px Arial, Helvetica, sans-serif`;
  ctx.textAlign = align || 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size / 7);
  ctx.strokeStyle = PALETTE.ink;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function plainText(ctx, text, x, y, size, color, align, weight) {
  ctx.font = `${weight || 'bold'} ${size}px Arial, Helvetica, sans-serif`;
  ctx.textAlign = align || 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function circle(ctx, x, y, radius, fill, stroke, lineWidth) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.lineWidth = lineWidth || 3;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

function drawHeart(ctx, x, y, size, filled) {
  ctx.beginPath();
  ctx.moveTo(x, y + size * 0.85);
  ctx.bezierCurveTo(x - size * 1.25, y - size * 0.1, x - size * 0.55, y - size * 1.05, x, y - size * 0.35);
  ctx.bezierCurveTo(x + size * 0.55, y - size * 1.05, x + size * 1.25, y - size * 0.1, x, y + size * 0.85);
  ctx.closePath();
  ctx.fillStyle = filled ? '#ff5964' : 'rgba(255,255,255,0.14)';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = PALETTE.ink;
  ctx.stroke();
}

function drawBackground(ctx, state) {
  const gradient = ctx.createLinearGradient(0, 0, 0, FIELD.height);
  gradient.addColorStop(0, PALETTE.seaTop);
  gradient.addColorStop(1, PALETTE.seaBottom);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);

  // Drifting light caustics, slow and subtle so threats stay readable.
  ctx.fillStyle = 'rgba(191, 239, 255, 0.028)';
  for (let i = 0; i < 7; i += 1) {
    const x = 120 + i * 130 + Math.sin(state.time * 0.24 + i * 1.7) * 22;
    const y = 170 + ((i * 67) % 260) + Math.cos(state.time * 0.19 + i) * 14;
    ctx.beginPath();
    ctx.ellipse(x, y, 44, 11, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Sand speckles on the arena floor, fixed so the floor never shimmers.
  ctx.fillStyle = 'rgba(233, 196, 106, 0.13)';
  for (let i = 0; i < 46; i += 1) {
    const x = ARENA.left + 24 + ((i * 173) % (ARENA.right - ARENA.left - 48));
    const y = ARENA.top + 20 + ((i * 97) % (ARENA.bottom - ARENA.top - 40));
    ctx.beginPath();
    ctx.arc(x, y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sandy arena floor inside the walls.
  ctx.fillStyle = 'rgba(233, 196, 106, 0.10)';
  ctx.fillRect(ARENA.left, ARENA.top, ARENA.right - ARENA.left, ARENA.bottom - ARENA.top);
  ctx.strokeStyle = PALETTE.sandDark;
  ctx.lineWidth = 5;
  ctx.strokeRect(ARENA.left, ARENA.top, ARENA.right - ARENA.left, ARENA.bottom - ARENA.top);
  ctx.strokeStyle = PALETTE.sand;
  ctx.lineWidth = 2;
  ctx.strokeRect(ARENA.left + 4, ARENA.top + 4, ARENA.right - ARENA.left - 8, ARENA.bottom - ARENA.top - 8);

  // Coral clusters fixed at the corners: the reef the guardian defends.
  drawCoral(ctx, ARENA.left + 16, ARENA.bottom - 8, '#ff7a59');
  drawCoral(ctx, ARENA.right - 16, ARENA.bottom - 8, '#ff8fab');
  drawCoral(ctx, ARENA.left + 16, ARENA.top + 50, '#4ecdc4');
  drawCoral(ctx, ARENA.right - 16, ARENA.top + 50, '#ffd166');
}

function drawCoral(ctx, x, y, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  const branches = [
    [0, 0, -10, -26],
    [0, 0, 4, -34],
    [0, 0, 14, -22],
    [-10, -26, -18, -38],
    [4, -34, 2, -46],
  ];
  for (const [x1, y1, x2, y2] of branches) {
    ctx.beginPath();
    ctx.moveTo(x + x1, y + y1);
    ctx.lineTo(x + x2, y + y2);
    ctx.stroke();
  }
  circle(ctx, x, y, 5, color, null);
}

function drawPortals(ctx, state) {
  for (const portal of state.portals) {
    const pulse = 1 + Math.sin(state.time * 14) * 0.12;
    const radius = 18 * pulse;
    ctx.beginPath();
    ctx.arc(portal.x, portal.y, radius, 0, Math.PI * 2);
    ctx.strokeStyle = '#ff5964';
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
    outlinedText(ctx, '!', portal.x, portal.y, 20, '#ff5964');
  }
}

function drawPickups(ctx, state) {
  for (const pickup of state.pickups) {
    const bob = Math.sin(state.time * 5 + pickup.x) * 2.5;
    const blink = pickup.life < 2.5 && Math.sin(state.time * 16) > 0;
    if (blink) continue;
    if (pickup.kind === 'pearl') {
      circle(ctx, pickup.x, pickup.y + bob, 7, '#fff6e5', PALETTE.ink, 2);
      circle(ctx, pickup.x - 2, pickup.y + bob - 2, 2.2, '#ffffff', null);
    } else if (pickup.kind === 'heart') {
      drawHeart(ctx, pickup.x, pickup.y + bob, 10, true);
    } else {
      ctx.save();
      ctx.translate(pickup.x, pickup.y + bob);
      ctx.rotate(state.time * 3);
      ctx.fillStyle = '#7bf1ff';
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(7, 0);
      ctx.lineTo(0, 10);
      ctx.lineTo(-7, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }
}

function drawBolts(ctx, state) {
  for (const bolt of state.bolts) {
    const glow = ctx.createRadialGradient(bolt.x, bolt.y, 1, bolt.x, bolt.y, 13);
    glow.addColorStop(0, 'rgba(255, 120, 200, 0.85)');
    glow.addColorStop(1, 'rgba(255, 120, 200, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(bolt.x, bolt.y, 13, 0, Math.PI * 2);
    ctx.fill();
    circle(ctx, bolt.x, bolt.y, bolt.radius, '#ff5d8f', PALETTE.ink, 2);
    circle(ctx, bolt.x - 1.5, bolt.y - 1.5, 1.8, '#ffd6e8', null);
  }
}

function drawBullets(ctx, state) {
  for (const bullet of state.bullets) {
    ctx.strokeStyle = bullet.bounced ? 'rgba(255, 209, 102, 0.75)' : 'rgba(255, 246, 229, 0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(bullet.x - bullet.vx * 0.02, bullet.y - bullet.vy * 0.02);
    ctx.lineTo(bullet.x, bullet.y);
    ctx.stroke();
    circle(ctx, bullet.x, bullet.y, bullet.radius, bullet.bounced ? '#ffd166' : '#fff6e5', PALETTE.ink, 1.6);
  }
}

function enemyBody(ctx, enemy, flash) {
  const fill = flash ? '#ffffff' : enemy.color;
  const dark = flash ? '#ffffff' : enemy.dark;
  ctx.save();
  ctx.translate(enemy.x, enemy.y);
  if (enemy.type === 'drifter' || enemy.type === 'mini') {
    circle(ctx, 0, 0, enemy.radius, fill, PALETTE.ink, 3);
    circle(ctx, -enemy.radius - 3, 3, enemy.radius * 0.42, fill, PALETTE.ink, 2.5);
    circle(ctx, enemy.radius + 3, 3, enemy.radius * 0.42, fill, PALETTE.ink, 2.5);
    circle(ctx, -5, -4, 3.4, '#ffffff', PALETTE.ink, 1.5);
    circle(ctx, 5, -4, 3.4, '#ffffff', PALETTE.ink, 1.5);
    circle(ctx, -5, -4, 1.6, PALETTE.ink, null);
    circle(ctx, 5, -4, 1.6, PALETTE.ink, null);
  } else if (enemy.type === 'spitter') {
    ctx.rotate(Math.atan2(enemy.vy, enemy.vx) || 0);
    ctx.beginPath();
    ctx.ellipse(0, 0, enemy.radius * 1.25, enemy.radius * 0.72, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = PALETTE.ink;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-enemy.radius * 1.2, 0);
    ctx.lineTo(-enemy.radius * 1.8, -7);
    ctx.lineTo(-enemy.radius * 1.8, 7);
    ctx.closePath();
    ctx.fillStyle = dark;
    ctx.fill();
    const mouthGlow = enemy.telegraphT > 0 ? 5 + Math.sin(enemy.telegraphT * 30) * 1.5 : 3;
    circle(ctx, enemy.radius * 1.05, 0, mouthGlow, '#ff5d8f', PALETTE.ink, 1.5);
    circle(ctx, enemy.radius * 0.55, -4, 3, '#ffffff', PALETTE.ink, 1.2);
    circle(ctx, enemy.radius * 0.55, -4, 1.4, PALETTE.ink, null);
  } else if (enemy.type === 'splitter') {
    ctx.beginPath();
    ctx.arc(0, 2, enemy.radius, Math.PI, 0);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = PALETTE.ink;
    ctx.stroke();
    ctx.strokeStyle = dark;
    ctx.lineWidth = 3;
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * 7, 4);
      ctx.quadraticCurveTo(i * 7 + Math.sin(enemy.bornT * 6 + i) * 4, 12, i * 7, 18);
      ctx.stroke();
    }
    circle(ctx, -7, -7, 3.4, '#ffffff', PALETTE.ink, 1.2);
    circle(ctx, 7, -7, 3.4, '#ffffff', PALETTE.ink, 1.2);
    circle(ctx, 0, -2, 2.4, dark, null);
  } else if (enemy.type === 'bulwark') {
    ctx.rotate(enemy.facing);
    ctx.beginPath();
    ctx.ellipse(0, 0, enemy.radius, enemy.radius * 0.82, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = PALETTE.ink;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, enemy.radius * 0.62, -1.1, 1.1);
    ctx.strokeStyle = dark;
    ctx.lineWidth = 4;
    ctx.stroke();
    circle(ctx, 3, 0, 4.5, '#ffffff', PALETTE.ink, 1.5);
    circle(ctx, 4, 0, 2, PALETTE.ink, null);
    ctx.beginPath();
    ctx.arc(0, 0, enemy.radius + 9, -1.15, 1.15);
    ctx.strokeStyle = 'rgba(123, 241, 255, 0.9)';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, enemy.radius + 9, -1.15, 1.15);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
  } else if (enemy.type === 'dasher') {
    ctx.rotate(enemy.facing);
    const flashing = enemy.phase === 'telegraph' && Math.sin(enemy.bornT * 40) > 0;
    ctx.beginPath();
    ctx.moveTo(enemy.radius + 6, 0);
    ctx.lineTo(-enemy.radius, -enemy.radius * 0.75);
    ctx.lineTo(-enemy.radius * 0.6, 0);
    ctx.lineTo(-enemy.radius, enemy.radius * 0.75);
    ctx.closePath();
    ctx.fillStyle = flashing ? '#ffffff' : fill;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = PALETTE.ink;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-2, -4);
    ctx.lineTo(-8, -enemy.radius - 5);
    ctx.lineTo(4, -5);
    ctx.closePath();
    ctx.fillStyle = dark;
    ctx.fill();
    circle(ctx, enemy.radius * 0.4, -3, 2.6, '#ffffff', PALETTE.ink, 1.2);
    circle(ctx, enemy.radius * 0.4, -3, 1.3, PALETTE.ink, null);
  } else if (enemy.type === 'mender') {
    ctx.beginPath();
    ctx.ellipse(0, 6, enemy.radius, enemy.radius * 0.55, 0, 0, Math.PI * 2);
    ctx.fillStyle = dark;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = PALETTE.ink;
    ctx.stroke();
    ctx.strokeStyle = fill;
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    for (let i = -3; i <= 3; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * 4, 2);
      ctx.quadraticCurveTo(i * 5 + Math.sin(enemy.bornT * 5 + i * 1.3) * 5, -8, i * 6, -15);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(0, 5);
    ctx.moveTo(-5, 0);
    ctx.lineTo(5, 0);
    ctx.stroke();
  } else if (enemy.type === 'titan') {
    ctx.rotate(Math.atan2(enemy.vy, enemy.vx) || 0);
    ctx.beginPath();
    ctx.ellipse(0, 0, enemy.radius, enemy.radius * 0.85, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = PALETTE.ink;
    ctx.stroke();
    ctx.strokeStyle = dark;
    ctx.lineWidth = 3;
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.arc(i * 16, 0, 13, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 5; i += 1) {
      const angle = -0.9 + i * 0.45;
      const sx = Math.cos(angle) * enemy.radius * 0.92;
      const sy = Math.sin(angle) * enemy.radius * 0.8;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.cos(angle) * 12, sy + Math.sin(angle) * 12);
      ctx.lineTo(sx + 6, sy + 6);
      ctx.closePath();
      ctx.fillStyle = dark;
      ctx.fill();
    }
    circle(ctx, enemy.radius * 0.78, -10, 5, '#ffffff', PALETTE.ink, 2);
    circle(ctx, enemy.radius * 0.78, 10, 5, '#ffffff', PALETTE.ink, 2);
    circle(ctx, enemy.radius * 0.8, -10, 2.4, '#ff5964', null);
    circle(ctx, enemy.radius * 0.8, 10, 2.4, '#ff5964', null);
  } else if (enemy.type === 'eel') {
    ctx.rotate(Math.atan2(enemy.vy, enemy.vx) || 0);
    for (let i = 4; i >= 0; i -= 1) {
      const wob = Math.sin(enemy.bornT * 8 - i * 0.9) * 5;
      circle(ctx, -i * 13, wob, enemy.radius * (0.95 - i * 0.13), i % 2 ? dark : fill, PALETTE.ink, 2.5);
    }
    circle(ctx, 8, -5, 3.4, '#ffffff', PALETTE.ink, 1.4);
    circle(ctx, 8, -5, 1.6, PALETTE.ink, null);
    ctx.beginPath();
    ctx.moveTo(14, 4);
    ctx.lineTo(22, 8);
    ctx.lineTo(13, 9);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  } else if (enemy.type === 'bell') {
    const sway = Math.sin(enemy.bornT * 2.2) * 0.08;
    ctx.rotate(sway);
    ctx.beginPath();
    ctx.moveTo(-enemy.radius * 0.55, -enemy.radius * 0.75);
    ctx.quadraticCurveTo(0, -enemy.radius * 1.05, enemy.radius * 0.55, -enemy.radius * 0.75);
    ctx.lineTo(enemy.radius * 0.85, enemy.radius * 0.45);
    ctx.quadraticCurveTo(0, enemy.radius * 0.7, -enemy.radius * 0.85, enemy.radius * 0.45);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = PALETTE.ink;
    ctx.stroke();
    ctx.strokeStyle = dark;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-enemy.radius * 0.7, enemy.radius * 0.2);
    ctx.quadraticCurveTo(0, enemy.radius * 0.42, enemy.radius * 0.7, enemy.radius * 0.2);
    ctx.stroke();
    circle(ctx, 0, enemy.radius * 0.62, 8, dark, PALETTE.ink, 2.5);
    circle(ctx, -12, -8, 4.5, '#ffffff', PALETTE.ink, 1.6);
    circle(ctx, 12, -8, 4.5, '#ffffff', PALETTE.ink, 1.6);
    circle(ctx, -12, -8, 2.2, '#ff5964', null);
    circle(ctx, 12, -8, 2.2, '#ff5964', null);
    if (enemy.hp / enemy.maxHp < 0.3) {
      ctx.strokeStyle = 'rgba(255, 89, 100, 0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-8, -20);
      ctx.lineTo(2, -4);
      ctx.lineTo(-4, 12);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawEnemies(ctx, state) {
  const player = state.player;
  for (const enemy of state.enemies) {
    if (enemy.type === 'dasher' && enemy.phase === 'telegraph') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 89, 100, 0.65)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 7]);
      ctx.beginPath();
      ctx.moveTo(enemy.x, enemy.y);
      ctx.lineTo(enemy.x + Math.cos(enemy.facing) * 230, enemy.y + Math.sin(enemy.facing) * 230);
      ctx.stroke();
      ctx.restore();
    }
    const threatDistance = Math.hypot(enemy.x - player.x, enemy.y - player.y);
    if (!player.dead && threatDistance < 135) {
      ctx.beginPath();
      ctx.arc(enemy.x, enemy.y, enemy.radius + 6 + Math.sin(state.time * 10) * 2, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    enemyBody(ctx, enemy, enemy.flashT > 0);
    if (!enemy.boss && enemy.maxHp > 3) {
      const width = enemy.radius * 1.7;
      const frac = Math.max(0, enemy.hp / enemy.maxHp);
      ctx.fillStyle = 'rgba(16,34,43,0.75)';
      ctx.fillRect(enemy.x - width / 2, enemy.y - enemy.radius - 13, width, 5);
      ctx.fillStyle = '#95d5b2';
      ctx.fillRect(enemy.x - width / 2, enemy.y - enemy.radius - 13, width * frac, 5);
    }
  }
}

function drawPlayer(ctx, state) {
  const player = state.player;
  if (player.dead) return;
  const blink = player.invulnerableT > 0 && player.dashT <= 0 && Math.sin(state.time * 26) > 0.2;
  ctx.save();
  ctx.translate(player.x, player.y);
  if (blink) ctx.globalAlpha = 0.45;

  if (player.shield > 0) {
    ctx.beginPath();
    ctx.arc(0, 0, player.radius + 9 + Math.sin(state.time * 6) * 1.5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(123, 241, 255, 0.9)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  const paddle = Math.sin(state.time * 10) * 0.35;
  ctx.rotate(player.aimAngle);
  // Flippers.
  ctx.fillStyle = '#2a9d8f';
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2.5;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.rotate(side * (0.7 + paddle * side));
    ctx.beginPath();
    ctx.ellipse(2, side * 13, 9, 5, side * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  // Shell, drawn a touch larger than the collision circle so the guardian
  // reads clearly even when the screenshot is shrunk.
  ctx.beginPath();
  ctx.ellipse(0, 0, player.radius + 4, player.radius + 1, 0, 0, Math.PI * 2);
  ctx.fillStyle = player.hurtFlashT > 0 ? '#ff8fa3' : '#57cc99';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = PALETTE.ink;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-1, 0, 9, 7, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#2a9d8f';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-9, 0);
  ctx.lineTo(7, 0);
  ctx.moveTo(-1, -7);
  ctx.lineTo(-1, 7);
  ctx.strokeStyle = 'rgba(16,34,43,0.5)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Head and bubble cannon toward the aim.
  circle(ctx, player.radius + 4, 0, 7, '#95d5b2', PALETTE.ink, 2.5);
  circle(ctx, player.radius + 6, -2.5, 2.2, '#ffffff', PALETTE.ink, 1);
  circle(ctx, player.radius + 6.5, -2.5, 1.1, PALETTE.ink, null);
  ctx.fillStyle = '#e9c46a';
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2;
  ctx.fillRect(player.radius + 6, -3, 13, 6);
  ctx.strokeRect(player.radius + 6, -3, 13, 6);
  ctx.restore();

  // Dash cooldown ring around the guardian.
  const dashFrac = player.dashCooldownT <= 0 ? 1 : 1 - player.dashCooldownT / 1.6;
  ctx.beginPath();
  ctx.arc(player.x, player.y, player.radius + 5, -Math.PI / 2, -Math.PI / 2 + dashFrac * Math.PI * 2);
  ctx.strokeStyle = dashFrac >= 1 ? '#7bf1ff' : 'rgba(123,241,255,0.45)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
}

function drawParticles(ctx, state) {
  for (const particle of state.particles) {
    const alpha = Math.max(0, particle.life / particle.maxLife);
    ctx.globalAlpha = alpha;
    if (particle.bubble) {
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      ctx.strokeStyle = particle.color;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else {
      circle(ctx, particle.x, particle.y, particle.size * alpha + 0.5, particle.color, null);
    }
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(ctx, state) {
  for (const floater of state.floaters) {
    const alpha = Math.max(0, 1 - floater.t / floater.life);
    ctx.globalAlpha = alpha;
    // Keep long callouts inside the arena even when the kill happens
    // against a wall.
    const x = Math.min(850, Math.max(110, floater.x));
    outlinedText(ctx, floater.text, x, floater.y, floater.size, floater.color);
  }
  ctx.globalAlpha = 1;
}

function drawNova(ctx, state) {
  if (state.novaT <= 0) return;
  const progress = 1 - state.novaT / 0.55;
  const radius = 40 + progress * 620;
  ctx.beginPath();
  ctx.arc(state.player.x, state.player.y, radius, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(123, 241, 255, ${0.85 * (1 - progress)})`;
  ctx.lineWidth = 10 * (1 - progress) + 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(state.player.x, state.player.y, radius * 0.72, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(255, 246, 229, ${0.5 * (1 - progress)})`;
  ctx.lineWidth = 4;
  ctx.stroke();
}

function drawBeams(ctx, fx) {
  for (const beam of fx.beams) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, beam.t / 0.35);
    ctx.strokeStyle = '#95d5b2';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(beam.x, beam.y);
    ctx.lineTo(beam.x2, beam.y2);
    ctx.stroke();
    ctx.restore();
  }
}

function pad(value, width) {
  return String(Math.max(0, Math.floor(value))).padStart(width, '0');
}

function drawHud(ctx, state, best) {
  const stats = state.stats;
  const player = state.player;
  const wave = state.director ? state.director.wave : 1;
  ctx.fillStyle = PALETTE.hudBand;
  ctx.fillRect(0, 0, FIELD.width, 76);
  ctx.fillStyle = PALETTE.hudLine;
  ctx.fillRect(0, 76, FIELD.width, 3);

  outlinedText(ctx, `WAVE ${pad(wave, 2)}`, 24, 30, 27, '#ffd166', 'left');
  plainText(ctx, `LEFT ${pad(enemiesRemaining(state), 2)}`, 24, 58, 14, '#bfefff', 'left');

  outlinedText(ctx, `SCORE ${pad(stats.score, 6)}`, FIELD.width / 2, 28, 30, '#fff6e5');
  plainText(ctx, `HI ${pad(Math.max(best, stats.score), 6)}`, FIELD.width / 2, 56, 14, '#bfefff');
  if (stats.multiplier > 1) {
    const comboColor = stats.multiplier >= 8 ? '#ff5964' : stats.multiplier >= 4 ? '#ffd166' : '#95d5b2';
    // Right-aligned just before the hearts row, so the two never collide
    // however many hearts the build has earned.
    const heartsLeft = FIELD.width - 34 - player.maxHearts * 30;
    outlinedText(ctx, `x${stats.multiplier} COMBO`, heartsLeft - 12, 28, 20, comboColor, 'right');
    const barWidth = 92;
    const frac = Math.max(0, stats.comboT / 3.2);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(heartsLeft - 12 - barWidth, 46, barWidth, 6);
    ctx.fillStyle = comboColor;
    ctx.fillRect(heartsLeft - 12 - barWidth, 46, barWidth * frac, 6);
  }

  for (let i = 0; i < player.maxHearts; i += 1) {
    drawHeart(ctx, FIELD.width - 34 - i * 30, 30, 11, i < player.hearts);
  }
  if (player.shield > 0) {
    outlinedText(ctx, `SHIELD x${player.shield}`, FIELD.width - 24, 58, 13, '#7bf1ff', 'right');
  } else {
    plainText(ctx, 'CREDIT 01', FIELD.width - 24, 58, 13, '#bfefff', 'right');
  }

  // The strip under the arena (504..540) holds the overdrive meter, the
  // boss bar and the dash readout, each clear of the arena border.
  const odWidth = 180;
  const odFrac = stats.overdrive / 100;
  if (odFrac >= 1) {
    outlinedText(ctx, 'PRESS E — NOVA!', ARENA.left + 6, ARENA.bottom - 16, 14, '#7bf1ff', 'left');
  }
  outlinedText(ctx, 'OVERDRIVE', 24, 516, 12, '#7bf1ff', 'left');
  ctx.fillStyle = 'rgba(16,34,43,0.8)';
  ctx.fillRect(24, 524, odWidth, 10);
  ctx.fillStyle = odFrac >= 1 ? (Math.sin(state.time * 10) > 0 ? '#7bf1ff' : '#fff6e5') : '#2a9d8f';
  ctx.fillRect(24, 524, odWidth * odFrac, 10);
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 524, odWidth, 10);

  // Dash readout, bottom right.
  const dashReady = player.dashCooldownT <= 0;
  outlinedText(ctx, dashReady ? 'DASH READY' : 'DASH…', FIELD.width - 24, 524, 13, dashReady ? '#7bf1ff' : 'rgba(191,239,255,0.5)', 'right');

  // Boss bar, bottom centre.
  const boss = state.enemies.find((enemy) => enemy.boss);
  if (boss) {
    const width = 400;
    const x = FIELD.width / 2 - width / 2;
    outlinedText(ctx, boss.name.toUpperCase(), FIELD.width / 2, 514, 13, '#ffd166');
    ctx.fillStyle = 'rgba(16,34,43,0.85)';
    ctx.fillRect(x, 523, width, 11);
    ctx.fillStyle = '#ff5964';
    ctx.fillRect(x, 523, width * Math.max(0, boss.hp / boss.maxHp), 11);
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, 523, width, 11);
  }

  if (player.hearts === 1 && !player.dead) {
    const pulse = 0.1 + Math.sin(state.time * 6) * 0.05;
    ctx.fillStyle = `rgba(255, 40, 60, ${pulse})`;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }
  if (player.hurtFlashT > 0) {
    ctx.fillStyle = `rgba(255, 60, 80, ${player.hurtFlashT * 0.35})`;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }
}

function drawTitle(ctx, state, best) {
  ctx.fillStyle = 'rgba(3, 20, 27, 0.55)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  // Decorative drifters crossing the title reef.
  for (let i = 0; i < 5; i += 1) {
    const x = ((state.time * (26 + i * 7) + i * 210) % 1100) - 70;
    const y = 150 + i * 62 + Math.sin(state.time * 1.4 + i * 2) * 12;
    circle(ctx, x, y, 13, ['#ff7a59', '#ffd166', '#b388ff', '#ff5d8f', '#95d5b2'][i], PALETTE.ink, 2.5);
    circle(ctx, x - 4, y - 3, 3, '#ffffff', PALETTE.ink, 1.2);
    circle(ctx, x + 4, y - 3, 3, '#ffffff', PALETTE.ink, 1.2);
  }
  outlinedText(ctx, 'CORAL', FIELD.width / 2, 128, 64, '#ff7a59');
  outlinedText(ctx, 'RICOCHET', FIELD.width / 2, 190, 64, '#ffd166');
  outlinedText(ctx, 'BANK-SHOT REEF DEFENSE', FIELD.width / 2, 232, 19, '#7bf1ff');
  outlinedText(ctx, '12 WAVES • 6 PEST TYPES • 3 BOSSES • 10 UPGRADES • x12 COMBO', FIELD.width / 2, 262, 14, '#fff6e5');

  const panelX = FIELD.width / 2 - 250;
  ctx.fillStyle = 'rgba(4, 26, 33, 0.88)';
  ctx.fillRect(panelX, 286, 500, 128);
  ctx.strokeStyle = PALETTE.sand;
  ctx.lineWidth = 2;
  ctx.strokeRect(panelX, 286, 500, 128);
  const lines = [
    'WASD / ARROWS — swim        MOUSE — aim, hold to fire',
    'SPACE / SHIFT / RIGHT-CLICK — dash (untouchable)',
    'E — overdrive nova when the meter is full',
    'Bank pearls off walls and kill up close: risk pays combo.',
    'Bulwark Clams block head-on shots — bounce one behind them!',
  ];
  lines.forEach((line, i) => {
    plainText(ctx, line, FIELD.width / 2, 308 + i * 22, 14.5, i >= 3 ? '#ffd166' : '#fff6e5');
  });

  if (Math.sin(state.time * 4) > -0.2) {
    outlinedText(ctx, 'INSERT COIN — CLICK OR PRESS ENTER', FIELD.width / 2, 448, 21, '#95d5b2');
  }
  outlinedText(ctx, `HI-SCORE ${pad(best, 6)}`, FIELD.width / 2, 482, 16, '#bfefff');
  plainText(ctx, 'CREDIT 01', FIELD.width - 24, 58, 13, '#bfefff', 'right');
}

function drawUpgrade(ctx, state, choices, hoverIndex) {
  ctx.fillStyle = 'rgba(3, 20, 27, 0.72)';
  ctx.fillRect(0, 79, FIELD.width, FIELD.height - 79);
  outlinedText(ctx, 'WAVE CLEAR!', FIELD.width / 2, 140, 40, '#95d5b2');
  outlinedText(ctx, `SCORE ${pad(state.stats.score, 6)} — CHOOSE ONE UPGRADE`, FIELD.width / 2, 178, 17, '#fff6e5');
  const cardWidth = 252;
  const gap = 22;
  const startX = FIELD.width / 2 - (cardWidth * 3 + gap * 2) / 2;
  choices.forEach((choice, i) => {
    const x = startX + i * (cardWidth + gap);
    const y = 212;
    const hovered = hoverIndex === i;
    ctx.fillStyle = hovered ? '#12404d' : 'rgba(4, 26, 33, 0.94)';
    ctx.fillRect(x, y, cardWidth, 190);
    ctx.strokeStyle = hovered ? '#ffd166' : PALETTE.sand;
    ctx.lineWidth = hovered ? 4 : 2;
    ctx.strokeRect(x, y, cardWidth, 190);
    outlinedText(ctx, `${i + 1}`, x + cardWidth / 2, y + 30, 24, '#7bf1ff');
    outlinedText(ctx, choice.title, x + cardWidth / 2, y + 66, 19, '#ffd166');
    wrapText(ctx, choice.blurb, x + cardWidth / 2, y + 104, cardWidth - 30, 15, '#fff6e5');
    plainText(ctx, hovered ? 'CLICK TO TAKE' : `PRESS ${i + 1}`, x + cardWidth / 2, y + 164, 13, hovered ? '#95d5b2' : '#bfefff');
  });
  const build = state.build;
  plainText(
    ctx,
    `BUILD: DMG ${build.damage} • PEARLS ${build.projectiles} • RICOCHETS ${build.ricochets} • SHIELD ${build.shieldMax}`,
    FIELD.width / 2,
    452,
    14,
    '#bfefff',
  );
}

function wrapText(ctx, text, x, y, maxWidth, size, color) {
  ctx.font = `bold ${size}px Arial, Helvetica, sans-serif`;
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = trial;
    }
  }
  if (line) lines.push(line);
  lines.forEach((entry, i) => plainText(ctx, entry, x, y + i * (size + 5), size, color));
}

function drawPause(ctx, state) {
  ctx.fillStyle = 'rgba(3, 20, 27, 0.72)';
  ctx.fillRect(0, 79, FIELD.width, FIELD.height - 79);
  outlinedText(ctx, 'PAUSED', FIELD.width / 2, 210, 44, '#ffd166');
  const lines = [
    'WASD / ARROWS — swim    MOUSE — aim and fire',
    'SPACE / SHIFT — dash    E — overdrive nova',
    'P / ESC — resume    M — mute    R — restart run',
    'Bank shots and point-blank kills build the combo.',
    'Graze bolts and dash through pests to charge overdrive.',
  ];
  lines.forEach((line, i) => plainText(ctx, line, FIELD.width / 2, 268 + i * 26, 16, '#fff6e5'));
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const rest = Math.floor(seconds % 60);
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

function drawGameOver(ctx, state, scores, initials, enteringInitials, newEntryIndex) {
  const stats = state.stats;
  ctx.fillStyle = 'rgba(3, 20, 27, 0.78)';
  ctx.fillRect(0, 79, FIELD.width, FIELD.height - 79);
  outlinedText(ctx, 'GAME OVER', FIELD.width / 2, 128, 52, '#ff5964');
  outlinedText(ctx, `FINAL SCORE ${pad(stats.score, 6)}`, FIELD.width / 2, 172, 30, '#ffd166');
  plainText(ctx, `Sunk by ${stats.causeOfDeath} on wave ${state.director ? state.director.wave : 1}.`, FIELD.width / 2, 202, 15, '#bfefff');

  const accuracy = stats.shotsFired > 0 ? Math.round((stats.shotsHit / stats.shotsFired) * 100) : 0;
  const rows = [
    ['WAVE REACHED', `${state.director ? state.director.wave : 1}`],
    ['PESTS SUNK', `${stats.kills}`],
    ['MAX COMBO', `x${stats.maxMultiplier}`],
    ['BANK-SHOT KILLS', `${stats.bankKills}`],
    ['POINT-BLANK KILLS', `${stats.pointBlankKills}`],
    ['ACCURACY', `${accuracy}%`],
    ['PEARLS', `${stats.pearls}`],
    ['TIME SURVIVED', formatTime(stats.timeAlive)],
  ];
  rows.forEach(([label, value], i) => {
    const column = i % 2;
    const row = Math.floor(i / 2);
    const x = FIELD.width / 2 - 250 + column * 270;
    const y = 238 + row * 26;
    plainText(ctx, label, x, y, 14, '#bfefff', 'left');
    outlinedText(ctx, value, x + 190, y, 16, '#fff6e5', 'right');
  });

  outlinedText(ctx, 'REEF LEGENDS', FIELD.width / 2, 362, 17, '#7bf1ff');
  scores.slice(0, 5).forEach((entry, i) => {
    const y = 388 + i * 21;
    const isNew = i === newEntryIndex;
    const color = isNew ? '#ffd166' : '#fff6e5';
    plainText(ctx, `${i + 1}. ${entry.name}`, FIELD.width / 2 - 110, y, 15, color, 'left');
    outlinedText(ctx, pad(entry.score, 6), FIELD.width / 2 + 110, y, 15, color, 'right');
    plainText(ctx, `W${entry.wave}`, FIELD.width / 2 + 150, y, 13, '#bfefff', 'left');
  });

  if (enteringInitials) {
    const shown = (initials + '___').slice(0, 3).split('').join(' ');
    outlinedText(ctx, `NEW LEGEND! TYPE INITIALS: ${shown}`, FIELD.width / 2, 502, 17, '#95d5b2');
    plainText(ctx, 'Letters and numbers, Backspace erases, Enter saves.', FIELD.width / 2, 524, 12.5, '#bfefff');
  } else if (Math.sin(state.time * 4) > -0.2) {
    outlinedText(ctx, 'PRESS R OR CLICK — INSTANT REMATCH', FIELD.width / 2, 506, 18, '#95d5b2');
  }
}

export function render(ctx, state, screen, extras) {
  const scaleX = VIEW.width / FIELD.width;
  const scaleY = VIEW.height / FIELD.height;
  const shakeX = state.shake > 0 ? Math.sin(state.time * 91) * state.shake : 0;
  const shakeY = state.shake > 0 ? Math.cos(state.time * 83) * state.shake : 0;
  ctx.setTransform(scaleX, 0, 0, scaleY, shakeX * scaleX, shakeY * scaleY);

  drawBackground(ctx, state);
  drawPortals(ctx, state);
  drawPickups(ctx, state);
  drawBeams(ctx, extras.fx);
  drawBolts(ctx, state);
  drawEnemies(ctx, state);
  drawPlayer(ctx, state);
  drawBullets(ctx, state);
  drawParticles(ctx, state);
  drawNova(ctx, state);
  drawFloaters(ctx, state);
  drawHud(ctx, state, extras.best);

  if (screen === SCREEN_TITLE) drawTitle(ctx, state, extras.best);
  if (screen === SCREEN_UPGRADE) drawUpgrade(ctx, state, extras.choices, extras.hoverIndex);
  if (screen === SCREEN_PAUSE) drawPause(ctx, state);
  if (screen === SCREEN_OVER) {
    drawGameOver(ctx, state, extras.scores, extras.initials, extras.enteringInitials, extras.newEntryIndex);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

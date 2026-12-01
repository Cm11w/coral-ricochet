// All sound is synthesized with WebAudio: no audio files, no network. The
// context starts on the first user gesture (browser rule); until then every
// call is a quiet no-op, which also keeps screenshot scenes silent.

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let musicTimer = null;
  let musicStep = 0;

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const Factory = window.AudioContext || window.webkitAudioContext;
    if (!Factory) return false;
    ctx = new Factory();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    return true;
  }

  function tone(freq, seconds, type, volume, slideTo) {
    if (!ctx || muted) return;
    const start = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }

  function noiseBurst(seconds, volume, lowpass) {
    if (!ctx || muted) return;
    const start = ctx.currentTime;
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(start);
  }

  const BASS_LINE = [110, 110, 130.8, 98, 110, 110, 146.8, 164.8];
  const ARP_LINE = [440, 523.3, 659.3, 523.3, 587.3, 523.3, 440, 392];

  function playMusicStep() {
    if (!ctx || muted) return;
    const bass = BASS_LINE[musicStep % BASS_LINE.length];
    const arp = ARP_LINE[musicStep % ARP_LINE.length];
    tone(bass, 0.22, 'triangle', 0.16);
    if (musicStep % 2 === 0) tone(arp, 0.14, 'sine', 0.05);
    musicStep += 1;
  }

  return {
    unlock() {
      if (ensureContext() && !musicTimer) {
        musicTimer = window.setInterval(playMusicStep, 240);
      }
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() {
      return muted;
    },
    shoot() {
      tone(620 + Math.random() * 120, 0.07, 'square', 0.05, 240);
    },
    ricochet() {
      tone(980, 0.06, 'sine', 0.06, 1400);
    },
    enemyHit() {
      tone(220, 0.05, 'square', 0.04, 140);
    },
    enemyDown() {
      noiseBurst(0.18, 0.16, 900);
      tone(180, 0.16, 'triangle', 0.1, 60);
    },
    bigDown() {
      noiseBurst(0.45, 0.28, 600);
      tone(90, 0.4, 'triangle', 0.18, 40);
    },
    playerHurt() {
      tone(140, 0.25, 'sawtooth', 0.16, 55);
      noiseBurst(0.2, 0.12, 500);
    },
    dash() {
      noiseBurst(0.14, 0.08, 2400);
      tone(300, 0.14, 'sine', 0.05, 720);
    },
    pickup() {
      tone(880, 0.09, 'sine', 0.08);
      window.setTimeout(() => tone(1318, 0.12, 'sine', 0.07), 60);
    },
    heartPickup() {
      tone(659, 0.12, 'sine', 0.09);
      window.setTimeout(() => tone(988, 0.18, 'sine', 0.09), 90);
    },
    shieldBlock() {
      tone(520, 0.12, 'triangle', 0.12, 780);
    },
    overdriveReady() {
      tone(523, 0.1, 'square', 0.06);
      window.setTimeout(() => tone(784, 0.16, 'square', 0.06), 80);
    },
    overdriveNova() {
      noiseBurst(0.5, 0.3, 1200);
      tone(160, 0.45, 'sawtooth', 0.12, 900);
    },
    waveClear() {
      [523, 659, 784, 1046].forEach((freq, i) => {
        window.setTimeout(() => tone(freq, 0.16, 'triangle', 0.09), i * 90);
      });
    },
    bossAlarm() {
      tone(196, 0.3, 'sawtooth', 0.12);
      window.setTimeout(() => tone(196, 0.3, 'sawtooth', 0.12), 360);
    },
    upgradePick() {
      tone(784, 0.12, 'triangle', 0.1);
      window.setTimeout(() => tone(1175, 0.2, 'triangle', 0.1), 80);
    },
    gameOver() {
      [392, 330, 262, 196].forEach((freq, i) => {
        window.setTimeout(() => tone(freq, 0.3, 'triangle', 0.12), i * 170);
      });
    },
    extraLife() {
      [659, 784, 988, 1318].forEach((freq, i) => {
        window.setTimeout(() => tone(freq, 0.14, 'sine', 0.09), i * 70);
      });
    },
  };
}

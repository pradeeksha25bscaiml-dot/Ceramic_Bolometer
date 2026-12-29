(() => {
  'use strict';

  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  // UI elements
  const hud = document.getElementById('hud');
  const hudStage = document.getElementById('hudStage');
  const hudHeatMap = document.getElementById('hudHeatMap');
  const hudScore = document.getElementById('hudScore');
  const hudTemp = document.getElementById('hudTemp');
  const hudStatus = document.getElementById('hudStatus');
  const hudAimArrow = document.getElementById('hudAimArrow');
  const hudAimDeg = document.getElementById('hudAimDeg');
  const progressFill = document.getElementById('progressFill');
  const tempFill = document.getElementById('tempFill');
  const hpPips = Array.from(document.querySelectorAll('#hpPips .pip'));

  const overlayTitle = document.getElementById('overlayTitle');
  const overlayPause = document.getElementById('overlayPause');
  const overlayClear = document.getElementById('overlayClear');
  const overlayVictory = document.getElementById('overlayVictory');
  const overlayGameOver = document.getElementById('overlayGameOver');
  const touchControls = document.getElementById('touchControls');

  const btnStart = document.getElementById('btnStart');
  const btnPause = document.getElementById('btnPause');
  const btnResume = document.getElementById('btnResume');
  const btnPauseRestart = document.getElementById('btnPauseRestart');
  const btnNext = document.getElementById('btnNext');
  const btnPlayAgain = document.getElementById('btnPlayAgain');
  const btnRetry = document.getElementById('btnRetry');
  const btnMute = document.getElementById('btnMute');
  const btnRestart = document.getElementById('btnRestart');

  // Procedural Web Audio Synthesizer
  const sfx = (() => {
    let audioCtx = null;
    let muted = false;

    function ensure() {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) audioCtx = new AC();
      }
      if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
    }

    function tone(freq, duration, type = 'sine', vol = 0.08, slideTo = null) {
      if (muted) return;
      ensure();
      if (!audioCtx) return;
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
      }
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + duration);
    }

    return {
      toggleMute() {
        muted = !muted;
        btnMute.textContent = muted ? '🔇' : '🔊';
        return muted;
      },
      jump() {
        tone(340, 0.08, 'triangle', 0.09, 640);
        tone(880, 0.14, 'sine', 0.055, 1180);
      },
      dash() { tone(420, 0.16, 'sawtooth', 0.05, 160); },
      photon() {
        tone(660, 0.09, 'sine', 0.08, 990);
        setTimeout(() => tone(990, 0.1, 'sine', 0.05, 1320), 40);
      },
      checkpoint() {
        tone(523.25, 0.12, 'triangle', 0.08);
        setTimeout(() => tone(659.25, 0.14, 'triangle', 0.08), 80);
        setTimeout(() => tone(783.99, 0.2, 'triangle', 0.08), 160);
      },
      hurt() { tone(180, 0.26, 'sawtooth', 0.1, 65); },
      clear() {
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
          setTimeout(() => tone(f, 0.22, 'triangle', 0.09), i * 85);
        });
      },
      cool() { tone(900, 0.06, 'sine', 0.025, 600); },
      scan() { tone(520, 0.08, 'sine', 0.035, 760); },
      heatLock() {
        tone(587.33, 0.14, 'triangle', 0.09, 880);
        setTimeout(() => tone(880, 0.22, 'sine', 0.07, 1174.66), 75);
      },
      crack() {
        tone(140, 0.18, 'sawtooth', 0.11, 55);
        tone(920, 0.09, 'square', 0.03, 300);
      },
      wind() { tone(190, 0.45, 'sine', 0.03, 120); },
    };
  })();

  // Virtual resolution
  const VW = 960;
  const VH = 540;

  // Game Constants
  const GRAVITY = 1520;
  const MOVE_ACCEL = 2600;
  const MAX_SPEED = 290;
  const FRICTION = 0.82;
  const AIR_DRAG = 0.91;
  const JUMP_VEL = -585;
  const COYOTE_TIME = 0.12;
  const JUMP_BUFFER = 0.12;
  const DASH_SPEED = 620;
  const DASH_DURATION = 0.16;
  const DASH_COOLDOWN = 0.55;

  // Handcrafted Levels
  const LEVELS = [
    {
      name: 'Substrate Array',
      width: 2400,
      height: 620,
      spawn: { x: 80, y: 380 },
      goal: { x: 2210, y: 200 },
      platforms: [
        { x: 0, y: 460, w: 380, h: 160, type: 'solid' },
        { x: 450, y: 410, w: 180, h: 22, type: 'bridge' },
        { x: 700, y: 350, w: 220, h: 26, type: 'solid' },
        { x: 980, y: 350, w: 170, h: 22, type: 'cool' },
        { x: 1220, y: 310, w: 160, h: 22, type: 'bridge' },
        { x: 1450, y: 270, w: 220, h: 26, type: 'solid' },
        { x: 1730, y: 330, w: 170, h: 22, type: 'moving', vx: 0, vy: -1, range: 90, speed: 65 },
        { x: 1960, y: 260, w: 120, h: 22, type: 'bridge' },
        { x: 2130, y: 260, w: 270, h: 360, type: 'solid' },
        // Optional high bonus ledge
        { x: 760, y: 210, w: 130, h: 18, type: 'bridge' },
      ],
      photons: [
        { x: 260, y: 415 }, { x: 540, y: 355 }, { x: 780, y: 300 },
        { x: 825, y: 165 }, { x: 1065, y: 300 }, { x: 1300, y: 255 },
        { x: 1560, y: 220 }, { x: 1815, y: 190 }, { x: 2020, y: 210 },
      ],
      lasers: [
        { x: 1540, y: 120, w: 14, h: 150, period: 2.8, phase: 0, activeRatio: 0.45 },
      ],
      checkpoints: [
        { x: 1065, y: 350 },
      ],
      assemblies: [
        { x: 540, y: 270 },
        { x: 1300, y: 170 },
      ],
      heatSources: [
        { x: 260, y: 360 },
        { x: 825, y: 260 },
        { x: 1120, y: 280 },
        { x: 1620, y: 210 },
        { x: 2020, y: 170 },
      ],
      cracks: [],
    },
    {
      name: 'Micro-Bridge Cavity',
      width: 2850,
      height: 660,
      spawn: { x: 75, y: 420 },
      goal: { x: 2670, y: 170 },
      platforms: [
        { x: 0, y: 480, w: 280, h: 180, type: 'solid' },
        { x: 340, y: 420, w: 130, h: 22, type: 'bridge' },
        // Split lower moving shuttle & upper high bridge
        { x: 540, y: 440, w: 130, h: 22, type: 'moving', vx: 1, vy: 0, range: 95, speed: 85 },
        { x: 520, y: 290, w: 130, h: 20, type: 'bridge' },
        { x: 720, y: 240, w: 140, h: 20, type: 'cool' },
        // Mid cavity hub
        { x: 890, y: 360, w: 190, h: 26, type: 'cool' },
        { x: 1140, y: 360, w: 150, h: 22, type: 'hot' },
        { x: 1150, y: 210, w: 130, h: 18, type: 'bridge' },
        { x: 1360, y: 290, w: 140, h: 22, type: 'bridge' },
        // Alternating moving kiln-car pair
        { x: 1560, y: 360, w: 120, h: 20, type: 'moving', vx: 0, vy: -1, range: 85, speed: 80 },
        { x: 1740, y: 270, w: 180, h: 26, type: 'solid' },
        { x: 1980, y: 350, w: 140, h: 22, type: 'cool' },
        { x: 2180, y: 300, w: 140, h: 22, type: 'moving', vx: 0, vy: -1, range: 105, speed: 90 },
        { x: 2370, y: 230, w: 120, h: 20, type: 'bridge' },
        { x: 2540, y: 230, w: 310, h: 430, type: 'solid' },
      ],
      photons: [
        { x: 220, y: 435 }, { x: 405, y: 365 }, { x: 585, y: 240 },
        { x: 790, y: 190 }, { x: 985, y: 310 }, { x: 1215, y: 165 },
        { x: 1430, y: 235 }, { x: 1620, y: 240 }, { x: 1830, y: 220 },
        { x: 2050, y: 295 }, { x: 2250, y: 180 }, { x: 2430, y: 180 },
      ],
      lasers: [
        { x: 960, y: 190, w: 14, h: 170, period: 2.5, phase: 0.2, activeRatio: 0.48 },
        { x: 1790, y: 100, w: 14, h: 170, period: 2.2, phase: 1.0, activeRatio: 0.45 },
        { x: 1870, y: 100, w: 14, h: 170, period: 2.2, phase: 2.1, activeRatio: 0.45 },
      ],
      checkpoints: [
        { x: 985, y: 360 },
        { x: 2050, y: 350 },
      ],
      assemblies: [
        { x: 405, y: 270 },
        { x: 790, y: 140 },
        { x: 1215, y: 130 },
        { x: 1620, y: 170 },
        { x: 2250, y: 120 },
      ],
      heatSources: [
        { x: 405, y: 330 },
        { x: 985, y: 280 },
        { x: 1215, y: 290 },
        { x: 1830, y: 200 },
        { x: 2430, y: 160 },
      ],
      cracks: [
        { x: 160, y: 480, w: 46 },
        { x: 380, y: 420, w: 42 },
        { x: 560, y: 290, w: 44 },
        { x: 1405, y: 290, w: 46 },
        { x: 1775, y: 270, w: 48 },
        { x: 2595, y: 230, w: 52 },
      ],
    },
    {
      name: 'Focal Plane Core',
      width: 2850,
      height: 660,
      spawn: { x: 75, y: 440 },
      goal: { x: 2670, y: 180 },
      platforms: [
        { x: 0, y: 500, w: 280, h: 160, type: 'solid' },
        { x: 350, y: 440, w: 130, h: 22, type: 'hot' },
        { x: 550, y: 380, w: 130, h: 22, type: 'bridge' },
        { x: 760, y: 320, w: 170, h: 26, type: 'cool' },
        { x: 1010, y: 320, w: 140, h: 22, type: 'moving', vx: 1, vy: 0, range: 115, speed: 100 },
        { x: 1330, y: 260, w: 130, h: 22, type: 'bridge' },
        { x: 1530, y: 320, w: 150, h: 22, type: 'hot' },
        { x: 1750, y: 260, w: 180, h: 26, type: 'cool' },
        { x: 2010, y: 260, w: 130, h: 22, type: 'bridge' },
        { x: 2220, y: 320, w: 140, h: 22, type: 'moving', vx: 0, vy: -1, range: 120, speed: 95 },
        { x: 2480, y: 240, w: 370, h: 420, type: 'solid' },
      ],
      photons: [
        { x: 210, y: 455 }, { x: 415, y: 385 }, { x: 615, y: 325 },
        { x: 845, y: 270 }, { x: 1080, y: 265 }, { x: 1395, y: 205 },
        { x: 1605, y: 265 }, { x: 1840, y: 210 }, { x: 2075, y: 205 },
        { x: 2290, y: 200 }, { x: 2560, y: 190 },
      ],
      lasers: [
        { x: 610, y: 210, w: 14, h: 170, period: 2.1, phase: 0, activeRatio: 0.48 },
        { x: 1390, y: 90, w: 14, h: 170, period: 2.0, phase: 0.7, activeRatio: 0.5 },
        { x: 1820, y: 90, w: 14, h: 170, period: 1.9, phase: 0.3, activeRatio: 0.45 },
        { x: 1890, y: 90, w: 14, h: 170, period: 1.9, phase: 1.2, activeRatio: 0.45 },
        { x: 2070, y: 90, w: 14, h: 170, period: 2.2, phase: 0.5, activeRatio: 0.48 },
      ],
      checkpoints: [
        { x: 845, y: 320 },
        { x: 1840, y: 260 },
      ],
      assemblies: [
        { x: 615, y: 220 },
        { x: 1220, y: 160 },
        { x: 2075, y: 120 },
      ],
      heatSources: [
        { x: 415, y: 340 },
        { x: 960, y: 260 },
        { x: 1395, y: 175 },
        { x: 1605, y: 245 },
        { x: 2560, y: 150 },
      ],
      cracks: [
        { x: 155, y: 500, w: 48 },
        { x: 1790, y: 260, w: 44 },
        { x: 2550, y: 240, w: 52 },
      ],
    },
  ];

  // Runtime State
  let mode = 'title'; // title | playing | clear | victory | gameover
  let stageIndex = 0;
  let score = 0;
  let totalPhotonsCollected = 0;
  let totalPhotonsAll = LEVELS.reduce((acc, l) => acc + l.photons.length, 0);
  let level = null;
  let time = 0;
  let lastTs = 0;
  let camX = 0;
  let camY = 0;
  let shake = 0;
  let particles = [];
  let pings = [];
  let floats = [];
  let bgStars = Array.from({ length: 48 }, () => ({
    x: Math.random() * 1400,
    y: Math.random() * 540,
    r: 1 + Math.random() * 2.2,
    a: 0.12 + Math.random() * 0.25,
    s: 0.15 + Math.random() * 0.35,
  }));
  const wind = {
    active: false,
    dir: 1,
    strength: 0,
    streaks: Array.from({ length: 14 }, () => ({
      x: Math.random() * VW,
      y: 40 + Math.random() * (VH - 80),
      len: 60 + Math.random() * 90,
      sp: 340 + Math.random() * 220,
    })),
  };

  const player = {
    x: 0,
    y: 0,
    w: 32,
    h: 32,
    vx: 0,
    vy: 0,
    facing: 1,
    onGround: false,
    coyote: 0,
    jumpBuffer: 0,
    dashTimer: 0,
    dashCooldown: 0,
    dashDir: 1,
    temp: 24, // 0..100
    hp: 3,
    invuln: 0,
    squashX: 1,
    squashY: 1,
    checkpoint: { x: 80, y: 380 },
    trail: [],
    coolTick: 0,
  };

  // Input State
  const keys = {
    left: false,
    right: false,
    jump: false,
    jumpPressed: false,
    dashPressed: false,
  };

  // Mouse Radiant Sensor State
  const mouse = {
    x: VW * 0.65,
    y: VH * 0.45,
    down: false,
    active: false,
    scanTick: 0,
    beamLength: 240,
  };

  function updateMousePos(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = VW / rect.width;
    const scaleY = VH / rect.height;
    mouse.x = Math.max(0, Math.min(VW, (e.clientX - rect.left) * scaleX));
    mouse.y = Math.max(0, Math.min(VH, (e.clientY - rect.top) * scaleY));
    mouse.active = true;
  }

  canvas.addEventListener('pointermove', updateMousePos);
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || mode !== 'playing') return;
    updateMousePos(e);
    mouse.down = true;
    sfx.scan();
  });
  window.addEventListener('pointerup', () => {
    mouse.down = false;
  });

  function handleKey(e, down) {
    const k = e.code;
    if (['ArrowLeft', 'KeyA'].includes(k)) keys.left = down;
    if (['ArrowRight', 'KeyD'].includes(k)) keys.right = down;
    if (['Space', 'ArrowUp', 'KeyW'].includes(k)) {
      if (down && !keys.jump) keys.jumpPressed = true;
      keys.jump = down;
      if (mode === 'playing') e.preventDefault();
    }
    if (['ShiftLeft', 'ShiftRight', 'KeyX', 'KeyK'].includes(k)) {
      if (down) keys.dashPressed = true;
    }
    if (down && (k === 'KeyP' || k === 'Escape')) {
      if (mode === 'playing') setMode('paused');
      else if (mode === 'paused') setMode('playing');
    }
    if (down && k === 'KeyR' && (mode === 'playing' || mode === 'paused')) {
      loadStage(stageIndex, false);
      setMode('playing');
    }
    if (down && k === 'KeyM') {
      sfx.toggleMute();
    }
  }

  window.addEventListener('keydown', (e) => handleKey(e, true));
  window.addEventListener('keyup', (e) => handleKey(e, false));

  // Touch bindings
  function bindTouch(id, onDown, onUp) {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      onDown();
    });
    el.addEventListener('pointerup', (e) => {
      e.preventDefault();
      if (onUp) onUp();
    });
    el.addEventListener('pointercancel', () => {
      if (onUp) onUp();
    });
  }
  bindTouch('tLeft', () => { keys.left = true; }, () => { keys.left = false; });
  bindTouch('tRight', () => { keys.right = true; }, () => { keys.right = false; });
  bindTouch('tJump', () => { keys.jump = true; keys.jumpPressed = true; }, () => { keys.jump = false; });
  bindTouch('tDash', () => { keys.dashPressed = true; });

  // Button listeners
  btnStart.addEventListener('click', () => {
    score = 0;
    totalPhotonsCollected = 0;
    stageIndex = 0;
    player.hp = 3;
    loadStage(0, true);
    setMode('playing');
  });

  btnNext.addEventListener('click', () => {
    stageIndex += 1;
    if (stageIndex >= LEVELS.length) {
      setMode('victory');
    } else {
      loadStage(stageIndex, true);
      setMode('playing');
    }
  });

  btnPlayAgain.addEventListener('click', () => {
    score = 0;
    totalPhotonsCollected = 0;
    stageIndex = 0;
    player.hp = 3;
    loadStage(0, true);
    setMode('playing');
  });

  btnRetry.addEventListener('click', () => {
    player.hp = 3;
    loadStage(stageIndex, true);
    setMode('playing');
  });

  btnPause.addEventListener('click', () => {
    if (mode === 'playing') setMode('paused');
    else if (mode === 'paused') setMode('playing');
  });
  btnResume.addEventListener('click', () => setMode('playing'));
  btnPauseRestart.addEventListener('click', () => {
    loadStage(stageIndex, false);
    setMode('playing');
  });
  btnMute.addEventListener('click', () => sfx.toggleMute());
  btnRestart.addEventListener('click', () => {
    if (mode === 'playing' || mode === 'paused') {
      loadStage(stageIndex, false);
      setMode('playing');
    }
  });

  function setMode(next) {
    mode = next;
    overlayTitle.classList.toggle('hidden', next !== 'title');
    overlayPause.classList.toggle('hidden', next !== 'paused');
    overlayClear.classList.toggle('hidden', next !== 'clear');
    overlayVictory.classList.toggle('hidden', next !== 'victory');
    overlayGameOver.classList.toggle('hidden', next !== 'gameover');
    hud.classList.toggle('hidden', next === 'title');
    const isTouch = window.matchMedia('(max-width: 720px)').matches;
    touchControls.classList.toggle('hidden', !(next === 'playing' && isTouch));

    if (next === 'clear') {
      document.getElementById('clearTitle').textContent = `Stage 0${stageIndex + 1} Complete`;
      document.getElementById('clearPhotons').textContent = `${level.collected}/${level.photons.length}`;
      document.getElementById('clearTemp').textContent = `${Math.round(player.temp)}%`;
      document.getElementById('clearScore').textContent = `${score}`;
    } else if (next === 'victory') {
      document.getElementById('victoryScore').textContent = `${score}`;
      document.getElementById('victoryPhotons').textContent = `${totalPhotonsCollected}/${totalPhotonsAll}`;
    } else if (next === 'gameover') {
      document.getElementById('overScore').textContent = `${score}`;
      document.getElementById('overStage').textContent = `0${stageIndex + 1}/0${LEVELS.length}`;
    }
  }

  function loadStage(idx, resetHp) {
    const src = LEVELS[idx];
    level = {
      name: src.name,
      width: src.width,
      height: src.height,
      spawn: { ...src.spawn },
      goal: { ...src.goal },
      platforms: src.platforms.map((p) => ({
        ...p,
        baseX: p.x,
        baseY: p.y,
        dip: 0,
        dx: 0,
        dy: 0,
      })),
      photons: src.photons.map((pt, i) => ({
        x: pt.x,
        y: pt.y,
        homeX: pt.x,
        collected: false,
        phase: i * 0.7,
      })),
      lasers: src.lasers.map((l) => ({ ...l, active: false })),
      checkpoints: src.checkpoints.map((c) => ({ ...c, active: false })),
      assemblies: (src.assemblies || []).map((a) => ({
        x: a.x,
        y: a.y,
        charge: 0,
        locked: false,
        hit: false,
      })),
      heatSources: (src.heatSources || []).map((h) => ({
        x: h.x,
        y: h.y,
        reveal: 0,
        found: false,
      })),
      cracks: (src.cracks || []).map((c) => ({ ...c })),
      collected: 0,
    };
    player.checkpoint = { ...src.spawn };
    if (resetHp) player.hp = 3;
    respawnPlayer(true);
    particles = [];
    camX = 0;
    camY = 0;
    updateHud();
  }

  function respawnPlayer(fullReset = false) {
    player.x = player.checkpoint.x;
    player.y = player.checkpoint.y;
    player.vx = 0;
    player.vy = 0;
    player.onGround = false;
    player.dashTimer = 0;
    player.dashCooldown = 0;
    player.temp = fullReset ? 24 : 30;
    player.invuln = 1.0;
    player.trail = [];
    player.squashX = 1;
    player.squashY = 1;
  }

  function spawnFloat(x, y, text, color = '#fbbf24') {
    floats.push({ x, y, text, color, life: 0.9, maxLife: 0.9 });
  }

  function spawnParticles(x, y, count, color, speed = 160, size = 3.5) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.3 + Math.random() * 0.9) * speed;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 40,
        life: 0.3 + Math.random() * 0.35,
        maxLife: 0.65,
        color,
        size: size * (0.6 + Math.random() * 0.7),
      });
    }
  }

  function hurtPlayer(reason = 'overload') {
    if (player.invuln > 0) return;
    sfx.hurt();
    shake = 10;
    player.hp -= 1;
    spawnParticles(player.x + player.w / 2, player.y + player.h / 2, 22, '#fb7185', 220, 4.5);
    if (player.hp <= 0) {
      updateHud();
      setMode('gameover');
    } else {
      respawnPlayer(false);
      updateHud();
    }
    if (reason === 'fall') {
      player.temp = 26;
    }
  }

  function aabb(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function updateHud() {
    if (!level) return;
    hudStage.textContent = `0${stageIndex + 1}/0${LEVELS.length}`;
    const mapped = level.heatSources.filter((h) => h.found).length;
    hudHeatMap.textContent = `${mapped}/${level.heatSources.length}`;
    hudScore.textContent = `${score}`;

    // Level progress bar
    const prog = Math.max(0, Math.min(100, ((player.x - level.spawn.x) / Math.max(1, level.goal.x - level.spawn.x)) * 100));
    if (progressFill) progressFill.style.width = `${prog}%`;

    // Sensor direction (angle in degrees + rotating arrow)
    const originWX = player.x + player.w / 2;
    const originWY = player.y + 4;
    const angRad = mouse.active
      ? Math.atan2((mouse.y + camY) - originWY, (mouse.x + camX) - originWX)
      : (player.facing === 1 ? 0 : Math.PI);
    const deg = Math.round(((angRad * 180) / Math.PI + 360) % 360);
    if (hudAimDeg) hudAimDeg.textContent = `${deg}°`;
    if (hudAimArrow) hudAimArrow.style.transform = `rotate(${deg}deg)`;

    // Player status indicator
    if (hudStatus) {
      let label = 'NOMINAL';
      let cls = 'value status-ok';
      if (player.dashTimer > 0) {
        label = 'DASHING';
        cls = 'value status-warm';
      } else if (player.invuln > 0.1) {
        label = 'SHIELDED';
        cls = 'value status-cool';
      } else if (player.temp >= 75) {
        label = 'OVERHEAT';
        cls = 'value status-hot';
      } else if (player.temp >= 48) {
        label = 'WARM';
        cls = 'value status-warm';
      }
      hudStatus.textContent = label;
      hudStatus.className = cls;
    }

    const t = Math.round(player.temp);
    hudTemp.textContent = `${t}%`;
    tempFill.style.width = `${Math.max(4, Math.min(100, t))}%`;
    hpPips.forEach((pip, i) => {
      pip.classList.toggle('active', i < player.hp);
    });
  }

  function update(dt) {
    time += dt;
    if (shake > 0) shake = Math.max(0, shake - dt * 28);

    // Update particles always
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 420 * dt;
    }

    // Update jump ping rings
    for (let i = pings.length - 1; i >= 0; i--) {
      const pg = pings[i];
      pg.life -= dt;
      if (pg.life <= 0) {
        pings.splice(i, 1);
        continue;
      }
      pg.r += 110 * dt;
    }

    // Update floating feedback texts
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i];
      f.life -= dt;
      if (f.life <= 0) {
        floats.splice(i, 1);
        continue;
      }
      f.y -= 42 * dt;
    }

    // Ambient sparks from glowing thermal crack lines
    if (mode === 'playing' && level && level.cracks) {
      for (const c of level.cracks) {
        if (Math.random() < dt * 3.5) {
          spawnParticles(c.x + Math.random() * c.w, c.y + 2, 1, '#fb923c', 55, 2.2);
        }
      }
    }

    if (mode !== 'playing' || !level) return;

    // Update moving platforms & bridge dips
    for (const pl of level.platforms) {
      const prevX = pl.x;
      const prevY = pl.y;
      if (pl.type === 'moving') {
        const s = Math.sin(time * (pl.speed / pl.range)) * pl.range;
        pl.x = pl.baseX + (pl.vx || 0) * s;
        pl.y = pl.baseY + (pl.vy || 0) * s;
      }
      pl.dx = pl.x - prevX;
      pl.dy = pl.y - prevY;
      pl.dip *= 0.84;
    }

    // Two-Node Bolometer differential detection of hidden heat sources
    const nodeAX = player.x - 16;
    const nodeAY = player.y + player.h / 2 - 2;
    const nodeBX = player.x + player.w + 16;
    const nodeBY = player.y + player.h / 2 - 2;
    let bestA = 0;
    let bestB = 0;
    const detectRange = 250;

    for (const hs of level.heatSources) {
      const distA = Math.hypot(hs.x - nodeAX, hs.y - nodeAY);
      const distB = Math.hypot(hs.x - nodeBX, hs.y - nodeBY);
      const sigA = Math.max(0, 1 - distA / detectRange);
      const sigB = Math.max(0, 1 - distB / detectRange);
      if (!hs.found) {
        bestA = Math.max(bestA, sigA);
        bestB = Math.max(bestB, sigB);
        const avg = (sigA + sigB) * 0.5;
        if (avg > 0.32) {
          hs.reveal = Math.min(1, hs.reveal + dt * (0.45 + avg * 1.1));
          if (hs.reveal >= 1) {
            hs.found = true;
            score += 300;
            sfx.checkpoint();
            spawnParticles(hs.x, hs.y, 24, '#fb923c', 200, 4);
          }
        }
      }
    }
    player.nodeASignal = bestA;
    player.nodeBSignal = bestB;

    // Periodic kiln wind gusts pushing lightweight IR photon tokens
    const windPeriod = 7.5;
    const windPhase = time % windPeriod;
    const cycleIdx = Math.floor(time / windPeriod);
    const wasWind = wind.active;
    wind.active = windPhase > 4.6;
    if (wind.active && !wasWind) sfx.wind();
    wind.dir = (cycleIdx % 2 === 0) ? 1 : -1;
    wind.strength = wind.active ? Math.min(1, (windPhase - 4.6) * 3) : 0;

    if (wind.active) {
      for (const s of wind.streaks) {
        s.x += wind.dir * s.sp * dt;
        if (s.x > VW + 120) s.x = -120;
        if (s.x < -120) s.x = VW + 120;
      }
      // Push lightweight uncollected IR photons across unguarded platforms
      for (const pt of level.photons) {
        if (pt.collected) continue;
        pt.x += wind.dir * 52 * wind.strength * dt;
        if (pt.x > pt.homeX + 58) pt.x = pt.homeX + 58;
        if (pt.x < pt.homeX - 58) pt.x = pt.homeX - 58;
      }
      // Gentle airborne nudge on player
      if (!player.onGround && player.dashTimer <= 0) {
        player.vx += wind.dir * 95 * wind.strength * dt;
      }
    } else {
      // Gently settle photons back toward equilibrium between gusts
      for (const pt of level.photons) {
        if (pt.collected) continue;
        pt.x += (pt.homeX - pt.x) * Math.min(1, dt * 0.7);
      }
    }

    // Update lasers
    for (const l of level.lasers) {
      const cyc = ((time + l.phase) % l.period) / l.period;
      l.active = cyc < l.activeRatio;
      l.warning = !l.active && cyc > l.activeRatio - 0.14 || (!l.active && cyc > 0.84);
    }

    // Timers
    if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt);
    if (player.dashCooldown > 0) player.dashCooldown = Math.max(0, player.dashCooldown - dt);
    if (player.coyote > 0) player.coyote -= dt;
    if (player.jumpBuffer > 0) player.jumpBuffer -= dt;

    if (keys.jumpPressed) {
      player.jumpBuffer = JUMP_BUFFER;
      keys.jumpPressed = false;
    }

    // Dash trigger
    if (keys.dashPressed) {
      keys.dashPressed = false;
      if (player.dashCooldown <= 0 && player.temp < 92) {
        player.dashTimer = DASH_DURATION;
        player.dashCooldown = DASH_COOLDOWN;
        player.dashDir = (keys.left ? -1 : keys.right ? 1 : player.facing);
        player.temp = Math.min(100, player.temp + 6);
        player.squashX = 1.35;
        player.squashY = 0.72;
        sfx.dash();
        spawnParticles(player.x + player.w / 2, player.y + player.h / 2, 10, '#fbbf24', 150, 3);
      }
    }

    // Movement
    if (player.dashTimer > 0) {
      player.dashTimer -= dt;
      player.vx = player.dashDir * DASH_SPEED;
      player.vy = 0;
      player.trail.push({ x: player.x, y: player.y, alpha: 0.7 });
    } else {
      let dir = 0;
      if (keys.left) dir -= 1;
      if (keys.right) dir += 1;
      if (dir !== 0) {
        player.facing = dir;
        player.vx += dir * MOVE_ACCEL * dt;
      } else {
        player.vx *= player.onGround ? FRICTION : AIR_DRAG;
      }
      if (Math.abs(player.vx) > MAX_SPEED) {
        player.vx = Math.sign(player.vx) * MAX_SPEED;
      }
      if (Math.abs(player.vx) < 4) player.vx = 0;

      // Variable jump height
      player.vy += GRAVITY * dt;
      if (!keys.jump && player.vy < -210) {
        player.vy *= 0.88;
      }
    }

    // Jump execution (coyote + buffer)
    if (player.jumpBuffer > 0 && player.coyote > 0) {
      player.vy = JUMP_VEL;
      player.onGround = false;
      player.coyote = 0;
      player.jumpBuffer = 0;
      player.dashTimer = 0;
      player.squashX = 0.74;
      player.squashY = 1.3;
      sfx.jump();
      pings.push({
        x: player.x + player.w / 2,
        y: player.y + player.h,
        r: 8,
        life: 0.32,
        maxLife: 0.32,
        color: tempColor(player.temp),
      });
      spawnParticles(player.x + player.w / 2, player.y + player.h, 6, '#38bdf8', 90, 2.5);
    }

    // Move & resolve X
    player.x += player.vx * dt;
    player.x = Math.max(0, Math.min(level.width - player.w, player.x));
    for (const pl of level.platforms) {
      const box = { x: pl.x, y: pl.y + pl.dip, w: pl.w, h: pl.h };
      if (aabb(player, box)) {
        if (player.vx > 0) player.x = box.x - player.w;
        else if (player.vx < 0) player.x = box.x + box.w;
        player.vx = 0;
      }
    }

    // Move & resolve Y
    const wasGround = player.onGround;
    player.onGround = false;
    player.y += player.vy * dt;
    let standingPlatform = null;

    for (const pl of level.platforms) {
      const box = { x: pl.x, y: pl.y + pl.dip, w: pl.w, h: pl.h };
      if (aabb(player, box)) {
        if (player.vy >= 0 && player.y + player.h - player.vy * dt <= box.y + 18) {
          player.y = box.y - player.h;
          if (!wasGround && player.vy > 220) {
            player.squashX = 1.24;
            player.squashY = 0.78;
            if (pl.type === 'bridge') pl.dip = 6;
          }
          player.vy = 0;
          player.onGround = true;
          standingPlatform = pl;
          if (pl.type === 'moving') {
            player.x += pl.dx;
          }
        } else if (player.vy < 0 && player.y - player.vy * dt >= box.y + box.h - 14) {
          player.y = box.y + box.h;
          player.vy = 0;
        }
      }
    }

    if (player.onGround) {
      player.coyote = COYOTE_TIME;
    }

    // Thermal physics based on surface
    if (standingPlatform && standingPlatform.type === 'cool') {
      player.temp = Math.max(12, player.temp - 34 * dt);
      player.coolTick += dt;
      if (player.coolTick > 0.14) {
        player.coolTick = 0;
        spawnParticles(player.x + Math.random() * player.w, player.y + player.h, 1, '#38bdf8', 50, 2.5);
        if (player.temp > 15) sfx.cool();
      }
    } else if (standingPlatform && standingPlatform.type === 'hot') {
      player.temp += 30 * dt;
      if (Math.random() < 0.35) {
        spawnParticles(player.x + Math.random() * player.w, player.y + player.h, 1, '#fb7185', 60, 2.5);
      }
    } else {
      // Gentle ambient drift toward room temp (24%)
      if (player.temp > 24) player.temp = Math.max(24, player.temp - 3.5 * dt);
    }

    if (player.temp >= 100) {
      hurtPlayer('overload');
      return;
    }

    // Pit fall
    if (player.y > level.height + 60) {
      hurtPlayer('fall');
      return;
    }

    // Radiant Sensor (mouse aim + click to fire IR scan beam)
    if (mouse.down && player.temp < 95) {
      const originX = player.x + player.w / 2;
      const originY = player.y + player.h / 2 - 4;
      const targetWX = mouse.x + camX;
      const targetWY = mouse.y + camY;
      const angle = Math.atan2(targetWY - originY, targetWX - originX);
      const bx = Math.cos(angle);
      const by = Math.sin(angle);
      const len = mouse.beamLength;

      player.temp = Math.min(98, player.temp + 8 * dt);
      mouse.scanTick += dt;
      if (mouse.scanTick > 0.12) {
        mouse.scanTick = 0;
        const tipX = originX + bx * (len * 0.85);
        const tipY = originY + by * (len * 0.85);
        spawnParticles(tipX, tipY, 2, '#fbbf24', 70, 2.2);
      }

      // Harvest IR photons along the radiant sensor beam
      for (const pt of level.photons) {
        if (pt.collected) continue;
        const px = pt.x - originX;
        const py = pt.y - originY;
        const proj = px * bx + py * by;
        if (proj > 0 && proj < len) {
          const perp = Math.abs(px * by - py * bx);
          if (perp < 22) {
            pt.collected = true;
            level.collected += 1;
            totalPhotonsCollected += 1;
            score += 100;
            player.temp = Math.min(96, player.temp + 3);
            sfx.photon();
            spawnParticles(pt.x, pt.y, 12, '#fbbf24', 140, 3);
          }
        }
      }

      // Reset hit highlight on assemblies each frame
      for (const asm of level.assemblies) asm.hit = false;

      // Briefly disrupt lasers hit by the radiant beam
      for (const l of level.lasers) {
        if (!l.active) continue;
        const lx = l.x + l.w / 2 - originX;
        const ly = l.y + l.h / 2 - originY;
        const proj = lx * bx + ly * by;
        if (proj > 0 && proj < len) {
          const perp = Math.abs(lx * by - ly * bx);
          if (perp < 28) {
            l.active = false;
            spawnParticles(l.x + l.w / 2, l.y + l.h / 2, 4, '#2dd4bf', 110, 2.5);
          }
        }
      }

      // Charge / lock targetable bolometer assemblies hit by the beam
      for (const asm of level.assemblies) {
        if (asm.locked) continue;
        const ax = asm.x - originX;
        const ay = asm.y - originY;
        const proj = ax * bx + ay * by;
        if (proj > 0 && proj < len) {
          const perp = Math.abs(ax * by - ay * bx);
          if (perp < 26) {
            asm.hit = true;
            asm.charge = Math.min(1, asm.charge + dt * 1.15);
            if (asm.charge >= 1) {
              asm.locked = true;
              score += 250;
              sfx.checkpoint();
              spawnParticles(asm.x, asm.y, 20, '#2dd4bf', 190, 3.8);
              spawnFloat(asm.x, asm.y - 24, '+250 LOCKED', '#2dd4bf');
            }
          }
        }
      }

      // Reveal hidden heat sources when the radiant sensor beam is aimed at them
      for (const hs of level.heatSources) {
        if (hs.found) continue;
        const hx = hs.x - originX;
        const hy = hs.y - originY;
        const proj = hx * bx + hy * by;
        if (proj > 0 && proj < len) {
          const perp = Math.abs(hx * by - hy * bx);
          if (perp < 28) {
            hs.reveal = Math.min(1, hs.reveal + dt * 1.35);
            if (Math.random() < 0.3) {
              spawnParticles(hs.x, hs.y, 1, '#fb923c', 65, 2.5);
            }
            if (hs.reveal >= 1) {
              hs.found = true;
              score += 300;
              sfx.heatLock();
              spawnParticles(hs.x, hs.y, 24, '#fb923c', 200, 4);
              spawnFloat(hs.x, hs.y - 22, '+300 MAPPED', '#fb923c');
            }
          }
        }
      }
    } else {
      for (const asm of level.assemblies) asm.hit = false;
    }

    // Collect IR Photons
    for (const pt of level.photons) {
      if (pt.collected) continue;
      const dx = (player.x + player.w / 2) - pt.x;
      const dy = (player.y + player.h / 2) - pt.y;
      if (dx * dx + dy * dy < 28 * 28) {
        pt.collected = true;
        level.collected += 1;
        totalPhotonsCollected += 1;
        score += 100;
        player.temp = Math.min(96, player.temp + 4);
        sfx.photon();
        spawnParticles(pt.x, pt.y, 12, '#fbbf24', 140, 3);
      }
    }

    // Targetable Bolometer Assemblies
    for (const asm of level.assemblies) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 4 + asm.x * 0.02);
      ctx.save();
      ctx.translate(asm.x, asm.y);

      // Outer calibration ring
      ctx.strokeStyle = asm.locked ? '#2dd4bf' : (asm.hit ? '#fbbf24' : 'rgba(248, 250, 252, 0.35)');
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.stroke();

      // Charge progress arc
      if (asm.charge > 0 && !asm.locked) {
        ctx.strokeStyle = '#2dd4bf';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, 22, -Math.PI / 2, -Math.PI / 2 + asm.charge * Math.PI * 2);
        ctx.stroke();
      }

      // Ceramic diamond assembly core
      ctx.rotate(Math.PI / 4);
      ctx.shadowColor = asm.locked ? '#2dd4bf' : '#fbbf24';
      ctx.shadowBlur = asm.locked ? 18 : (asm.hit ? 16 : 6 + pulse * 4);
      ctx.fillStyle = asm.locked ? '#134e4a' : '#1f1614';
      ctx.fillRect(-10, -10, 20, 20);
      ctx.strokeStyle = asm.locked ? '#5eead4' : '#fbbf24';
      ctx.lineWidth = 2;
      ctx.strokeRect(-10, -10, 20, 20);
      ctx.fillStyle = asm.locked ? '#2dd4bf' : '#fde68a';
      ctx.fillRect(-4, -4, 8, 8);
      ctx.restore();
    }

    // Checkpoints
    for (const cp of level.checkpoints) {
      if (cp.active) continue;
      const box = { x: cp.x - 18, y: cp.y - 54, w: 36, h: 54 };
      if (aabb(player, box)) {
        cp.active = true;
        player.checkpoint = { x: cp.x - player.w / 2, y: cp.y - player.h - 4 };
        score += 150;
        sfx.checkpoint();
        spawnParticles(cp.x, cp.y - 36, 16, '#2dd4bf', 150, 3.5);
      }
    }

    // Thermal Crack Lines (dangerous kiln fissures)
    for (const c of level.cracks) {
      if (player.dashTimer > 0) continue; // Can dash safely over cracks
      const crackBox = { x: c.x + 4, y: c.y - 8, w: c.w - 8, h: 12 };
      if (aabb(player, crackBox)) {
        player.temp += 45;
        sfx.crack();
        spawnFloat(player.x + player.w / 2, player.y - 10, 'CRACK!', '#fb7185');
        hurtPlayer('crack');
        return;
      }
    }

    // Lasers
    for (const l of level.lasers) {
      if (!l.active) continue;
      if (player.dashTimer > 0) continue; // Thermal dash briefly phases through beam
      if (aabb(player, l)) {
        player.temp += 50;
        hurtPlayer('laser');
        return;
      }
    }

    // Goal terminal
    const goalBox = { x: level.goal.x - 24, y: level.goal.y - 16, w: 58, h: 76 };
    const mappedCount = level.heatSources.filter((h) => h.found).length;
    const objectiveMet = stageIndex !== 0 || mappedCount >= level.heatSources.length;
    if (aabb(player, goalBox) && objectiveMet) {
      score += 300 + level.collected * 25;
      sfx.clear();
      spawnParticles(level.goal.x + 12, level.goal.y + 24, 30, '#2dd4bf', 240, 4.5);
      setMode('clear');
      updateHud();
      return;
    }

    // Relax squash & stretch
    player.squashX += (1 - player.squashX) * Math.min(1, dt * 14);
    player.squashY += (1 - player.squashY) * Math.min(1, dt * 14);

    // Trail decay
    for (let i = player.trail.length - 1; i >= 0; i--) {
      player.trail[i].alpha -= dt * 4;
      if (player.trail[i].alpha <= 0) player.trail.splice(i, 1);
    }

    // Camera follow with look-ahead
    const targetX = player.x + player.w / 2 + player.facing * 70 - VW / 2;
    const targetY = player.y - VH * 0.56;
    camX += (Math.max(0, Math.min(level.width - VW, targetX)) - camX) * Math.min(1, dt * 6);
    camY += (Math.max(-40, Math.min(level.height - VH, targetY)) - camY) * Math.min(1, dt * 5);

    updateHud();
  }

  function tempColor(t) {
    if (t < 45) return '#38bdf8'; // cool cyan
    if (t < 75) return '#fbbf24'; // warm gold
    return '#fb7185'; // hot coral
  }

  function drawBackground() {
    // Deep pottery kiln chamber gradient
    const grad = ctx.createLinearGradient(0, 0, 0, VH);
    grad.addColorStop(0, '#140a08');
    grad.addColorStop(0.55, '#1f0e0a');
    grad.addColorStop(1, '#2d120a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VW, VH);

    // Parallax firebrick courses
    const bw = 64;
    const bh = 28;
    const brickOx = -((camX * 0.2) % (bw * 2));
    const brickOy = -((camY * 0.15) % (bh * 2));
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.lineWidth = 1.5;
    for (let row = -1; row < Math.ceil(VH / bh) + 2; row++) {
      const y = row * bh + brickOy;
      const offset = (row % 2 === 0) ? 0 : bw / 2;
      for (let col = -2; col < Math.ceil(VW / bw) + 3; col++) {
        const x = col * bw + offset + brickOx;
        const shade = ((row * 7 + col * 13) & 3) * 0.015;
        ctx.fillStyle = `rgba(92, 46, 32, ${0.14 + shade})`;
        ctx.fillRect(x + 1, y + 1, bw - 2, bh - 2);
        ctx.strokeRect(x, y, bw, bh);
      }
    }

    // Parallax arched kiln chamber pillars & glowing furnaces
    const baySpacing = 320;
    const bayStart = -((camX * 0.35) % baySpacing) - baySpacing;
    for (let bx = bayStart; bx < VW + baySpacing; bx += baySpacing) {
      const furnaceX = bx + 110;
      const furnaceW = 110;
      const furnaceY = 250;
      const furnaceH = 290;
      const flicker = 0.85 + 0.15 * Math.sin(time * 5.2 + bx * 0.03) * Math.sin(time * 11.7 + bx);

      // Warm radial glow radiating from each furnace bay
      const glow = ctx.createRadialGradient(
        furnaceX + furnaceW / 2, furnaceY + 120, 12,
        furnaceX + furnaceW / 2, furnaceY + 120, 210
      );
      glow.addColorStop(0, `rgba(255, 145, 45, ${0.38 * flicker})`);
      glow.addColorStop(0.5, `rgba(217, 70, 20, ${0.18 * flicker})`);
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(furnaceX - 180, furnaceY - 120, furnaceW + 360, 440);

      // Dark stone archway frame
      ctx.fillStyle = '#120806';
      ctx.beginPath();
      ctx.moveTo(furnaceX - 18, VH);
      ctx.lineTo(furnaceX - 18, furnaceY + 55);
      ctx.arc(furnaceX + furnaceW / 2, furnaceY + 55, furnaceW / 2 + 18, Math.PI, 0, false);
      ctx.lineTo(furnaceX + furnaceW + 18, VH);
      ctx.closePath();
      ctx.fill();

      // Inner glowing furnace cavity
      const fg = ctx.createLinearGradient(0, furnaceY, 0, VH);
      fg.addColorStop(0, `rgba(255, 195, 70, ${0.9 * flicker})`);
      fg.addColorStop(0.35, `rgba(234, 88, 12, ${0.85 * flicker})`);
      fg.addColorStop(1, '#3b0d06');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(furnaceX, VH);
      ctx.lineTo(furnaceX, furnaceY + 55);
      ctx.arc(furnaceX + furnaceW / 2, furnaceY + 55, furnaceW / 2, Math.PI, 0, false);
      ctx.lineTo(furnaceX + furnaceW, VH);
      ctx.closePath();
      ctx.fill();

      // Furnace grate bars
      ctx.fillStyle = '#140907';
      for (let gx = furnaceX + 20; gx < furnaceX + furnaceW - 10; gx += 22) {
        ctx.fillRect(gx, furnaceY + 42, 6, furnaceH);
      }
      ctx.fillRect(furnaceX, furnaceY + 115, furnaceW, 7);
    }

    // Rising kiln embers
    for (const s of bgStars) {
      const sx = (s.x - camX * s.s + 1400) % 1400;
      const sy = (s.y - time * (18 + s.s * 34) - camY * s.s * 0.25 + 5400) % 540;
      if (sx > VW + 10) continue;
      const pulse = 0.65 + 0.35 * Math.sin(time * 3.5 + s.x);
      ctx.fillStyle = `rgba(255, 168, 52, ${(s.a + 0.14) * pulse})`;
      ctx.beginPath();
      ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle bottom floor heat haze
    const haze = ctx.createLinearGradient(0, VH - 90, 0, VH);
    haze.addColorStop(0, 'rgba(234, 88, 12, 0)');
    haze.addColorStop(1, 'rgba(234, 88, 12, 0.22)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, VH - 90, VW, 90);
  }

  function drawPlatform(pl) {
    const x = pl.x;
    const y = pl.y + pl.dip;

    if (pl.type === 'bridge') {
      // Forged brass micro-bridge supports
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.65)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x + 12, y + pl.h);
      ctx.lineTo(x + 2, y + pl.h + 20);
      ctx.moveTo(x + pl.w - 12, y + pl.h);
      ctx.lineTo(x + pl.w - 2, y + pl.h + 20);
      ctx.stroke();

      // Dark stoneware bridge slab
      ctx.fillStyle = '#1b1412';
      ctx.fillRect(x, y, pl.w, pl.h);
      // Warm glazed ceramic rim
      ctx.fillStyle = '#d97706';
      ctx.fillRect(x, y, pl.w, 4);
      ctx.fillStyle = 'rgba(254, 215, 170, 0.25)';
      ctx.fillRect(x, y + 4, pl.w, 2);
    } else if (pl.type === 'cool') {
      // Dark celadon-glazed cooling vent slab
      ctx.fillStyle = '#0f1f26';
      ctx.fillRect(x, y, pl.w, pl.h);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(x, y, pl.w, 5);
      // Cooling fins
      ctx.fillStyle = 'rgba(56, 189, 248, 0.42)';
      for (let fx = x + 10; fx < x + pl.w - 10; fx += 18) {
        ctx.fillRect(fx, y + 8, 6, pl.h - 10);
      }
    } else if (pl.type === 'hot') {
      // Molten kiln-element filament platform
      ctx.fillStyle = '#2b0907';
      ctx.fillRect(x, y, pl.w, pl.h);
      ctx.fillStyle = '#fb7185';
      ctx.fillRect(x, y, pl.w, 5);
      ctx.strokeStyle = '#fdba74';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let fx = x + 10; fx < x + pl.w - 10; fx += 16) {
        ctx.moveTo(fx, y + 10);
        ctx.lineTo(fx + 8, y + pl.h - 5);
      }
      ctx.stroke();
    } else if (pl.type === 'moving') {
      // Dark kiln-car shuttle
      ctx.fillStyle = '#191413';
      ctx.fillRect(x, y, pl.w, pl.h);
      ctx.fillStyle = '#2dd4bf';
      ctx.fillRect(x, y, pl.w, 4);
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.45)';
      ctx.strokeRect(x + 1, y + 1, pl.w - 2, pl.h - 2);
    } else {
      // Dark basalt & speckled ceramic kiln-shelf platform
      ctx.fillStyle = '#18110f';
      ctx.fillRect(x, y, pl.w, pl.h);

      // Subtle ceramic glaze top cap
      ctx.fillStyle = '#7c4a32';
      ctx.fillRect(x, y, pl.w, 6);
      ctx.fillStyle = 'rgba(255, 214, 170, 0.28)';
      ctx.fillRect(x, y, pl.w, 2);

      // Speckled stoneware texture along the dark shelf face
      ctx.fillStyle = 'rgba(214, 158, 122, 0.12)';
      for (let sx = x + 10; sx < x + pl.w - 10; sx += 26) {
        ctx.fillRect(sx, y + 14, 4, 3);
        if (pl.h > 40) {
          ctx.fillRect(sx + 10, y + 30, 3, 3);
        }
      }

      // Warm underside bounce light from furnaces
      ctx.fillStyle = 'rgba(251, 146, 60, 0.16)';
      ctx.fillRect(x, y + pl.h - 3, pl.w, 3);
    }
  }

  function draw() {
    drawBackground();
    if (!level) return;

    ctx.save();
    const sx = shake > 0 ? (Math.random() - 0.5) * shake : 0;
    const sy = shake > 0 ? (Math.random() - 0.5) * shake : 0;
    ctx.translate(-camX + sx, -camY + sy);

    // Platforms
    for (const pl of level.platforms) drawPlatform(pl);

    // Thermal Crack Lines
    for (const c of level.cracks) {
      const pulse = 0.72 + 0.28 * Math.sin(time * 7 + c.x * 0.05);
      ctx.save();
      ctx.shadowColor = '#fb923c';
      ctx.shadowBlur = 12 * pulse;
      ctx.strokeStyle = `rgba(251, 113, 133, ${0.85 * pulse})`;
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(c.x, c.y + 1);
      ctx.lineTo(c.x + c.w * 0.25, c.y + 10);
      ctx.lineTo(c.x + c.w * 0.5, c.y + 3);
      ctx.lineTo(c.x + c.w * 0.75, c.y + 12);
      ctx.lineTo(c.x + c.w, c.y + 1);
      ctx.stroke();

      // White-hot inner fissure core
      ctx.strokeStyle = `rgba(254, 240, 138, ${0.9 * pulse})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(c.x + 2, c.y + 1);
      ctx.lineTo(c.x + c.w * 0.25, c.y + 9);
      ctx.lineTo(c.x + c.w * 0.5, c.y + 3);
      ctx.lineTo(c.x + c.w * 0.75, c.y + 11);
      ctx.lineTo(c.x + c.w - 2, c.y + 1);
      ctx.stroke();
      ctx.restore();
    }

    // Targetable Bolometer Assemblies
    for (const asm of level.assemblies) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 4 + asm.x * 0.02);
      ctx.save();
      ctx.translate(asm.x, asm.y);

      // Outer calibration ring
      ctx.strokeStyle = asm.locked ? '#2dd4bf' : (asm.hit ? '#fbbf24' : 'rgba(248, 250, 252, 0.35)');
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.stroke();

      // Charge progress arc
      if (asm.charge > 0 && !asm.locked) {
        ctx.strokeStyle = '#2dd4bf';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, 22, -Math.PI / 2, -Math.PI / 2 + asm.charge * Math.PI * 2);
        ctx.stroke();
      }

      // Ceramic diamond assembly core
      ctx.rotate(Math.PI / 4);
      ctx.shadowColor = asm.locked ? '#2dd4bf' : '#fbbf24';
      ctx.shadowBlur = asm.locked ? 18 : (asm.hit ? 16 : 6 + pulse * 4);
      ctx.fillStyle = asm.locked ? '#134e4a' : '#1f1614';
      ctx.fillRect(-10, -10, 20, 20);
      ctx.strokeStyle = asm.locked ? '#5eead4' : '#fbbf24';
      ctx.lineWidth = 2;
      ctx.strokeRect(-10, -10, 20, 20);
      ctx.fillStyle = asm.locked ? '#2dd4bf' : '#fde68a';
      ctx.fillRect(-4, -4, 8, 8);
      ctx.restore();
    }

    // Checkpoints
    for (const cp of level.checkpoints) {
      ctx.fillStyle = '#334155';
      ctx.fillRect(cp.x - 3, cp.y - 52, 6, 52);
      ctx.beginPath();
      ctx.arc(cp.x, cp.y - 56, 9, 0, Math.PI * 2);
      ctx.fillStyle = cp.active ? '#2dd4bf' : '#64748b';
      ctx.shadowColor = cp.active ? '#2dd4bf' : 'transparent';
      ctx.shadowBlur = cp.active ? 16 : 0;
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    // Thermal Crack Lines (dangerous kiln fissures)
    for (const c of level.cracks) {
      if (player.dashTimer > 0) continue; // Can dash safely over cracks
      const crackBox = { x: c.x + 4, y: c.y - 8, w: c.w - 8, h: 12 };
      if (aabb(player, crackBox)) {
        player.temp += 45;
        sfx.crack();
        spawnFloat(player.x + player.w / 2, player.y - 10, 'CRACK!', '#fb7185');
        hurtPlayer('crack');
        return;
      }
    }

    // Lasers
    for (const l of level.lasers) {
      // Emitter cap
      ctx.fillStyle = '#475569';
      ctx.fillRect(l.x - 6, l.y - 10, l.w + 12, 10);
      if (l.active) {
        ctx.fillStyle = 'rgba(251, 113, 133, 0.9)';
        ctx.shadowColor = '#fb7185';
        ctx.shadowBlur = 18;
        ctx.fillRect(l.x + 2, l.y, l.w - 4, l.h);
        ctx.fillStyle = '#ffe4e6';
        ctx.fillRect(l.x + 5, l.y, l.w - 10, l.h);
        ctx.shadowBlur = 0;
      } else if (l.warning) {
        ctx.strokeStyle = 'rgba(251, 113, 133, 0.45)';
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(l.x + l.w / 2, l.y);
        ctx.lineTo(l.x + l.w / 2, l.y + l.h);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // IR Photons
    for (const pt of level.photons) {
      if (pt.collected) continue;
      const bob = Math.sin(time * 4 + pt.phase) * 5;
      const px = pt.x;
      const py = pt.y + bob;
      ctx.save();
      ctx.shadowColor = '#fbbf24';
      ctx.shadowBlur = 14;
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(px, py, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(px - 2, py - 2, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // Subtle IR ring
      ctx.strokeStyle = `rgba(251, 191, 36, ${0.25 + 0.2 * Math.sin(time * 5 + pt.phase)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, 12 + Math.sin(time * 5 + pt.phase) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Goal Readout Terminal
    const g = level.goal;
    const goalMapped = level.heatSources.filter((h) => h.found).length;
    const goalUnlocked = stageIndex !== 0 || goalMapped >= level.heatSources.length;
    const gColor = goalUnlocked ? '#2dd4bf' : '#fbbf24';
    ctx.save();
    ctx.shadowColor = gColor;
    ctx.shadowBlur = 22;
    ctx.strokeStyle = gColor;
    ctx.lineWidth = 3;
    ctx.strokeRect(g.x - 16, g.y - 12, 48, 72);
    ctx.fillStyle = goalUnlocked ? 'rgba(45, 212, 191, 0.16)' : 'rgba(251, 191, 36, 0.12)';
    ctx.fillRect(g.x - 14, g.y - 10, 44, 68);
    ctx.restore();
    // Beacon pulse
    const pulse = 0.5 + 0.5 * Math.sin(time * 5);
    ctx.fillStyle = goalUnlocked
      ? `rgba(153, 246, 228, ${0.4 + 0.5 * pulse})`
      : `rgba(251, 191, 36, ${0.35 + 0.4 * pulse})`;
    ctx.beginPath();
    ctx.arc(g.x + 8, g.y + 24, 10 + pulse * 4, 0, Math.PI * 2);
    ctx.fill();
    if (!goalUnlocked) {
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 11px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`MAP ${goalMapped}/${level.heatSources.length}`, g.x + 8, g.y - 20);
      ctx.textAlign = 'left';
    }

    // Player dash trail
    for (const tr of player.trail) {
      ctx.fillStyle = `rgba(251, 191, 36, ${tr.alpha * 0.45})`;
      ctx.fillRect(tr.x, tr.y, player.w, player.h);
    }

    // Hidden Heat Sources (revealed by the two-node bolometer)
    for (const hs of level.heatSources) {
      if (hs.reveal <= 0.02 && !hs.found) continue;
      const alpha = hs.found ? 1 : Math.min(1, hs.reveal * 0.95);
      const pulse = 0.5 + 0.5 * Math.sin(time * 6 + hs.x * 0.03);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = hs.found ? '#fb923c' : '#fbbf24';
      ctx.lineWidth = hs.found ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.arc(hs.x, hs.y, 14 + pulse * 8, 0, Math.PI * 2);
      ctx.stroke();

      if (hs.found) {
        const hg = ctx.createRadialGradient(hs.x, hs.y, 2, hs.x, hs.y, 20);
        hg.addColorStop(0, '#fef08a');
        hg.addColorStop(0.45, '#f97316');
        hg.addColorStop(1, 'rgba(249, 115, 22, 0)');
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.arc(hs.x, hs.y, 20, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.55)';
        ctx.beginPath();
        ctx.arc(hs.x, hs.y, 5 + hs.reveal * 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Player: Ceramic Bolometer Character
    const blink = player.invuln > 0 && Math.floor(time * 16) % 2 === 0;
    if (!blink) {
      const cx = player.x + player.w / 2;
      const cy = player.y + player.h;
      const glow = tempColor(player.temp);
      const isRunning = player.onGround && Math.abs(player.vx) > 20;
      const runCycle = isRunning ? Math.sin(time * 18) : 0;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(player.squashX, player.squashY);

      // Subtle grounded shadow on kiln platform
      if (player.onGround) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.beginPath();
        ctx.ellipse(0, 1, 14, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Animated little legs/feet
      const leftLegY = player.onGround ? Math.max(0, runCycle * 4) : 3;
      const rightLegY = player.onGround ? Math.max(0, -runCycle * 4) : 1;
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(-9, -4 - leftLegY, 6, 5);
      ctx.fillRect(3, -4 - rightLegY, 6, 5);

      // Rotating top thermal sensor turret aimed at mouse
      const originWX = player.x + player.w / 2;
      const originWY = player.y + 4;
      const aimAngle = mouse.active
        ? Math.atan2((mouse.y + camY) - originWY, (mouse.x + camX) - originWX)
        : (player.facing === 1 ? -0.2 : Math.PI + 0.2);
      ctx.save();
      ctx.translate(0, -player.h - 2);
      ctx.rotate(aimAngle);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(13, 0);
      ctx.stroke();
      ctx.fillStyle = mouse.down ? '#2dd4bf' : glow;
      ctx.shadowColor = mouse.down ? '#2dd4bf' : glow;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(14, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Ceramic body (slightly raised off feet)
      const bodyTop = -player.h - 2;
      ctx.shadowColor = glow;
      ctx.shadowBlur = 16;
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(-player.w / 2, bodyTop, player.w, player.h - 2);
      ctx.shadowBlur = 0;

      // Subtle terracotta trim at bottom of ceramic tile
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-player.w / 2, bodyTop + player.h - 6, player.w, 4);

      // Golden contact pads on sides
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-player.w / 2 - 2, bodyTop + 7, 5, 14);
      ctx.fillRect(player.w / 2 - 3, bodyTop + 7, 5, 14);

      // Thermal absorber core
      ctx.fillStyle = glow;
      ctx.fillRect(-8, bodyTop + 6, 16, 15);

      // Expressive sensor eyes
      const eyeX = player.facing * 2.5;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-5 + eyeX, bodyTop + 11, 3, 5);
      ctx.fillRect(2 + eyeX, bodyTop + 11, 3, 5);

      ctx.restore();

      // Two-Node Differential Bolometer Pair (Node A left, Node B right)
      const sigA = player.nodeASignal || 0;
      const sigB = player.nodeBSignal || 0;
      const nAX = player.x - 16;
      const nBX = player.x + player.w + 16;
      const nY = player.y + player.h / 2 - 2 + Math.sin(time * 5) * 2;
      const colA = sigA > 0.35 ? '#fb923c' : '#38bdf8';
      const colB = sigB > 0.35 ? '#fb923c' : '#38bdf8';

      ctx.save();
      // Connecting bridge tether
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(nAX, nY);
      ctx.lineTo(player.x, nY);
      ctx.moveTo(player.x + player.w, nY);
      ctx.lineTo(nBX, nY);
      ctx.stroke();

      // Node A (Left)
      ctx.fillStyle = colA;
      ctx.shadowColor = colA;
      ctx.shadowBlur = 6 + sigA * 18;
      ctx.beginPath();
      ctx.arc(nAX, nY, 4.5 + sigA * 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Node B (Right)
      ctx.fillStyle = colB;
      ctx.shadowColor = colB;
      ctx.shadowBlur = 6 + sigB * 18;
      ctx.beginPath();
      ctx.arc(nBX, nY, 4.5 + sigB * 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Aimable Radiant Sensor Beam & Reticle
    if (mode === 'playing' && mouse.active) {
      const originX = player.x + player.w / 2;
      const originY = player.y + player.h / 2 - 4;
      const targetWX = mouse.x + camX;
      const targetWY = mouse.y + camY;
      const angle = Math.atan2(targetWY - originY, targetWX - originX);
      const len = mouse.beamLength;
      const endX = originX + Math.cos(angle) * len;
      const endY = originY + Math.sin(angle) * len;

      ctx.save();
      if (mouse.down) {
        // Active radiant scan beam
        const beamGrad = ctx.createLinearGradient(originX, originY, endX, endY);
        beamGrad.addColorStop(0, 'rgba(251, 191, 36, 0.85)');
        beamGrad.addColorStop(0.6, 'rgba(45, 212, 191, 0.5)');
        beamGrad.addColorStop(1, 'rgba(45, 212, 191, 0)');
        ctx.strokeStyle = beamGrad;
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.shadowColor = '#fbbf24';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.moveTo(originX, originY);
        ctx.lineTo(endX, endY);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 251, 235, 0.85)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(originX, originY);
        ctx.lineTo(endX, endY);
        ctx.stroke();
      } else {
        // Subtle dashed aim sightline
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.28)';
        ctx.setLineDash([5, 7]);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(originX, originY);
        ctx.lineTo(targetWX, targetWY);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Mouse target reticle
      ctx.shadowBlur = 0;
      ctx.strokeStyle = mouse.down ? '#2dd4bf' : 'rgba(251, 191, 36, 0.78)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(targetWX, targetWY, mouse.down ? 12 : 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(targetWX - 14, targetWY);
      ctx.lineTo(targetWX - 6, targetWY);
      ctx.moveTo(targetWX + 6, targetWY);
      ctx.lineTo(targetWX + 14, targetWY);
      ctx.moveTo(targetWX, targetWY - 14);
      ctx.lineTo(targetWX, targetWY - 6);
      ctx.moveTo(targetWX, targetWY + 6);
      ctx.lineTo(targetWX, targetWY + 14);
      ctx.stroke();
      ctx.restore();
    }

    // Jump ping rings
    for (const pg of pings) {
      const a = Math.max(0, pg.life / pg.maxLife);
      ctx.save();
      ctx.globalAlpha = a * 0.85;
      ctx.strokeStyle = pg.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(pg.x, pg.y, pg.r, pg.r * 0.35, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Floating visual feedback text
    for (const f of floats) {
      const a = Math.max(0, f.life / f.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = f.color;
      ctx.font = 'bold 13px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = f.color;
      ctx.shadowBlur = 8;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }

    // Particles
    for (const p of particles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    // Screen-space wind gust ribbons & indicator
    if (mode === 'playing' && wind.active) {
      ctx.save();
      ctx.strokeStyle = `rgba(253, 230, 138, ${0.22 * wind.strength})`;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (const s of wind.streaks) {
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x + wind.dir * s.len, s.y);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(251, 191, 36, 0.9)';
      ctx.font = 'bold 12px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(wind.dir > 0 ? 'KILN GUST ▶' : '◀ KILN GUST', VW / 2, 74);
      ctx.restore();
    }
  }

  function loop(ts) {
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.033, (ts - lastTs) / 1000);
    lastTs = ts;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  // Boot with Stage 1 visible behind the title card
  loadStage(0, true);
  setMode('title');
  requestAnimationFrame(loop);
})();

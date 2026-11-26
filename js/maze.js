/* =========================================================
   Город Шифров — аркадная игра «Тёмный лабиринт»
   Самостоятельный движок: плавное движение, туман, стражи
   ========================================================= */
(function () {
  'use strict';

  const TILE = 36;
  const COLS = 25;
  const ROWS = 17;
  const W = TILE * COLS;
  const H = TILE * ROWS;

  const SPEED = 150;          // скорость игрока, пикселей в секунду
  const GUARD_SPEED = 68;     // скорость стражей
  const PLAYER_R = 10.5;      // радиус коллайдера игрока
  const GUARD_R = 11;         // радиус коллайдера стража
  const RADIUS_DARK = 72;     // свет только на два шага вперёд
  const RADIUS_LIGHT = 142;   // фонарь расширяет обзор, но не открывает всю карту
  const LIGHT_TIME = 5;       // длительность фонаря, секунды
  const INVULN_TIME = 1.6;    // неуязвимость после столкновения

  const DIRS = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 }
  };
  const KEY_DIRS = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right'
  };

  let mount = null;
  let canvas = null;
  let ctx = null;
  let fogCanvas = null;
  let fogCtx = null;
  let raf = 0;
  let running = false;
  let last = 0;
  let level = null;
  let grid = [];

  let player = null;
  let spawn = { x: 0, y: 0 };
  let guards = [];
  let letters = [];
  let lanterns = [];
  let exitTile = null;

  let collected = 0;
  let lives = 0;
  let timeLeft = 0;
  let invuln = 0;
  let lightTime = 0;
  let lightCooldown = 0;
  let lastShownTime = -1;
  let onComplete = null;
  let onFail = null;

  const held = { up: false, down: false, left: false, right: false };
  const dirOrder = []; // приоритет направлений: последнее нажатое — первым

  /* ---------- Утилиты ---------- */
  function $(selector) {
    return mount ? mount.querySelector(selector) : null;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function formatTime(seconds) {
    const safe = Math.max(0, Math.ceil(seconds));
    return String(Math.floor(safe / 60)).padStart(2, '0') + ':' + String(safe % 60).padStart(2, '0');
  }

  function centerOf(c, r) {
    return { x: c * TILE + TILE / 2, y: r * TILE + TILE / 2 };
  }

  function wallAt(c, r) {
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return true;
    return grid[r][c] === '#';
  }

  function blockedAt(x, y, radius) {
    const c0 = Math.floor((x - radius) / TILE);
    const c1 = Math.floor((x + radius) / TILE);
    const r0 = Math.floor((y - radius) / TILE);
    const r1 = Math.floor((y + radius) / TILE);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (wallAt(c, r)) return true;
      }
    }
    return false;
  }

  function roundRect(x, y, w, h, radius) {
    const rad = Math.min(radius, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  /* ---------- Разбор уровня ---------- */
  function parseLevel(data) {
    grid = data.grid.map((row) => String(row).padEnd(COLS, '.').slice(0, COLS));
    while (grid.length < ROWS) grid.push('.'.repeat(COLS));

    spawn = centerOf(1, 1);
    guards = [];
    letters = [];
    lanterns = [];
    exitTile = null;
    collected = 0;
    invuln = 0;
    lightTime = 0;
    lightCooldown = 0;
    lastShownTime = -1;

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const pos = centerOf(c, r);
        const ch = grid[r][c];
        if (ch === 'P') {
          spawn = pos;
        } else if (ch === 'L') {
          letters.push({
            x: pos.x,
            y: pos.y,
            char: (data.word || '')[letters.length] || '?',
            taken: false
          });
        } else if (ch === 'G') {
          guards.push({
            home: pos,
            x: pos.x,
            y: pos.y,
            tx: pos.x,
            ty: pos.y,
            dir: DIRS.right,
            speed: GUARD_SPEED + guards.length * 3
          });
        } else if (ch === 'F') {
          lanterns.push({ x: pos.x, y: pos.y, taken: false });
        } else if (ch === 'E') {
          exitTile = { c, r, x: pos.x, y: pos.y };
        }
      }
    }

    player = { x: spawn.x, y: spawn.y, dir: null };
    updateHud();
  }

  function resetActors() {
    player.x = spawn.x;
    player.y = spawn.y;
    player.dir = null;
    for (const guard of guards) {
      guard.x = guard.home.x;
      guard.y = guard.home.y;
      guard.tx = guard.home.x;
      guard.ty = guard.home.y;
      guard.dir = DIRS.right;
    }
  }

  /* ---------- Обновление состояния ---------- */
  function chooseGuardDir(guard) {
    const c = Math.floor(guard.x / TILE);
    const r = Math.floor(guard.y / TILE);
    const options = Object.keys(DIRS)
      .map((key) => DIRS[key])
      .filter((dir) => !wallAt(c + dir.x, r + dir.y));
    if (!options.length) return guard.dir || DIRS.right;

    const back = { x: -guard.dir.x, y: -guard.dir.y };
    let pool = options.filter((dir) => !(dir.x === back.x && dir.y === back.y));
    if (!pool.length) pool = options;

    // Лёгкое тяготение к игроку: чем ближе следующий коридор к герою, тем он желаннее
    let best = pool[0];
    let bestScore = Infinity;
    for (const dir of pool) {
      const next = centerOf(c + dir.x, r + dir.y);
      const distance = Math.hypot(next.x - player.x, next.y - player.y);
      const penalty = dir.x === back.x && dir.y === back.y ? TILE : 0;
      const score = distance + penalty + Math.random() * TILE * 1.2;
      if (score < bestScore) {
        bestScore = score;
        best = dir;
      }
    }
    return best;
  }

  function updateGuard(guard, dt) {
    let remaining = guard.speed * dt;
    for (let iteration = 0; iteration < 8 && remaining > 0; iteration++) {
      const dx = guard.tx - guard.x;
      const dy = guard.ty - guard.y;
      const distance = Math.hypot(dx, dy);

      if (distance < 0.001) {
        guard.dir = chooseGuardDir(guard);
        guard.tx = guard.x + guard.dir.x * TILE;
        guard.ty = guard.y + guard.dir.y * TILE;
        continue;
      }

      const step = Math.min(remaining, distance);
      guard.x += (dx / distance) * step;
      guard.y += (dy / distance) * step;
      remaining -= step;
    }
  }

  function updatePlayer(dt) {
    // Берём последнее зажатое направление, в которое можно идти прямо сейчас
    let desired = null;
    for (let i = dirOrder.length - 1; i >= 0; i--) {
      const dir = DIRS[dirOrder[i]];
      if (held[dirOrder[i]] && !blockedAt(player.x + dir.x * 2, player.y + dir.y * 2, PLAYER_R)) {
        desired = dir;
        break;
      }
    }
    if (!desired && player.dir && !blockedAt(player.x + player.dir.x * 2, player.y + player.dir.y * 2, PLAYER_R)) {
      desired = player.dir;
    }
    player.dir = desired;
    if (!desired) return;

    const step = SPEED * dt;
    const nx = player.x + desired.x * step;
    const ny = player.y + desired.y * step;
    if (!blockedAt(nx, player.y, PLAYER_R)) player.x = nx;
    if (!blockedAt(player.x, ny, PLAYER_R)) player.y = ny;
  }

  function pickUpItems() {
    for (const letter of letters) {
      if (letter.taken) continue;
      if (Math.hypot(player.x - letter.x, player.y - letter.y) < PLAYER_R + 12) {
        letter.taken = true;
        collected++;
        updateHud();
      }
    }

    for (const lantern of lanterns) {
      if (lantern.taken) continue;
      if (Math.hypot(player.x - lantern.x, player.y - lantern.y) < PLAYER_R + 12) {
        lantern.taken = true;
        activateLight();
      }
    }

    if (exitTile && letters.length > 0 && collected === letters.length) {
      if (Math.hypot(player.x - exitTile.x, player.y - exitTile.y) < PLAYER_R + 13) {
        finish(true);
      }
    }
  }

  function hitPlayer() {
    if (invuln > 0) return;
    lives--;
    updateHud();
    if (lives <= 0) {
      finish(false, 'lives');
      return;
    }
    resetActors();
    invuln = INVULN_TIME;
  }

  function update(dt) {
    if (!running) return;

    timeLeft -= dt;
    if (timeLeft <= 0) {
      timeLeft = 0;
      updateHud();
      finish(false, 'time');
      return;
    }

    if (invuln > 0) invuln = Math.max(0, invuln - dt);
    if (lightTime > 0) {
      lightTime = Math.max(0, lightTime - dt);
      if (lightTime === 0) lightCooldown = LIGHT_TIME;
    } else if (lightCooldown > 0) {
      lightCooldown = Math.max(0, lightCooldown - dt);
    }

    updatePlayer(dt);
    for (const guard of guards) updateGuard(guard, dt);

    if (invuln <= 0) {
      for (const guard of guards) {
        if (Math.hypot(player.x - guard.x, player.y - guard.y) < PLAYER_R + GUARD_R) {
          hitPlayer();
          break;
        }
      }
    }

    if (running) pickUpItems();
    if (running && Math.ceil(timeLeft) !== lastShownTime) updateHud();
  }

  /* ---------- Отрисовка ---------- */
  function drawBackground() {
    ctx.fillStyle = '#eae5d8';
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(22,21,15,.045)';
    ctx.lineWidth = 1;
    for (let c = 1; c < COLS; c++) {
      ctx.beginPath();
      ctx.moveTo(c * TILE + 0.5, 0);
      ctx.lineTo(c * TILE + 0.5, H);
      ctx.stroke();
    }
    for (let r = 1; r < ROWS; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * TILE + 0.5);
      ctx.lineTo(W, r * TILE + 0.5);
      ctx.stroke();
    }
  }

  function drawWalls() {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (grid[r][c] !== '#') continue;
        const x = c * TILE;
        const y = r * TILE;
        ctx.fillStyle = '#1d6b4c';
        ctx.fillRect(x, y, TILE, TILE);
        ctx.fillStyle = '#2f8a63';
        ctx.fillRect(x + 2, y + 2, TILE - 4, 5);
      }
    }
  }

  function drawExit() {
    if (!exitTile) return;
    const isOpen = letters.length > 0 && collected === letters.length;
    ctx.fillStyle = isOpen ? '#1d6b4c' : '#2b46c7';
    ctx.beginPath();
    ctx.arc(exitTile.x, exitTile.y, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(234,229,216,.75)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#f3f0e7';
    ctx.font = '700 13px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('E', exitTile.x, exitTile.y + 1);
  }

  function drawLetters() {
    for (const letter of letters) {
      if (letter.taken) continue;
      ctx.fillStyle = '#c98a2e';
      ctx.beginPath();
      ctx.arc(letter.x, letter.y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(22,21,15,.18)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#1d1509';
      ctx.font = '700 13px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(letter.char, letter.x, letter.y + 1);
    }
  }

  function drawLanterns() {
    for (const lantern of lanterns) {
      if (lantern.taken) continue;
      ctx.fillStyle = 'rgba(233,201,141,.28)';
      ctx.beginPath();
      ctx.arc(lantern.x, lantern.y, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e9c98d';
      ctx.beginPath();
      ctx.arc(lantern.x, lantern.y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c98a2e';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  function drawGuards() {
    for (const guard of guards) {
      ctx.fillStyle = '#a9422b';
      roundRect(guard.x - 12, guard.y - 11, 24, 22, 8);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.16)';
      ctx.fillRect(guard.x - 8, guard.y - 8, 16, 3);
      const lookX = guard.dir ? guard.dir.x * 2 : 0;
      const lookY = guard.dir ? guard.dir.y * 2 : 0;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(guard.x - 4 + lookX, guard.y - 2 + lookY, 3, 0, Math.PI * 2);
      ctx.arc(guard.x + 4 + lookX, guard.y - 2 + lookY, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlayer() {
    if (invuln > 0 && Math.floor(invuln * 10) % 2 === 0) return;
    ctx.fillStyle = '#16150f';
    roundRect(player.x - PLAYER_R, player.y - PLAYER_R, PLAYER_R * 2, PLAYER_R * 2, 6);
    ctx.fill();
    ctx.fillStyle = '#1d6b4c';
    ctx.fillRect(player.x - PLAYER_R + 1, player.y - 2, PLAYER_R * 2 - 2, 4);
    ctx.fillStyle = '#f3f0e7';
    ctx.beginPath();
    ctx.arc(player.x, player.y - 5, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawFog() {
    if (!fogCtx) return;
    fogCtx.clearRect(0, 0, W, H);
    fogCtx.globalCompositeOperation = 'source-over';
    fogCtx.fillStyle = 'rgba(0,0,0,1)';
    fogCtx.fillRect(0, 0, W, H);

    const radius = lightTime > 0 ? RADIUS_LIGHT : RADIUS_DARK;
    const gradient = fogCtx.createRadialGradient(player.x, player.y, 8, player.x, player.y, radius);
    gradient.addColorStop(0, 'rgba(0,0,0,1)');
    gradient.addColorStop(0.45, 'rgba(0,0,0,.97)');
    gradient.addColorStop(0.75, 'rgba(0,0,0,.55)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');

    fogCtx.globalCompositeOperation = 'destination-out';
    fogCtx.fillStyle = gradient;
    fogCtx.beginPath();
    fogCtx.arc(player.x, player.y, radius, 0, Math.PI * 2);
    fogCtx.fill();
    fogCtx.globalCompositeOperation = 'source-over';

    ctx.drawImage(fogCanvas, 0, 0);
  }

  function draw() {
    if (!ctx || !player) return;
    drawBackground();
    drawWalls();
    drawExit();
    drawLanterns();
    drawLetters();
    drawGuards();
    drawPlayer();
    drawFog();
  }

  /* ---------- HUD ---------- */
  function updateHud() {
    const set = (selector, value) => {
      const el = $(selector);
      if (el) el.textContent = value;
    };
    set('#mzLevel', level ? level.name : '');
    set('#mzLetters', letters.map((letter) => (letter.taken ? letter.char : '·')).join(' '));
    set('#mzCount', collected + '/' + letters.length);
    const totalLives = level ? Math.max(0, Number(level.lives) || 0) : lives;
    set('#mzLives', Array.from({ length: totalLives }, (_, i) => (i < lives ? '♥' : '♡')).join(''));
    lastShownTime = Math.ceil(timeLeft);
    set('#mzTime', formatTime(timeLeft));
    const lamp = lightTime > 0
      ? `Свет ${Math.ceil(lightTime)}с`
      : lightCooldown > 0
        ? `КД ${Math.ceil(lightCooldown)}с`
        : 'Фонарь готов';
    set('#mzLight', lamp);
  }

  /* ---------- Управление ---------- */
  function pressDir(name) {
    if (!DIRS[name]) return;
    held[name] = true;
    const index = dirOrder.indexOf(name);
    if (index !== -1) dirOrder.splice(index, 1);
    dirOrder.push(name);
  }

  function releaseDir(name) {
    if (!DIRS[name]) return;
    held[name] = false;
    const index = dirOrder.indexOf(name);
    if (index !== -1) dirOrder.splice(index, 1);
  }

  function releaseAll() {
    Object.keys(held).forEach((name) => { held[name] = false; });
    dirOrder.length = 0;
  }

  function activateLight() {
    if (!running || lightTime > 0 || lightCooldown > 0) return;
    lightTime = LIGHT_TIME;
    updateHud();
  }

  function onKeyDown(event) {
    const dir = KEY_DIRS[event.code];
    if (dir) {
      pressDir(dir);
      event.preventDefault();
      return;
    }
    if (event.code === 'KeyF') {
      activateLight();
      event.preventDefault();
    }
  }

  function onKeyUp(event) {
    const dir = KEY_DIRS[event.code];
    if (dir) releaseDir(dir);
  }

  function bindTouch() {
    if (!mount) return;
    mount.querySelectorAll('[data-mz]').forEach((button) => {
      const action = button.dataset.mz;
      if (action === 'light') return; // кнопка фонаря обрабатывается отдельно ниже

      const down = (event) => {
        event.preventDefault();
        pressDir(action);
      };
      const up = (event) => {
        event.preventDefault();
        releaseDir(action);
      };
      button.addEventListener('pointerdown', down);
      button.addEventListener('pointerup', up);
      button.addEventListener('pointercancel', up);
      button.addEventListener('pointerleave', up);
      button._mzHandlers = { down, up };
    });

    mount.querySelectorAll('[data-mz="light"]').forEach((button) => {
      const down = (event) => {
        event.preventDefault();
        activateLight();
      };
      button.addEventListener('pointerdown', down);
      button._mzHandlers = { down };
    });
  }

  function unbindTouch() {
    if (!mount) return;
    mount.querySelectorAll('[data-mz]').forEach((button) => {
      if (!button._mzHandlers) return;
      button.removeEventListener('pointerdown', button._mzHandlers.down);
      button.removeEventListener('pointerup', button._mzHandlers.up);
      button.removeEventListener('pointercancel', button._mzHandlers.up);
      button.removeEventListener('pointerleave', button._mzHandlers.up);
      delete button._mzHandlers;
    });
  }

  /* ---------- Цикл и завершение ---------- */
  function loop(timestamp) {
    if (!running) return;
    const dt = clamp((timestamp - last) / 1000 || 0, 0, 0.034);
    last = timestamp;
    update(dt);
    if (running) draw();
    if (running) raf = requestAnimationFrame(loop);
  }

  function finish(success, reason) {
    if (!running) return;
    const callback = success ? onComplete : onFail;
    const payload = success
      ? { word: level.word, name: level.name, time: Math.ceil(timeLeft) }
      : reason;
    stop();
    if (typeof callback === 'function') callback(payload);
  }

  function start(options) {
    stop();
    if (!options || !options.mount || !options.level) return;

    mount = options.mount;
    level = options.level;
    onComplete = typeof options.onComplete === 'function' ? options.onComplete : null;
    onFail = typeof options.onFail === 'function' ? options.onFail : null;

    canvas = mount.querySelector('#mzCanvas');
    if (!canvas) return;
    canvas.width = W;
    canvas.height = H;
    ctx = canvas.getContext('2d');

    fogCanvas = document.createElement('canvas');
    fogCanvas.width = W;
    fogCanvas.height = H;
    fogCtx = fogCanvas.getContext('2d');

    lives = Math.max(0, Number(level.lives) || 0);
    timeLeft = Math.max(0, Number(level.time) || 0);

    parseLevel(level);
    bindTouch();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', releaseAll);

    running = true;
    last = performance.now();
    draw();
    raf = requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;

    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', releaseAll);
    unbindTouch();

    releaseAll();
    level = null;
    grid = [];
    player = null;
    spawn = { x: 0, y: 0 };
    guards = [];
    letters = [];
    lanterns = [];
    exitTile = null;
    collected = 0;
    lives = 0;
    timeLeft = 0;
    invuln = 0;
    lightTime = 0;
    lastShownTime = -1;
    onComplete = null;
    onFail = null;
    mount = null;
    canvas = null;
    ctx = null;
    fogCanvas = null;
    fogCtx = null;
  }

  window.CC_MAZE = { start, stop };
})();

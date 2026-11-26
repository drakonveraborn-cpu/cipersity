/* =========================================================
   Город Шифров — мини-платформер «Подземелье шифров»
   Самостоятельный движок: физика, уровни, сенсорное управление
   ========================================================= */
(function () {
  'use strict';

  const TILE = 40;
  const COLS = 20;
  const ROWS = 11;
  const W = TILE * COLS;
  const H = TILE * ROWS;

  const SPEED = 200;
  const GRAVITY = 1250;
  const JUMP = -680;
  const MAX_FALL = 720;
  const ENEMY_JUMP = -540;

  const KEY_LEFT = ['ArrowLeft', 'KeyA'];
  const KEY_RIGHT = ['ArrowRight', 'KeyD'];
  const KEY_JUMP = ['ArrowUp', 'KeyW', 'Space'];

  let mount = null;
  let canvas = null;
  let ctx = null;
  let raf = 0;
  let running = false;
  let last = 0;
  let level = null;
  let grid = [];
  let player = null;
  let enemies = [];
  let letters = [];
  let exitTile = null;
  let spikes = [];
  let spawn = { x: 0, y: 0 };
  let collected = 0;
  let lives = 0;
  let timeLeft = 0;
  let invuln = 0;
  let jumpQueued = false;
  let doorUnlocked = false;
  let keypadOpen = false;
  let keypadEl = null;
  let onComplete = null;
  let onFail = null;

  const keys = { left: false, right: false, jump: false };

  /* ---------- Утилиты ---------- */
  function $(sel) { return mount ? mount.querySelector(sel) : null; }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function formatTime(seconds) {
    const safe = Math.max(0, Math.ceil(seconds));
    return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
  }

  function solid(c, r) {
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return false;
    const ch = grid[r][c];
    return ch === '#' || ch === '=';
  }

  function overlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function tilesUnder(rect) {
    const list = [];
    const c0 = Math.floor(rect.x / TILE);
    const c1 = Math.floor((rect.x + rect.w - 0.01) / TILE);
    const r0 = Math.floor(rect.y / TILE);
    const r1 = Math.floor((rect.y + rect.h - 0.01) / TILE);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) list.push({ c, r });
    }
    return list;
  }

  /* ---------- Уровень ---------- */
  function parseLevel(data) {
    grid = data.grid.map((row) => row.padEnd(COLS, '.').slice(0, COLS));
    while (grid.length < ROWS) grid.push('.'.repeat(COLS));

    player = { x: 40, y: 40, w: 24, h: 30, vx: 0, vy: 0, onGround: false };
    enemies = [];
    letters = [];
    spikes = [];
    exitTile = null;
    collected = 0;
    doorUnlocked = false;
    keypadOpen = false;

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const ch = grid[r][c];
        if (ch === 'P') spawn = { x: c * TILE + 8, y: r * TILE + 10 };
        if (ch === 'L') {
          letters.push({
            x: c * TILE + 11,
            y: r * TILE + 11,
            w: 18,
            h: 18,
            char: level.word[letters.length] || '?',
            taken: false
          });
        }
        if (ch === 'E') exitTile = { c, r };
        if (ch === '^') spikes.push({ x: c * TILE + 3, y: r * TILE + 24, w: 34, h: 14 });
        if (ch === 'X') {
          const hx = c * TILE + 5;
          const hy = r * TILE + 18;
          enemies.push({
            x: hx,
            y: hy,
            home: { x: hx, y: hy },
            w: 30,
            h: 22,
            dir: 1,
            speed: data.enemySpeed || 46,
            vy: 0,
            onGround: false,
            jumpTimer: 0.8 + Math.random() * 1.8
          });
        }
      }
    }

    player.x = spawn.x;
    player.y = spawn.y;
    lives = data.lives || 3;
    timeLeft = data.time || 120;
    invuln = 0;
    jumpQueued = false;
    keys.left = keys.right = keys.jump = false;
    updateHud();
  }

  /* ---------- Движение ---------- */
  function moveX(dx) {
    player.x += dx;
    for (const tile of tilesUnder(player)) {
      if (!solid(tile.c, tile.r)) continue;
      if (dx > 0) player.x = Math.min(player.x, tile.c * TILE - player.w);
      else if (dx < 0) player.x = Math.max(player.x, (tile.c + 1) * TILE);
    }
    player.x = clamp(player.x, 0, W - player.w);
  }

  function moveY(dy) {
    player.y += dy;
    player.onGround = false;
    for (const tile of tilesUnder(player)) {
      if (!solid(tile.c, tile.r)) continue;
      if (dy > 0) {
        player.y = Math.min(player.y, tile.r * TILE - player.h);
        player.onGround = true;
      } else if (dy < 0) {
        player.y = Math.max(player.y, (tile.r + 1) * TILE);
      }
    }
  }

  function moveEnemy(enemy, dx, dy) {
    enemy.x += dx;
    for (const tile of tilesUnder(enemy)) {
      if (!solid(tile.c, tile.r)) continue;
      if (dx > 0) enemy.x = Math.min(enemy.x, tile.c * TILE - enemy.w);
      else if (dx < 0) enemy.x = Math.max(enemy.x, (tile.c + 1) * TILE);
    }

    enemy.y += dy;
    enemy.onGround = false;
    for (const tile of tilesUnder(enemy)) {
      if (!solid(tile.c, tile.r)) continue;
      if (dy > 0) {
        enemy.y = Math.min(enemy.y, tile.r * TILE - enemy.h);
        enemy.onGround = true;
      } else if (dy < 0) {
        enemy.y = Math.max(enemy.y, (tile.r + 1) * TILE);
      }
    }

    enemy.x = clamp(enemy.x, 0, W - enemy.w);
    if (enemy.y > H) {
      enemy.y = enemy.home.y;
      enemy.x = clamp(enemy.home.x, 0, W - enemy.w);
      enemy.vy = 0;
    }
  }

  function updateEnemies(dt) {
    for (const enemy of enemies) {
      /* Страж преследует игрока: разворачивается вслед и прыгает на уступы */
      const dx = player.x - enemy.x;
      if (Math.abs(dx) > 6) enemy.dir = dx > 0 ? 1 : -1;

      enemy.jumpTimer -= dt;
      const playerAbove = player.y + player.h < enemy.y - 12;
      if (enemy.onGround && (playerAbove || enemy.jumpTimer <= 0)) {
        enemy.vy = ENEMY_JUMP;
        enemy.onGround = false;
        enemy.jumpTimer = 1.1 + Math.random() * 1.6;
      }

      enemy.vy = Math.min(MAX_FALL, enemy.vy + GRAVITY * dt);
      moveEnemy(enemy, enemy.dir * enemy.speed * dt, enemy.vy * dt);

      if (invuln <= 0 && overlap(player, enemy)) die();
    }
  }

  function die() {
    lives -= 1;
    updateHud();
    if (lives <= 0) {
      fail('lives');
      return;
    }
    player.x = spawn.x;
    player.y = spawn.y;
    player.vx = 0;
    player.vy = 0;
    invuln = 1.3;
  }

  /* ---------- Шифровой замок ---------- */
  function openKeypad() {
    if (!keypadEl) return;
    keypadOpen = true;
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    const input = keypadEl.querySelector('#pfKeyInput');
    const err = keypadEl.querySelector('#pfKeyErr');
    const pattern = keypadEl.querySelector('.pf-key-pattern');
    if (input) input.value = '';
    if (err) err.hidden = true;
    if (pattern) {
      pattern.textContent = level.word
        .split('')
        .map((letter, i) => (letters[i] && letters[i].taken ? letter : '·'))
        .join('');
    }
    keypadEl.hidden = false;
    if (input) input.focus();
  }

  function resumeFromKeypad() {
    keypadOpen = false;
    if (keypadEl) keypadEl.hidden = true;
    keys.left = keys.right = keys.jump = false;
    jumpQueued = false;
    if (!running) {
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(loop);
    }
  }

  function submitKey() {
    if (!keypadEl) return;
    const input = keypadEl.querySelector('#pfKeyInput');
    const err = keypadEl.querySelector('#pfKeyErr');
    const value = String(input ? input.value : '')
      .toUpperCase()
      .replace(/Ё/g, 'Е')
      .replace(/[^А-ЯA-Z]/g, '')
      .trim();

    if (value === level.word.replace(/Ё/g, 'Е')) {
      doorUnlocked = true;
      updateHud();
      resumeFromKeypad();
      return;
    }

    lives -= 1;
    updateHud();
    if (lives <= 0) {
      if (keypadEl) keypadEl.hidden = true;
      keypadOpen = false;
      fail('lives');
      return;
    }
    if (err) err.hidden = false;
    if (input) { input.value = ''; input.focus(); }
  }

  function complete() {
    stop();
    if (onComplete) onComplete({
      word: level.word,
      name: level.name,
      time: Math.ceil(level.time - timeLeft)
    });
  }

  function fail(reason) {
    stop();
    if (onFail) onFail(reason);
  }

  function update(dt) {
    timeLeft -= dt;
    if (timeLeft <= 0) {
      timeLeft = 0;
      fail('time');
      return;
    }

    const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    player.vx = dir * SPEED;
    moveX(player.vx * dt);

    if (jumpQueued && player.onGround) {
      player.vy = JUMP;
      player.onGround = false;
      jumpQueued = false;
    }
    if (!keys.jump && player.vy < -220) player.vy += 1400 * dt;
    player.vy = Math.min(MAX_FALL, player.vy + GRAVITY * dt);
    moveY(player.vy * dt);

    if (player.y > H) {
      die();
      return;
    }

    invuln = Math.max(0, invuln - dt);
    updateEnemies(dt);
    if (!running) return;

    if (invuln <= 0) {
      for (const spike of spikes) {
        if (overlap(player, spike)) { die(); return; }
      }
    }

    for (const letter of letters) {
      if (!letter.taken && overlap(player, letter)) {
        letter.taken = true;
        collected += 1;
        updateHud();
      }
    }

    if (exitTile && collected === letters.length && !doorUnlocked) {
      const door = {
        x: exitTile.c * TILE + 6,
        y: exitTile.r * TILE + 2,
        w: 28,
        h: 38
      };
      if (overlap(player, door)) openKeypad();
    }

    if (exitTile && doorUnlocked) {
      const door = {
        x: exitTile.c * TILE + 6,
        y: exitTile.r * TILE + 2,
        w: 28,
        h: 38
      };
      if (overlap(player, door)) complete();
    }

    if (Math.ceil(timeLeft) !== lastTimeShown) updateHud();
  }

  let lastTimeShown = -1;

  /* ---------- Отрисовка ---------- */
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawBlock(c, r, kind) {
    const x = c * TILE;
    const y = r * TILE;
    ctx.fillStyle = kind === '#' ? '#1d6b4c' : '#3f8b68';
    ctx.fillRect(x, y, TILE, TILE);
    ctx.fillStyle = kind === '#' ? '#2f8a63' : '#69ae8b';
    ctx.fillRect(x, y, TILE, 4);
    ctx.fillStyle = 'rgba(255,255,255,.08)';
    ctx.fillRect(x + 4, y + 7, 3, 3);
    ctx.fillRect(x + TILE - 10, y + 7, 3, 3);
  }

  function drawSpikes() {
    ctx.fillStyle = '#a9422b';
    for (const spike of spikes) {
      const count = 4;
      const step = spike.w / count;
      for (let i = 0; i < count; i++) {
        const x = spike.x + i * step;
        ctx.beginPath();
        ctx.moveTo(x, spike.y + spike.h);
        ctx.lineTo(x + step / 2, spike.y);
        ctx.lineTo(x + step, spike.y + spike.h);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  function drawExit() {
    if (!exitTile) return;
    const x = exitTile.c * TILE + 6;
    const y = exitTile.r * TILE + 2;
    const open = doorUnlocked;

    ctx.fillStyle = open ? '#1d6b4c' : '#2b46c7';
    roundRect(x, y, 28, 38, 5);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,.18)';
    ctx.fillRect(x + 3, y + 3, 22, 3);

    if (open) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(x + 8, y + 20);
      ctx.lineTo(x + 13, y + 25);
      ctx.lineTo(x + 21, y + 15);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x + 14, y + 19, 4, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.fillRect(x + 9, y + 19, 10, 8);
    }
  }

  function drawLetters() {
    for (const letter of letters) {
      if (letter.taken) continue;
      const cx = letter.x + letter.w / 2;
      const cy = letter.y + letter.h / 2 + Math.sin(Date.now() / 320 + cx) * 2;
      ctx.fillStyle = '#e9c98d';
      ctx.beginPath();
      ctx.arc(cx, cy, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6b4a12';
      ctx.font = '600 14px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(letter.char, cx, cy + 1);
    }
  }

  function drawEnemies() {
    for (const enemy of enemies) {
      ctx.fillStyle = '#a9422b';
      roundRect(enemy.x, enemy.y, enemy.w, enemy.h, 8);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.16)';
      ctx.fillRect(enemy.x + 4, enemy.y + 3, enemy.w - 8, 3);
      ctx.fillStyle = '#fff';
      const ex = enemy.dir > 0 ? enemy.x + 19 : enemy.x + 9;
      ctx.fillRect(ex, enemy.y + 8, 4, 5);
      ctx.fillRect(ex + 8, enemy.y + 8, 4, 5);
    }
  }

  function drawPlayer() {
    if (invuln > 0 && Math.floor(invuln * 10) % 2 === 0) return;
    const x = player.x;
    const y = player.y;
    ctx.fillStyle = '#16150f';
    roundRect(x, y, player.w, player.h, 5);
    ctx.fill();
    ctx.fillStyle = '#1d6b4c';
    ctx.fillRect(x, y + 9, player.w, 5);
    ctx.fillStyle = '#f3f0e7';
    ctx.fillRect(x + 13, y + 17, 4, 5);
    if (player.onGround) {
      ctx.fillStyle = 'rgba(22,21,15,.25)';
      ctx.fillRect(x - 2, y + player.h, player.w + 4, 3);
    }
  }

  function draw() {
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

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const ch = grid[r][c];
        if (ch === '#' || ch === '=') drawBlock(c, r, ch);
      }
    }

    drawExit();
    drawSpikes();
    drawLetters();
    drawEnemies();
    drawPlayer();
  }

  /* ---------- HUD ---------- */
  function updateHud() {
    lastTimeShown = Math.ceil(timeLeft);
    const set = (sel, value) => {
      const el = $(sel);
      if (el) el.textContent = value;
    };
    set('#pfLevel', level.name);
    set('#pfLetters', letters.map((l) => (l.taken ? l.char : '·')).join(' '));
    set('#pfCount', `${collected}/${letters.length}`);
    set('#pfTime', formatTime(timeLeft));
    set('#pfLives', Array.from({ length: level.lives }, (_, i) => (i < lives ? '♥' : '♡')).join(''));
    const stage = $('.platformer-stage');
    if (stage) stage.classList.toggle('is-unlocked', collected === letters.length);
  }

  /* ---------- Управление ---------- */
  function onKeyDown(e) {
    if (keypadOpen) return;
    if (KEY_LEFT.includes(e.code)) { keys.left = true; e.preventDefault(); }
    if (KEY_RIGHT.includes(e.code)) { keys.right = true; e.preventDefault(); }
    if (KEY_JUMP.includes(e.code)) {
      if (!keys.jump) jumpQueued = true;
      keys.jump = true;
      e.preventDefault();
    }
    if (e.code === 'KeyR') {
      parseLevel(level);
      e.preventDefault();
    }
  }

  function onKeyUp(e) {
    if (keypadOpen) return;
    if (KEY_LEFT.includes(e.code)) keys.left = false;
    if (KEY_RIGHT.includes(e.code)) keys.right = false;
    if (KEY_JUMP.includes(e.code)) keys.jump = false;
  }

  function bindTouch() {
    const buttons = mount.querySelectorAll('[data-pf]');
    buttons.forEach((btn) => {
      const action = btn.dataset.pf;
      const down = (e) => {
        e.preventDefault();
        if (action === 'left') keys.left = true;
        if (action === 'right') keys.right = true;
        if (action === 'jump' && !keys.jump) jumpQueued = true;
        if (action === 'jump') keys.jump = true;
      };
      const up = (e) => {
        e.preventDefault();
        if (action === 'left') keys.left = false;
        if (action === 'right') keys.right = false;
        if (action === 'jump') keys.jump = false;
      };
      btn.addEventListener('pointerdown', down);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('pointerleave', up);
      btn._pfHandlers = { down, up };
    });
  }

  function unbindTouch() {
    mount.querySelectorAll('[data-pf]').forEach((btn) => {
      if (!btn._pfHandlers) return;
      btn.removeEventListener('pointerdown', btn._pfHandlers.down);
      btn.removeEventListener('pointerup', btn._pfHandlers.up);
      btn.removeEventListener('pointercancel', btn._pfHandlers.up);
      btn.removeEventListener('pointerleave', btn._pfHandlers.up);
      delete btn._pfHandlers;
    });
  }

  function loop(ts) {
    if (!running) return;
    const dt = Math.min(0.034, (ts - last) / 1000 || 0);
    last = ts;
    update(dt);
    if (running) draw();
    if (running) raf = requestAnimationFrame(loop);
  }

  /* ---------- Публичный интерфейс ---------- */
  function start(options) {
    stop();
    level = options.level;
    mount = options.mount;
    onComplete = options.onComplete || null;
    onFail = options.onFail || null;

    canvas = mount.querySelector('#pfCanvas');
    if (!canvas) return;
    canvas.width = W;
    canvas.height = H;
    ctx = canvas.getContext('2d');

    keypadEl = document.createElement('div');
    keypadEl.className = 'pf-keypad';
    keypadEl.hidden = true;
    keypadEl.innerHTML = `
      <div class="pf-keypad-card" role="dialog" aria-modal="true" aria-label="Шифровой замок">
        <p class="kicker">Замок</p>
        <h4>Введи слово-ключ</h4>
        <p class="pf-key-hint">Буквы собраны. Слово: <strong class="pf-key-pattern"></strong>. Введи его, чтобы открыть дверь.</p>
        <form class="pf-key-form">
          <input id="pfKeyInput" type="text" maxlength="12" autocomplete="off" spellcheck="false" placeholder="СЛОВО" aria-label="Слово-ключ">
          <button class="btn btn-primary btn-sm" type="submit">Открыть</button>
        </form>
        <p class="pf-key-error" id="pfKeyErr" role="alert" hidden>Неверный ключ. Попробуй ещё раз.</p>
      </div>
    `;
    mount.appendChild(keypadEl);
    keypadEl.querySelector('.pf-key-form').addEventListener('submit', (e) => {
      e.preventDefault();
      submitKey();
    });

    parseLevel(level);
    bindTouch();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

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
    if (mount) unbindTouch();
    if (keypadEl && keypadEl.parentNode) keypadEl.remove();
    keypadEl = null;
    keypadOpen = false;
    keys.left = keys.right = keys.jump = false;
    jumpQueued = false;
  }

  window.CC_PLATFORMER = { start, stop };
})();

/* =========================================================
   Город Шифров — простая аимка «Прицел шифра»
   Круглые цели появляются и исчезают. Нужно успеть нажать на них.
   Промах не отнимает жизнь — просто увеличивает счёт промахов.
   ========================================================= */
(function () {
  'use strict';

  let mount = null;
  let field = null;
  let raf = 0;
  let running = false;
  let last = 0;
  let level = null;
  let targets = [];
  let hits = 0;
  let misses = 0;
  let timeLeft = 0;
  let spawnTimer = 0;
  let onComplete = null;

  function $(sel) { return mount ? mount.querySelector(sel) : null; }

  function cfg(key, fallback) {
    const value = level ? Number(level[key]) : 0;
    return value > 0 ? value : fallback;
  }

  function formatTime(seconds) {
    const safe = Math.max(0, Math.ceil(seconds));
    return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
  }

  function updateHud() {
    const set = (sel, value) => { const el = $(sel); if (el) el.textContent = value; };
    set('#amTime', formatTime(timeLeft));
    set('#amHits', String(hits));
    set('#amMisses', String(misses));
  }

  function spawnTarget() {
    const rect = field.getBoundingClientRect();
    const w = Math.max(280, rect.width);
    const h = Math.max(220, rect.height);
    const size = cfg('size', 60);
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'aim-target aim-target--dot';
    el.setAttribute('aria-label', 'Цель');
    field.appendChild(el);

    const speed = cfg('speed', 100);
    const angle = Math.random() * Math.PI * 2;
    const t = {
      el,
      x: 10 + Math.random() * Math.max(1, w - size - 20),
      y: 10 + Math.random() * Math.max(1, h - size - 20),
      w: size,
      h: size,
      vx: Math.cos(angle) * speed * (0.5 + Math.random()),
      vy: Math.sin(angle) * speed * (0.5 + Math.random()),
      life: cfg('life', 2.2),
      dead: false,
      fieldW: w,
      fieldH: h
    };
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      hit(t);
    });
    targets.push(t);
    draw(t);
  }

  function draw(t) {
    t.el.style.width = `${t.w}px`;
    t.el.style.height = `${t.h}px`;
    t.el.style.transform = `translate3d(${Math.round(t.x)}px, ${Math.round(t.y)}px, 0)`;
    t.el.style.opacity = String(Math.min(1, t.life / 0.45));
  }

  function remove(t) {
    t.dead = true;
    if (t.el.parentNode) t.el.remove();
  }

  function hit(t) {
    if (!running || t.dead) return;
    hits += 1;
    t.el.classList.add('is-correct');
    remove(t);
    updateHud();
  }

  function miss() {
    if (!running) return;
    misses += 1;
    updateHud();
  }

  function finish() {
    running = false;
    if (onComplete) onComplete({ name: level.name });
  }

  function update(dt) {
    timeLeft -= dt;
    if (timeLeft <= 0) {
      timeLeft = 0;
      updateHud();
      finish();
      return;
    }

    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnTimer = cfg('spawn', 0.55) * (0.7 + Math.random() * 0.6);
      if (targets.length < 7) spawnTarget();
    }

    for (const t of targets) {
      t.life -= dt;
      if (t.life <= 0) { remove(t); continue; }
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      if (t.x <= 4 || t.x + t.w >= t.fieldW - 4) t.vx *= -1;
      if (t.y <= 4 || t.y + t.h >= t.fieldH - 4) t.vy *= -1;
      t.x = Math.max(4, Math.min(t.fieldW - t.w - 4, t.x));
      t.y = Math.max(4, Math.min(t.fieldH - t.h - 4, t.y));
      draw(t);
    }
    targets = targets.filter((t) => !t.dead);

    if (Math.ceil(timeLeft) !== shownTime) {
      shownTime = Math.ceil(timeLeft);
      updateHud();
    }
  }

  let shownTime = -1;

  function loop(ts) {
    if (!running) return;
    const dt = Math.min(0.034, (ts - last) / 1000 || 0);
    last = ts;
    update(dt);
    if (running) raf = requestAnimationFrame(loop);
  }

  function start(options) {
    stop();
    level = options.level;
    mount = options.mount;
    onComplete = options.onComplete || null;

    field = mount.querySelector('.aim-field');
    if (!field) return;

    hits = 0;
    misses = 0;
    timeLeft = level.time || 25;
    spawnTimer = 0;
    shownTime = -1;
    targets = [];

    field.onclick = miss;
    spawnTarget();
    spawnTarget();
    updateHud();

    running = true;
    last = performance.now();
    raf = requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (field) field.onclick = null;
    targets.forEach((t) => { if (t.el.parentNode) t.el.remove(); });
    targets = [];
    mount = null;
    field = null;
    level = null;
  }

  window.CC_AIM = { start, stop };
})();

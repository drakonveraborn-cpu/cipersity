/* =========================================================
   Город Шифров — мини-игра «Зеркало» (атбаш)
   Нужно находить пары зеркальных букв алфавита
   ========================================================= */
(function () {
  'use strict';

  let mount = null;
  let board = null;
  let raf = 0;
  let running = false;
  let last = 0;
  let level = null;
  let cards = [];
  let selected = null;
  let matched = 0;
  let lives = 0;
  let timeLeft = 0;
  let onComplete = null;
  let onFail = null;

  function $(sel) { return mount ? mount.querySelector(sel) : null; }

  function shuffle(list) {
    const arr = [...list];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function formatTime(seconds) {
    const safe = Math.max(0, Math.ceil(seconds));
    return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
  }

  function isMirror(a, b) {
    const ru = window.CC_DATA.RU;
    const i = ru.indexOf(a);
    const j = ru.indexOf(b);
    return i !== -1 && j !== -1 && i + j === 32;
  }

  function updateHud() {
    const task = $('#mrTask');
    const livesEl = $('#mrLives');
    const timeEl = $('#mrTime');
    const progressEl = $('#mrProgress');
    if (task) task.textContent = level.question;
    if (livesEl) livesEl.textContent = Array.from({ length: level.lives }, (_, i) => (i < lives ? '♥' : '♡')).join('');
    if (timeEl) timeEl.textContent = formatTime(timeLeft);
    if (progressEl) progressEl.textContent = `${matched}/${level.pairs}`;
  }

  function makeCards() {
    board.innerHTML = '';
    cards = [];
    selected = null;
    matched = 0;

    const ru = window.CC_DATA.RU;
    const values = [];
    for (let i = 0; i < level.pairs; i++) values.push(ru[i], ru[32 - i]);

    shuffle(values).forEach((letter) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'mirror-card';
      el.textContent = letter;
      el.setAttribute('aria-label', `Буква ${letter}`);
      board.appendChild(el);
      const card = { el, letter, matched: false, flash: 0 };
      el.addEventListener('click', () => choose(card));
      cards.push(card);
    });
  }

  function choose(card) {
    if (!running || card.matched || card.flash > 0) return;

    if (!selected) {
      selected = card;
      card.el.classList.add('is-selected');
      return;
    }

    if (selected === card) {
      selected.el.classList.remove('is-selected');
      selected = null;
      return;
    }

    const first = selected;
    selected = null;
    first.el.classList.remove('is-selected');

    if (isMirror(first.letter, card.letter)) {
      first.matched = true;
      card.matched = true;
      first.el.classList.add('is-matched');
      card.el.classList.add('is-matched');
      matched += 1;
      updateHud();
      if (matched >= level.pairs) {
        running = false;
        if (onComplete) onComplete({ name: level.name, time: Math.ceil(level.time - timeLeft) });
      }
      return;
    }

    first.flash = 0.6;
    card.flash = 0.6;
    first.el.classList.add('is-wrong');
    card.el.classList.add('is-wrong');
    lives -= 1;
    updateHud();
    if (lives <= 0) {
      running = false;
      if (onFail) onFail('lives');
    }
  }

  function fail(reason) {
    running = false;
    if (onFail) onFail(reason);
  }

  function update(dt) {
    timeLeft -= dt;
    if (timeLeft <= 0) {
      timeLeft = 0;
      updateHud();
      fail('time');
      return;
    }

    for (const card of cards) {
      if (card.flash > 0) {
        card.flash -= dt;
        if (card.flash <= 0) card.el.classList.remove('is-wrong');
      }
    }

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
    onFail = options.onFail || null;

    board = mount.querySelector('.mirror-board');
    if (!board) return;

    lives = level.lives || 3;
    timeLeft = level.time || 45;
    shownTime = -1;

    makeCards();
    updateHud();

    running = true;
    last = performance.now();
    raf = requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (board) board.innerHTML = '';
    cards = [];
    selected = null;
    mount = null;
    board = null;
    level = null;
  }

  window.CC_MIRROR = { start, stop };
})();

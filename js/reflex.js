/* =========================================================
   Город Шифров — игра на реакцию и память
   Слово вспыхивает на 0,3 секунды, затем его нужно набрать
   ========================================================= */
(function () {
  'use strict';

  let mount = null;
  let stage = null;
  let input = null;
  let timer = null;
  let level = null;
  let words = [];
  let index = 0;
  let lives = 0;
  let onComplete = null;
  let onFail = null;

  function $(sel) { return mount ? mount.querySelector(sel) : null; }

  function setStage(text, kind) {
    if (!stage) return;
    stage.textContent = text;
    stage.className = `rf-stage${kind ? ` rf-stage--${kind}` : ''}`;
  }

  function setHud() {
    const livesEl = $('#rfLives');
    const countEl = $('#rfCount');
    if (livesEl) livesEl.textContent = Array.from({ length: level.lives }, (_, i) => (i < lives ? '♥' : '♡')).join('');
    if (countEl) countEl.textContent = `${index + 1}/${words.length}`;
  }

  function clearTimer() {
    if (timer) clearTimeout(timer);
    timer = null;
  }

  function nextWord() {
    if (index >= words.length) {
      clearTimer();
      setStage('Готово!', 'done');
      if (input) input.hidden = true;
      if (onComplete) onComplete({ name: level.name });
      return;
    }

    setHud();
    setStage('Внимание! Слово появится через…', 'warn');
    if (input) input.hidden = true;

    let count = 2;
    const tick = () => {
      if (count > 0) {
        setStage(`Приготовься: ${count}`, 'warn');
        count -= 1;
        timer = setTimeout(tick, 240);
        return;
      }
      setStage(words[index], 'flash');
      timer = setTimeout(() => {
        setStage('Что было слово?', 'input');
        if (input) {
          input.value = '';
          input.hidden = false;
          input.focus();
        }
      }, Math.max(90, (level.flash || 0.3) * 1000));
    };
    timer = setTimeout(tick, 140);
  }

  function submit() {
    if (!input || input.hidden) return;
    const value = String(input.value)
      .toUpperCase()
      .replace(/Ё/g, 'Е')
      .replace(/[^А-ЯA-Z]/g, '')
      .trim();
    const expected = String(words[index]).toUpperCase().replace(/Ё/g, 'Е');
    input.value = '';
    input.hidden = true;

    if (value === expected) {
      setStage('Верно!', 'done');
    } else {
      lives -= 1;
      setStage(`Неверно. Было слово «${words[index]}».`, 'error');
      setHud();
      if (lives <= 0) {
        clearTimer();
        if (onFail) onFail('lives');
        return;
      }
    }

    index += 1;
    timer = setTimeout(nextWord, 450);
  }

  function start(options) {
    stop();
    level = options.level;
    mount = options.mount;
    onComplete = options.onComplete || null;
    onFail = options.onFail || null;

    stage = mount.querySelector('#rfStage');
    input = mount.querySelector('#rfInput');
    if (!stage || !input) return;

    words = [...(level.words || [])];
    index = 0;
    lives = level.lives || 3;

    const form = mount.querySelector('#rfForm');
    if (form) {
      form.onsubmit = (e) => { e.preventDefault(); submit(); };
    }

    nextWord();
  }

  function stop() {
    clearTimer();
    if (input) {
      input.hidden = true;
      input.value = '';
      if (input.form) input.form.onsubmit = null;
    }
    stage = null;
    input = null;
    mount = null;
    level = null;
    words = [];
  }

  window.CC_REFLEX = { start, stop };
})();

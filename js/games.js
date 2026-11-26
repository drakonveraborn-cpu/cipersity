/* =========================================================
   Город Шифров — движок тренажёра
   ========================================================= */
(function () {
  'use strict';

  const { GAMES, MORSE_RU, normalize, caesar } = window.CC_DATA;
  const LETTERS = ['А', 'Б', 'В', 'Г'];

  let dialog, body, checkBtn, roundLabel, dots, titleEl, kickerEl, hudEl, closeBtn;

  const state = {
    game: null,
    roundIndex: 0,
    scores: [],
    firstTry: [],
    attempts: 0,
    hintsUsed: 0,
    hintUsed: false,
    answered: false,
    finished: false,
    selectedChoice: null,
    selectedWords: [],
    startedAt: 0,
    timerId: null,
    timeLeft: 0,
    lives: 0,
    dead: false
  };

  /* ---------- Утилиты ---------- */
  function $(sel, root = document) { return root.querySelector(sel); }
  function $$(sel, root = document) { return [...root.querySelectorAll(sel)]; }

  function icon(id) {
    return `<svg class="icon" aria-hidden="true"><use href="#${id}"/></svg>`;
  }

  function esc(value) {
    return String(value).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function formatTime(total) {
    const safe = Math.max(0, total);
    const min = Math.floor(safe / 60);
    const sec = safe % 60;
    return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }

  function currentRound() {
    return state.game.rounds[state.roundIndex];
  }

  function isExam() {
    return state.game.id === 'quiz';
  }

  function maxScore() {
    return state.game.rounds.length * 10;
  }

  /* ---------- Таблицы-помощники ---------- */
  function atbashTable() {
    const pairs = [];
    for (let i = 0; i < 17; i++) {
      pairs.push(`<span><b>${window.CC_DATA.RU[i]}</b> ↔ ${window.CC_DATA.RU[32 - i]}</span>`);
    }
    return pairs.join('');
  }

  function morseTable() {
    return Object.entries(MORSE_RU)
      .map(([letter, code]) => `<span><b>${letter}</b> ${code}</span>`)
      .join('');
  }

  function asciiTable() {
    let html = '';
    for (let code = 65; code <= 90; code++) {
      html += `<span><b>${String.fromCharCode(code)}</b> ${code} · ${code.toString(2).padStart(8, '0')}</span>`;
    }
    return html;
  }

  function caesarTable() {
    return [...window.CC_DATA.RU]
      .map((letter, i) => `<span><b>${letter}</b> ${i}</span>`)
      .join('');
  }

  function helperHtml(kind) {
    if (!kind) return '';
    const titles = {
      caesar: 'Таблица алфавита с номерами (для сдвига)',
      atbash: 'Зеркало алфавита: А↔Я, Б↔Ю',
      morse: 'Таблица азбуки Морзе',
      ascii: 'Таблица ASCII (A–Z)'
    };
    const content = kind === 'atbash'
      ? atbashTable()
      : kind === 'morse'
        ? morseTable()
        : kind === 'caesar'
          ? caesarTable()
          : asciiTable();
    return `
      <details class="helper">
        <summary>${titles[kind]}</summary>
        <div class="helper-grid">${content}</div>
      </details>
    `;
  }

  function hintHtml(round) {
    if (isExam() || !round.hint) return '';
    return `
      <div class="game-tools">
        <button class="link-btn" type="button" data-hint>${icon('i-bulb')} Подсказка</button>
      </div>
      <div class="hint-box" id="hintBox" hidden>${esc(round.hint)} <span class="muted">· −2 очка</span></div>
    `;
  }

  /* ---------- HUD ---------- */
  function renderHud() {
    if (!hudEl) return;
    if (!isExam()) {
      hudEl.innerHTML = '';
      return;
    }
    const danger = state.timeLeft <= 60 ? ' hud-chip--danger' : '';
    const hearts = Array.from({ length: state.game.lives }, (_, i) =>
      `<svg class="icon ${i < state.lives ? '' : 'is-empty'}" aria-hidden="true"><use href="#i-heart"/></svg>`
    ).join('');
    hudEl.innerHTML = `
      <span class="hud-chip${danger}" id="hudTimer" aria-label="Осталось времени">
        ${icon('i-clock')} <span id="hudTimerValue">${formatTime(state.timeLeft)}</span>
      </span>
      <span class="hud-chip" aria-label="Жизни: ${state.lives} из ${state.game.lives}">
        <span class="hud-lives">${hearts}</span>
      </span>
    `;
  }

  function updateTimer() {
    const value = $('#hudTimerValue');
    const chip = $('#hudTimer');
    if (value) value.textContent = formatTime(state.timeLeft);
    if (chip) chip.classList.toggle('hud-chip--danger', state.timeLeft <= 60);
  }

  /* ---------- Отрисовка раунда ---------- */
  function updateRoundLabel() {
    const total = state.game.rounds.length;
    roundLabel.textContent = `${isExam() ? 'Вопрос' : 'Задание'} ${state.roundIndex + 1} из ${total}`;
  }

  function updateDots(allDone = false) {
    dots.innerHTML = state.game.rounds.map((_, i) => {
      let cls = 'round-dot';
      if (allDone || i < state.roundIndex || (i === state.roundIndex && state.answered)) cls += ' is-done';
      if (!allDone && i === state.roundIndex) cls += ' is-current';
      return `<span class="${cls}"></span>`;
    }).join('');
  }

  function renderRoundHtml(round) {
    if (round.type === 'slider') {
      return `
        <p class="game-prompt">Покрути сдвиг, пока послание не станет читаемым. <strong>Найди ключ.</strong></p>
        <div class="cipher-box" id="caesarOutput" aria-live="polite">${caesar(round.cipher, 0)}</div>
        <p class="cipher-note">Шифротекст · сдвиг <span id="shiftNote">0</span></p>
        <div class="slider-control">
          <div class="shift-label"><span>Сдвиг алфавита</span><output id="shiftValue">0</output></div>
          <input type="range" id="shiftRange" min="0" max="32" value="0" step="1" aria-label="Сдвиг алфавита от 0 до 32">
        </div>
        ${hintHtml(round)}
        <div class="feedback" id="feedback" role="status" aria-live="polite" hidden></div>
      `;
    }

    if (round.type === 'choice') {
      return `
        <p class="game-prompt">${esc(round.question)}</p>
        <div class="choice-list" id="choiceList" role="radiogroup" aria-label="Варианты ответа">
          ${round.options.map((opt, i) => `
            <button class="choice" type="button" data-choice="${i}" role="radio" aria-checked="false">
              <span class="choice-letter">${LETTERS[i]}</span>
              <span>${esc(opt)}</span>
            </button>
          `).join('')}
        </div>
        ${helperHtml(round.table)}
        <div class="feedback" id="feedback" role="status" aria-live="polite" hidden></div>
      `;
    }

    if (round.type === 'input') {
      const boxClass = round.displayKind === 'binary' ? ' cipher-box--binary' : round.displayKind === 'morse' ? ' cipher-box--morse' : '';
      const display = round.display ? `<div class="cipher-box${boxClass}">${esc(round.display)}</div>` : '';
      const play = round.displayKind === 'morse'
        ? `<div class="morse-actions"><button class="btn btn-outline btn-sm" type="button" id="playMorse">${icon('i-play')} Прослушать</button></div>`
        : '';
      return `
        <p class="game-prompt">${esc(round.prompt)}</p>
        ${display}
        ${play}
        <div class="answer-field">
          <label class="field"><span>Твой ответ</span>
            <input type="text" id="answerInput" placeholder="${esc(round.placeholder || 'ВВЕДИ ОТВЕТ')}" autocomplete="off" spellcheck="false" maxlength="60">
          </label>
        </div>
        ${helperHtml(round.table)}
        ${hintHtml(round)}
        <div class="feedback" id="feedback" role="status" aria-live="polite" hidden></div>
      `;
    }

    if (round.type === 'order') {
      return `
        <p class="game-prompt">${esc(round.prompt)}</p>
        <div class="word-bank" id="wordBank" aria-label="Перемешанные слова"></div>
        <div class="answer-line" id="answerLine" aria-label="Твой ответ"></div>
        ${hintHtml(round)}
        <div class="feedback" id="feedback" role="status" aria-live="polite" hidden></div>
      `;
    }

    if (round.type === 'platformer') {
      return `
        <p class="game-prompt">${esc(round.prompt)}</p>
        <div class="platformer" id="platformer">
          <div class="platformer-hud">
            <span class="pf-chip" id="pfLevel"></span>
            <span class="pf-chip pf-chip--letters">Буквы <strong id="pfLetters"></strong><span class="pf-count" id="pfCount"></span></span>
            <span class="pf-chip pf-chip--lives" id="pfLives" aria-label="Жизни"></span>
            <span class="pf-chip pf-chip--time" id="pfTime"></span>
          </div>
          <div class="platformer-stage">
            <canvas id="pfCanvas" width="800" height="440" role="img" aria-label="Игровое поле: лабиринт с буквами и стражами"></canvas>
          </div>
          <div class="platformer-controls" aria-label="Управление">
            <button class="pf-btn" type="button" data-pf="left" aria-label="Двигаться влево">◀</button>
            <button class="pf-btn pf-btn--jump" type="button" data-pf="jump" aria-label="Прыгнуть">↑ Прыжок</button>
            <button class="pf-btn" type="button" data-pf="right" aria-label="Двигаться вправо">▶</button>
          </div>
          <p class="platformer-tip">Клавиатура: ← → или A/D — движение, пробел / ↑ / W — прыжок, R — начать уровень заново.</p>
          ${hintHtml(round)}
          <div class="feedback" id="feedback" role="status" aria-live="polite" hidden></div>
        </div>
      `;
    }

    if (round.type === 'maze') {
      return `
        <p class="game-prompt">${esc(round.prompt)}</p>
        <div class="arcade" id="mazeGame">
          <div class="arcade-hud">
            <span class="arcade-chip" id="mzLevel"></span>
            <span class="arcade-chip">Буквы <strong id="mzLetters"></strong><span class="arcade-count" id="mzCount"></span></span>
            <span class="arcade-chip" id="mzLives" aria-label="Жизни"></span>
            <span class="arcade-chip" id="mzLight"></span>
            <span class="arcade-chip arcade-chip--time" id="mzTime"></span>
          </div>
          <div class="arcade-stage arcade-stage--maze">
            <canvas id="mzCanvas" width="684" height="468" role="img" aria-label="Тёмный лабиринт с буквами и стражами"></canvas>
          </div>
          <div class="arcade-controls" aria-label="Управление">
            <button class="pf-btn" type="button" data-mz="left" aria-label="Влево">◀</button>
            <div class="arcade-controls-stack">
              <button class="pf-btn" type="button" data-mz="up" aria-label="Вверх">▲</button>
              <button class="pf-btn" type="button" data-mz="down" aria-label="Вниз">▼</button>
            </div>
            <button class="pf-btn" type="button" data-mz="right" aria-label="Вправо">▶</button>
            <button class="pf-btn pf-btn--light" type="button" data-mz="light" aria-label="Включить фонарь">Свет</button>
          </div>
          <p class="platformer-tip">Стрелки или WASD — движение, F — фонарь. Светится только область рядом с тобой.</p>
          ${hintHtml(round)}
          <div class="feedback" id="feedback" role="status" aria-live="polite" hidden></div>
        </div>
      `;
    }

    if (round.type === 'aim') {
      return `
        <p class="game-prompt">${esc(round.prompt)}</p>
        <div class="arcade" id="aimGame">
          <div class="arcade-hud">
            <span class="arcade-chip">Попадания <strong id="amHits">0</strong></span>
            <span class="arcade-chip">Промахи <strong id="amMisses">0</strong></span>
            <span class="arcade-chip arcade-chip--time" id="amTime"></span>
          </div>
          <div class="aim-field" aria-label="Поле с движущимися целями"></div>
          <p class="platformer-tip">Простая аимка: нажимай на появляющиеся круги, пока идёт время. Промах ничего не стоит — просто считается промахом.</p>
          ${hintHtml(round)}
          <div class="feedback" id="feedback" role="status" aria-live="polite" hidden></div>
        </div>
      `;
    }

    if (round.type === 'mirror') {
      return `
        <p class="game-prompt">${esc(round.prompt)}</p>
        <div class="arcade" id="mirrorGame">
          <div class="arcade-hud">
            <span class="arcade-chip" id="mrTask"></span>
            <span class="arcade-chip">Пары <strong id="mrProgress"></strong></span>
            <span class="arcade-chip" id="mrLives" aria-label="Жизни"></span>
            <span class="arcade-chip arcade-chip--time" id="mrTime"></span>
          </div>
          <div class="mirror-board" aria-label="Карточки с буквами"></div>
          <p class="platformer-tip">Нажми две карточки: если буквы зеркальные, они исчезнут. Ошибка стоит одной жизни.</p>
          ${helperHtml('atbash')}
          ${hintHtml(round)}
          <div class="feedback" id="feedback" role="status" aria-live="polite" hidden></div>
        </div>
      `;
    }

    if (round.type === 'reflex') {
      return `
        <p class="game-prompt">${esc(round.prompt)}</p>
        <div class="arcade" id="reflexGame">
          <div class="arcade-hud">
            <span class="arcade-chip">Слово <strong id="rfCount"></strong></span>
            <span class="arcade-chip" id="rfLives" aria-label="Жизни"></span>
          </div>
          <div class="rf-stage" id="rfStage" aria-live="polite"></div>
          <form class="rf-form" id="rfForm">
            <input id="rfInput" type="text" maxlength="16" autocomplete="off" spellcheck="false" placeholder="ВВЕДИ СЛОВО" aria-label="Введи увиденное слово" hidden>
            <button class="btn btn-primary btn-sm" type="submit">Ответить</button>
          </form>
          ${hintHtml(round)}
          <div class="feedback" id="feedback" role="status" aria-live="polite" hidden></div>
        </div>
      `;
    }

    return '<p class="game-prompt">Не удалось загрузить задание.</p>';
  }

  function stopEngine() {
    if (window.CC_PLATFORMER) window.CC_PLATFORMER.stop();
    if (window.CC_MAZE) window.CC_MAZE.stop();
    if (window.CC_AIM) window.CC_AIM.stop();
    if (window.CC_MIRROR) window.CC_MIRROR.stop();
    if (window.CC_REFLEX) window.CC_REFLEX.stop();
  }

  function renderRound() {
    const game = state.game;
    const round = currentRound();

    stopEngine();
    state.answered = false;
    state.attempts = 0;
    state.hintUsed = false;
    state.selectedChoice = null;
    state.selectedWords = [];

    kickerEl.textContent = isExam() ? 'Финал · экзамен' : `Тренажёр ${game.num}`;
    titleEl.textContent = game.title;
    renderHud();

    body.innerHTML = renderRoundHtml(round);
    checkBtn.hidden = ['platformer', 'maze', 'aim', 'mirror', 'reflex'].includes(round.type);
    checkBtn.disabled = false;
    checkBtn.textContent = 'Проверить';
    updateRoundLabel();
    updateDots();
    body.scrollTop = 0;

    bindRound();
  }

  function bindRound() {
    const round = currentRound();

    const range = $('#shiftRange');
    if (range) {
      range.addEventListener('input', () => {
        const shift = Number(range.value);
        $('#shiftValue').textContent = shift;
        $('#shiftNote').textContent = shift;
        $('#caesarOutput').textContent = caesar(round.cipher, -shift);
      });
    }

    $$('.choice', body).forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.answered) return;
        state.selectedChoice = Number(btn.dataset.choice);
        $$('.choice', body).forEach((b) => {
          const active = b === btn;
          b.classList.toggle('is-selected', active);
          b.setAttribute('aria-checked', String(active));
        });
      });
    });

    const input = $('#answerInput');
    if (input) {
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          check();
        }
      });
    }

    const play = $('#playMorse');
    if (play) {
      play.addEventListener('click', () => {
        playMorse(round.display);
        play.disabled = true;
        const original = play.innerHTML;
        play.textContent = 'Сигнал отправлен…';
        setTimeout(() => {
          play.innerHTML = original;
          play.disabled = false;
        }, 2400);
      });
    }

    body.querySelectorAll('[data-hint]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const box = $('#hintBox');
        if (!box) return;
        box.hidden = false;
        state.hintUsed = true;
        state.hintsUsed += 1;
        btn.disabled = true;
        btn.textContent = 'Подсказка использована (−2 очка)';
      });
    });

    if (round.type === 'order') renderOrder();

    if (round.type === 'platformer') {
      const mount = $('#platformer');
      if (mount && window.CC_PLATFORMER) {
        window.CC_PLATFORMER.start({
          mount,
          level: round,
          onComplete: (info) => {
            success(`Уровень пройден! Слово «${esc(info.word)}». ${esc(round.explanation)}`);
          },
          onFail: (reason) => {
            failRound(reason === 'time'
              ? `Время вышло. ${esc(round.explanation)}`
              : `Стражи поймали тебя. ${esc(round.explanation)}`);
          }
        });
      }
    }

    if (round.type === 'maze') {
      const mount = $('#mazeGame');
      if (mount && window.CC_MAZE) {
        window.CC_MAZE.start({
          mount,
          level: round,
          onComplete: (info) => {
            success(`Выход найден! Слово «${esc(info.word)}». ${esc(round.explanation)}`);
          },
          onFail: (reason) => {
            failRound(reason === 'time'
              ? `Время вышло. ${esc(round.explanation)}`
              : `Ты заблудился и выбился из сил. ${esc(round.explanation)}`);
          }
        });
      }
    }

    if (round.type === 'aim') {
      const mount = $('#aimGame');
      if (mount && window.CC_AIM) {
        window.CC_AIM.start({
          mount,
          level: round,
          onComplete: () => success(`Ответ собран! ${esc(round.explanation)}`),
          onFail: (reason) => {
            failRound(reason === 'time'
              ? `Время вышло. ${esc(round.explanation)}`
              : `Все жизни потеряны. ${esc(round.explanation)}`);
          }
        });
      }
    }

    if (round.type === 'mirror') {
      const mount = $('#mirrorGame');
      if (mount && window.CC_MIRROR) {
        window.CC_MIRROR.start({
          mount,
          level: round,
          onComplete: () => success(`Все пары найдены! ${esc(round.explanation)}`),
          onFail: (reason) => {
            failRound(reason === 'time'
              ? `Время вышло. ${esc(round.explanation)}`
              : `Все жизни потеряны. ${esc(round.explanation)}`);
          }
        });
      }
    }

    if (round.type === 'reflex') {
      const mount = $('#reflexGame');
      if (mount && window.CC_REFLEX) {
        window.CC_REFLEX.start({
          mount,
          level: round,
          onComplete: () => success(`Серия завершена! ${esc(round.explanation)}`),
          onFail: () => failRound(`Все жизни потеряны. ${esc(round.explanation)}`)
        });
      }
    }
  }

  function renderOrder() {
    const round = currentRound();
    const bank = $('#wordBank');
    const line = $('#answerLine');
    if (!bank || !line) return;

    bank.innerHTML = round.words.map((word, i) => {
      const used = state.selectedWords.includes(i);
      return `<button class="word-chip" type="button" data-bank="${i}" ${used ? 'disabled' : ''}>${esc(word)}</button>`;
    }).join('');

    if (state.selectedWords.length === 0) {
      line.innerHTML = '<span class="answer-line-empty">Здесь появится твоя фраза…</span>';
    } else {
      line.innerHTML = state.selectedWords.map((i) => `
        <button class="word-chip" type="button" data-answer="${i}" title="Убрать слово">${esc(round.words[i])}</button>
      `).join('');
    }

    bank.querySelectorAll('[data-bank]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.answered) return;
        const i = Number(btn.dataset.bank);
        if (!state.selectedWords.includes(i)) {
          state.selectedWords.push(i);
          renderOrder();
        }
      });
    });

    line.querySelectorAll('[data-answer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.answered) return;
        const i = Number(btn.dataset.answer);
        state.selectedWords = state.selectedWords.filter((x) => x !== i);
        renderOrder();
      });
    });
  }

  /* ---------- Обратная связь ---------- */
  function showFeedback(ok, message) {
    const fb = $('#feedback');
    if (!fb) return;
    fb.hidden = false;
    fb.className = 'feedback ' + (ok ? 'is-success' : 'is-error');
    fb.innerHTML = message;
    fb.scrollIntoView({ block: 'nearest' });
  }

  function lockControls() {
    body.querySelectorAll('input, .choice, .word-chip, [data-hint]').forEach((el) => {
      el.disabled = true;
    });
    const play = $('#playMorse');
    if (play) play.disabled = true;
  }

  function success(message) {
    state.answered = true;
    state.firstTry[state.roundIndex] = state.attempts === 0 && !state.hintUsed;

    let score = 10;
    if (!isExam()) {
      score = Math.max(4, 10 - (state.hintUsed ? 2 : 0) - state.attempts * 2);
    }
    state.scores[state.roundIndex] = score;

    showFeedback(true, `${message} <strong class="points">+${score}</strong>`);
    checkBtn.hidden = false;
    checkBtn.textContent = 'Дальше';
    updateDots();
    lockControls();
  }

  function failRound(message, options = {}) {
    state.answered = true;
    state.scores[state.roundIndex] = 0;
    state.firstTry[state.roundIndex] = false;

    if (isExam()) {
      state.lives = Math.max(0, state.lives - 1);
      if (state.lives === 0) state.dead = true;
      renderHud();
    }

    showFeedback(false, message);
    checkBtn.hidden = false;
    checkBtn.textContent = state.dead ? 'Результат' : 'Дальше';
    updateDots();
    lockControls();

    if (options.markChoice) markChoice();
  }

  function markChoice() {
    const round = currentRound();
    $$('.choice', body).forEach((btn) => {
      const i = Number(btn.dataset.choice);
      btn.classList.remove('is-selected');
      if (i === round.correct) btn.classList.add('is-correct');
      if (i === state.selectedChoice) btn.classList.add('is-wrong');
    });
  }

  /* ---------- Проверка ---------- */
  function check() {
    if (!dialog.open || !state.game || state.finished) return;
    if (state.answered) { next(); return; }

    const round = currentRound();

    if (round.type === 'slider') {
      const shift = Number($('#shiftRange').value);
      if (shift === round.shift) {
        success(`Верно! Сдвиг ${round.shift}. Получилось: «${esc(round.plain)}». ${esc(round.explanation)}`);
      } else {
        state.attempts += 1;
        showFeedback(false, 'Пока не читается. Попробуй другой сдвиг — текст должен стать осмысленным.');
      }
      return;
    }

    if (round.type === 'choice') {
      if (state.selectedChoice === null) {
        showFeedback(false, 'Сначала выбери один вариант.');
        return;
      }
      if (state.selectedChoice === round.correct) {
        success(`Верно! ${esc(round.explanation)}`);
      } else {
        failRound(`Не угадал. ${esc(round.explanation)}`, { markChoice: true });
      }
      return;
    }

    if (round.type === 'input') {
      const input = $('#answerInput');
      const value = normalize(input ? input.value : '');
      if (!value) {
        showFeedback(false, 'Сначала введи ответ.');
        return;
      }
      if (value === normalize(round.answer)) {
        success(`Верно! Это «${esc(round.answer)}». ${esc(round.explanation)}`);
      } else {
        state.attempts += 1;
        if (state.attempts >= 3) {
          failRound(`Правильный ответ: <strong>${esc(round.answer)}</strong>. ${esc(round.explanation)}`);
        } else {
          showFeedback(false, `Не совпало. Проверь каждую букву и попробуй ещё раз. Осталось попыток: ${3 - state.attempts}.`);
        }
      }
      return;
    }

    if (round.type === 'order') {
      if (state.selectedWords.length !== round.words.length) {
        showFeedback(false, 'Собери все слова в ответ.');
        return;
      }
      const phrase = state.selectedWords.map((i) => round.words[i]).join(' ');
      if (normalize(phrase) === normalize(round.plain)) {
        success(`Верно! «${esc(round.plain)}». ${esc(round.explanation)}`);
      } else {
        state.attempts += 1;
        if (state.attempts >= 3) {
          failRound(`Правильный порядок: <strong>«${esc(round.plain)}»</strong>. ${esc(round.explanation)}`);
        } else {
          showFeedback(false, `Порядок пока не тот. Попробуй переставить слова. Осталось попыток: ${3 - state.attempts}.`);
        }
      }
    }
  }

  /* ---------- Переход ---------- */
  function next() {
    if (state.dead) { finish('lives'); return; }
    if (state.roundIndex < state.game.rounds.length - 1) {
      state.roundIndex += 1;
      renderRound();
    } else {
      finish('done');
    }
  }

  function finish(reason) {
    if (state.finished) return;
    state.finished = true;
    stopTimer();
    stopEngine();

    const game = state.game;
    const score = state.scores.reduce((sum, value) => sum + (value || 0), 0);
    const max = maxScore();
    const firstTryCount = state.firstTry.filter(Boolean).length;
    const accuracy = Math.round((firstTryCount / game.rounds.length) * 100);
    const elapsed = Math.max(1, Math.round((Date.now() - state.startedAt) / 1000));
    const info = window.CC_APP.completeGame(game.id, score, {
      accuracy,
      time: elapsed,
      tasks: game.rounds.length,
      correct: firstTryCount
    });

    const index = GAMES.findIndex((g) => g.id === game.id);
    const nextGame = GAMES[index + 1];

    let heading;
    let text;
    if (isExam()) {
      if (reason === 'time') {
        heading = 'Время вышло';
        text = 'Результат сохранён. Разбери ошибки и попробуй снова — вопросы те же, порядок тот же.';
      } else if (reason === 'lives') {
        heading = 'Попытки закончились';
        text = 'Ничего страшного: экзамен можно пересдать сколько угодно раз. Главное — понять разбор.';
      } else if (score >= 80) {
        heading = 'Экзамен сдан';
        text = 'Сильный результат. Ты уверенно различаешь шифрование, кодирование и хеширование.';
      } else if (score >= 60) {
        heading = 'Почти получилось';
        text = 'База есть, но несколько тем стоит повторить. Пересдай экзамен, когда будешь готов.';
      } else {
        heading = 'Нужно повторить';
        text = 'Вернись к теории и коротким тренажёрам — после них вопросы станут понятнее.';
      }
    } else if (score >= max - 5) {
      heading = 'Замок открыт';
      text = 'Почти без ошибок. Этот шифр больше не проблема.';
    } else if (score >= max / 2) {
      heading = 'Замок поддался';
      text = 'Задание пройдено. Можно переиграть и выбить максимум — попытки не ограничены.';
    } else {
      heading = 'Тренажёр пройден';
      text = 'Главное — ты разобрался в разборе. Переиграй, чтобы закрепить.';
    }

    body.innerHTML = `
      <div class="game-result">
        <div class="result-icon">${icon(isExam() ? 'i-shield' : 'i-lock')}</div>
        <h3>${heading}</h3>
        <p>${text}</p>
        <div class="result-score">${score}<span> / ${max}</span></div>
        <p>${info.isNewBest ? 'Новый личный рекорд.' : `Лучший результат: ${info.best} из ${max}.`}</p>
        <dl class="result-stats">
          <div><dt>${accuracy}%</dt><dd>точность</dd></div>
          <div><dt>${formatTime(elapsed)}</dt><dd>время</dd></div>
          <div><dt>${state.hintsUsed}</dt><dd>подсказок</dd></div>
        </dl>
        <div class="result-actions">
          <button class="btn btn-outline btn-sm" type="button" data-replay>Ещё раз</button>
          ${nextGame
            ? `<button class="btn btn-primary btn-sm" type="button" data-next-game="${nextGame.id}">Следующий тренажёр</button>`
            : '<button class="btn btn-primary btn-sm" type="button" data-go-progress>К прогрессу</button>'}
          <button class="btn btn-ghost btn-sm" type="button" data-close-game>Закрыть</button>
        </div>
      </div>
    `;

    checkBtn.hidden = true;
    updateDots(true);
    body.scrollTop = 0;
    window.CC_APP.toast(`${game.title}: ${score} из ${max}`);
  }

  function replay() {
    state.finished = false;
    state.dead = false;
    state.roundIndex = 0;
    state.scores = [];
    state.firstTry = [];
    state.hintsUsed = 0;
    state.startedAt = Date.now();
    if (isExam()) {
      state.lives = state.game.lives;
      state.timeLeft = state.game.timeLimit;
      startTimer();
    }
    renderRound();
  }

  /* ---------- Таймер ---------- */
  function startTimer() {
    stopTimer();
    state.timerId = setInterval(() => {
      state.timeLeft -= 1;
      updateTimer();
      if (state.timeLeft <= 0) {
        stopTimer();
        finish('time');
      }
    }, 1000);
  }

  function stopTimer() {
    if (state.timerId) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  /* ---------- Звук Морзе ---------- */
  function playMorse(morse) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      window.CC_APP.toast('Браузер не поддерживает звук');
      return;
    }
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') ctx.resume();
    const unit = 0.085;
    let time = ctx.currentTime + 0.06;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 620;
    gain.gain.setValueAtTime(0.0001, time);
    osc.connect(gain);
    gain.connect(ctx.destination);

    const letters = morse.split(' ');
    letters.forEach((letter, li) => {
      [...letter].forEach((sym) => {
        const duration = sym === '-' ? unit * 3 : unit;
        gain.gain.setValueAtTime(0.16, time);
        gain.gain.setValueAtTime(0.16, time + duration);
        gain.gain.setValueAtTime(0.0001, time + duration + 0.005);
        time += duration + unit;
      });
      if (li < letters.length - 1) time += unit * 2;
    });

    osc.start(ctx.currentTime);
    osc.stop(time + 0.2);
    setTimeout(() => ctx.close(), (time - ctx.currentTime + 0.4) * 1000);
  }

  /* ---------- Публичный интерфейс ---------- */
  function open(gameId) {
    const game = GAMES.find((g) => g.id === gameId);
    if (!game) return;

    stopTimer();
    state.game = game;
    state.roundIndex = 0;
    state.scores = [];
    state.firstTry = [];
    state.attempts = 0;
    state.hintsUsed = 0;
    state.hintUsed = false;
    state.answered = false;
    state.finished = false;
    state.selectedChoice = null;
    state.selectedWords = [];
    state.startedAt = Date.now();
    state.dead = false;
    state.lives = game.lives || 0;
    state.timeLeft = game.timeLimit || 0;

    if (!dialog.open) dialog.showModal();
    renderRound();
    if (isExam()) startTimer();
  }

  function close() {
    stopTimer();
    stopEngine();
    if (dialog.open) dialog.close();
  }

  function init() {
    dialog = document.getElementById('gameDialog');
    body = document.getElementById('gameBody');
    checkBtn = document.getElementById('gameCheck');
    roundLabel = document.getElementById('roundLabel');
    dots = document.getElementById('roundDots');
    titleEl = document.getElementById('gameDialogTitle');
    kickerEl = document.getElementById('gameDialogKicker');
    hudEl = document.getElementById('gameHud');
    closeBtn = document.getElementById('gameClose');

    checkBtn.addEventListener('click', check);
    closeBtn.addEventListener('click', close);

    dialog.addEventListener('close', () => {
      stopTimer();
      stopEngine();
      state.finished = false;
    });

    body.addEventListener('click', (e) => {
      const replayBtn = e.target.closest('[data-replay]');
      if (replayBtn) { replay(); return; }

      const nextBtn = e.target.closest('[data-next-game]');
      if (nextBtn) { open(nextBtn.dataset.nextGame); return; }

      const closeGame = e.target.closest('[data-close-game]');
      if (closeGame) { close(); return; }

      const goProgress = e.target.closest('[data-go-progress]');
      if (goProgress) {
        close();
        document.getElementById('progress')?.scrollIntoView({ behavior: 'smooth' });
      }
    });
  }

  document.addEventListener('DOMContentLoaded', init);

  window.CC_GAME = { open, close };
})();

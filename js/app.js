/* =========================================================
   Город Шифров — прогресс, рейтинг и интерфейс
   ========================================================= */
(function () {
  'use strict';

  const { GAMES, TIMELINE, BADGES, LIBRARY, RU, MORSE_RU, TOTAL_MAX, caesar } = window.CC_DATA;
  const STORAGE_KEY = 'ciphercity.v2';

  let store = loadStore();
  let toastTimer = null;

  /* ---------- Хранилище ---------- */
  function uid() {
    if (window.crypto?.randomUUID) return `p_${window.crypto.randomUUID().slice(0, 8)}`;
    return `p_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
  }

  function emptyProfile(name = '') {
    return {
      id: uid(),
      name,
      games: {},
      totalScore: 0,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
  }

  function loadStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { currentId: '', profiles: {} };
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || !parsed.profiles) {
        return { currentId: '', profiles: {} };
      }
      return { currentId: parsed.currentId || '', profiles: parsed.profiles };
    } catch (e) {
      return { currentId: '', profiles: {} };
    }
  }

  function saveStore() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch (e) {
      /* приватный режим — живём без сохранения */
    }
  }

  function recalc(profile) {
    profile.totalScore = Object.values(profile.games || {})
      .reduce((sum, game) => sum + (Number(game.score) || 0), 0);
    profile.updatedAt = Date.now();
    return profile;
  }

  function ensureCurrent() {
    let profile = store.profiles[store.currentId];
    if (!profile) {
      profile = emptyProfile('');
      store.profiles[profile.id] = profile;
      store.currentId = profile.id;
      saveStore();
    }
    return profile;
  }

  function getProfile() {
    return store.profiles[store.currentId] || null;
  }

  function completedCount(profile) {
    if (!profile) return 0;
    return Object.values(profile.games || {}).filter((game) => game.completed).length;
  }

  /* ---------- Утилиты ---------- */
  function $(sel, root = document) { return root.querySelector(sel); }
  function $$(sel, root = document) { return [...root.querySelectorAll(sel)]; }

  function icon(id, cls = 'icon') {
    return `<svg class="${cls}" aria-hidden="true"><use href="#${id}"/></svg>`;
  }

  function esc(value) {
    return String(value).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function plural(n, forms) {
    const abs = Math.abs(n) % 100;
    const last = abs % 10;
    if (abs > 10 && abs < 20) return forms[2];
    if (last > 1 && last < 5) return forms[1];
    if (last === 1) return forms[0];
    return forms[2];
  }

  function pointsLabel(n) {
    return `${n} ${plural(n, ['очко', 'очка', 'очков'])}`;
  }

  /* ---------- Toast ---------- */
  function toast(message) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2800);
  }

  /* ---------- Карточки тренажёров ---------- */
  function renderGameCards() {
    const grid = $('#gameGrid');
    if (!grid) return;
    const profile = getProfile();

    grid.innerHTML = GAMES.map((game) => {
      const entry = profile?.games?.[game.id];
      const done = Boolean(entry?.completed);
      const best = entry?.score || 0;
      const max = game.rounds.length * 10;
      const difficulty = [1, 2, 3]
        .map((n) => `<i class="${n <= game.difficulty ? 'is-on' : ''}"></i>`)
        .join('');
      const status = `<span class="game-status ${done ? 'is-done' : ''}">${done ? 'Пройден' : 'Не начат'}</span>`;

      if (game.id === 'quiz') {
        return `
          <article class="game-card game-card--exam">
            <div class="exam-main">
              <div class="game-card-top">
                <span class="game-num">${game.num}</span>
                <span class="game-icon">${icon(game.icon)}</span>
                ${status}
              </div>
              <h3>${esc(game.title)}</h3>
              <p class="game-desc">${esc(game.description)}</p>
              <div class="game-meta">
                <span class="difficulty" aria-label="Сложность ${game.difficulty} из 3">${difficulty}</span>
                <span>10 вопросов</span>
              </div>
            </div>
            <div class="exam-side">
              <span class="exam-fact">${icon('i-clock')} 6 минут</span>
              <span class="exam-fact">${icon('i-heart')} 3 жизни</span>
              <span class="exam-fact">${icon('i-quiz')} 10 вопросов</span>
              <span class="exam-fact">${icon('i-trophy')} до 100 очков</span>
              <div class="game-best">
                <span>Лучший результат</span>
                <strong>${done ? `${best} / ${max}` : '—'}</strong>
              </div>
              <button class="game-open" type="button" data-open-game="${game.id}">
                ${done ? 'Сдать ещё раз' : 'Сдать экзамен'} ${icon('i-arrow')}
              </button>
            </div>
          </article>
        `;
      }

      return `
        <article class="game-card">
          <div class="game-card-top">
            <span class="game-num">${game.num}</span>
            <span class="game-icon">${icon(game.icon)}</span>
            ${status}
          </div>
          <h3>${esc(game.title)}</h3>
          <p class="game-desc">${esc(game.description)}</p>
          <div class="game-meta">
            <span class="difficulty" aria-label="Сложность ${game.difficulty} из 3">${difficulty}</span>
            <span>${game.rounds.length} ${plural(game.rounds.length, ['задание', 'задания', 'заданий'])}</span>
          </div>
          <div class="game-best">
            <span>Лучший результат</span>
            <strong>${done ? `${best} / ${max}` : '—'}</strong>
          </div>
          <button class="game-open" type="button" data-open-game="${game.id}">
            ${done ? 'Пройти снова' : 'Начать'} ${icon('i-arrow')}
          </button>
        </article>
      `;
    }).join('');
  }

  /* ---------- Таймлайн ---------- */
  function renderTimeline() {
    const list = $('#timeline');
    if (!list) return;
    list.innerHTML = TIMELINE.map((item) => `
      <li class="timeline-item">
        <span class="timeline-year">${esc(item.year)}</span>
        <article class="timeline-card">
          <h3>${esc(item.title)}</h3>
          <p>${esc(item.text)}</p>
          <span class="timeline-tag">${esc(item.tag)}</span>
        </article>
      </li>
    `).join('');
  }

  /* ---------- Шпаргалки ---------- */
  function renderCheatsheets() {
    const caesarBox = $('#cheatCaesar');
    if (caesarBox) {
      caesarBox.innerHTML = [...RU]
        .map((letter, i) => `<span><b>${letter}</b><i>${i}</i></span>`)
        .join('');
    }
    const atbashBox = $('#cheatAtbash');
    if (atbashBox) {
      atbashBox.innerHTML = [...RU]
        .slice(0, 12)
        .map((letter, i) => `<span><b>${letter}</b> ↔ ${RU[32 - i]}</span>`)
        .join('');
    }
    const morseBox = $('#cheatMorse');
    if (morseBox) {
      morseBox.innerHTML = Object.entries(MORSE_RU)
        .slice(0, 12)
        .map(([letter, code]) => `<span><b>${letter}</b> ${code}</span>`)
        .join('');
    }
  }

  /* ---------- Библиотека ---------- */
  function renderLibrary() {
    const grid = $('#libraryGrid');
    if (!grid || !LIBRARY) return;
    grid.innerHTML = LIBRARY.map((article, i) => `
      <article class="library-card">
        <div class="library-card-top">
          <span class="library-num">${String(i + 1).padStart(2, '0')}</span>
          <span class="mini-tag">${esc(article.tag)}</span>
        </div>
        <h3>${esc(article.title)}</h3>
        <p>${esc(article.lead)}</p>
        <button class="library-open" type="button" data-open-article="${article.id}">
          Читать статью
          <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg>
          <span class="library-time">${esc(article.time)}</span>
        </button>
      </article>
    `).join('');
  }

  function openArticle(id) {
    const article = LIBRARY.find((item) => item.id === id);
    if (!article) return;
    const container = $('#articleContent');
    const dialog = $('#articleDialog');
    if (!container || !dialog) return;

    container.innerHTML = `
      <p class="kicker">Библиотека · ${esc(article.tag)}</p>
      <h2 id="articleTitle">${esc(article.title)}</h2>
      <p class="article-lead">${esc(article.lead)}</p>
      <div class="article-text">${article.body.map((p) => `<p>${esc(p)}</p>`).join('')}</div>
      <div class="article-foot">
        <span class="mini-tag">${esc(article.time)} чтения</span>
        <button class="btn btn-outline btn-sm" type="button" data-close-dialog="articleDialog">Закрыть</button>
      </div>
    `;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }

  /* ---------- Прогресс ---------- */
  function refreshUI() {
    const profile = getProfile();
    if (!profile) return;

    const completed = completedCount(profile);
    const total = profile.totalScore || 0;
    const name = profile.name || 'Гость';

    const headerScore = $('#headerScore');
    const headerRing = $('#headerRing');
    const headerName = $('#headerName');
    const headerScoreLink = $('#headerScoreLink');
    if (headerScore) headerScore.textContent = `${total} / ${TOTAL_MAX}`;
    if (headerRing) headerRing.style.setProperty('--p', String(Math.round((total / TOTAL_MAX) * 100)));
    if (headerName) headerName.textContent = name;
    if (headerScoreLink) headerScoreLink.setAttribute('aria-label', `Твой прогресс: ${pointsLabel(total)} из ${TOTAL_MAX}`);

    const progressLabel = $('#progressLabel');
    const scoreLabel = $('#scoreLabel');
    const progressFill = $('#progressFill');
    const progressBar = $('#progressBar');
    if (progressLabel) progressLabel.textContent = `Пройдено ${completed} из ${GAMES.length}`;
    if (scoreLabel) scoreLabel.textContent = pointsLabel(total);
    if (progressFill) progressFill.style.width = `${(completed / GAMES.length) * 100}%`;
    if (progressBar) progressBar.setAttribute('aria-valuenow', String(completed));

    const scoreTotal = $('#scoreTotal');
    if (scoreTotal) scoreTotal.textContent = String(total);

    const segments = $('#scoreSegments');
    if (segments) {
      segments.innerHTML = GAMES.map((game) => {
        const done = Boolean(profile.games?.[game.id]?.completed);
        return `<span class="segment ${done ? 'is-filled' : ''}"></span>`;
      }).join('');
    }

    const nameButtonLabel = $('#nameButtonLabel');
    if (nameButtonLabel) nameButtonLabel.textContent = profile.name ? 'Изменить имя' : 'Указать имя';

    const statGames = $('#statGames');
    const statTasks = $('#statTasks');
    const statAccuracy = $('#statAccuracy');
    const completedGames = GAMES.filter((game) => profile.games?.[game.id]?.completed);
    const solvedTasks = completedGames.reduce((sum, game) => sum + game.rounds.length, 0);
    const accuracy = completedGames.length
      ? Math.round(completedGames.reduce((sum, game) => sum + (profile.games[game.id].accuracy || 0), 0) / completedGames.length)
      : null;
    if (statGames) statGames.textContent = `${completed} / ${GAMES.length}`;
    if (statTasks) statTasks.textContent = `${solvedTasks} / ${GAMES.reduce((sum, game) => sum + game.rounds.length, 0)}`;
    if (statAccuracy) statAccuracy.textContent = accuracy === null ? '—' : `${accuracy}%`;

    const status = $('#progressStatus');
    if (status) {
      if (completed === 0) {
        status.textContent = 'Пока ни один тренажёр не пройден. Начни с Цезаря — дальше пойдёт быстрее.';
      } else if (completed < 3) {
        status.textContent = `Начало положено: ${completed} ${plural(completed, ['тренажёр', 'тренажёра', 'тренажёров'])} из ${GAMES.length}. Впереди Морзе и двоичный код.`;
      } else if (completed < GAMES.length) {
        status.textContent = `${completed} из ${GAMES.length} пройдено. Остался последний рывок — и можно сдавать экзамен.`;
      } else {
        status.textContent = 'Все шесть тренажёров пройдены. Экзамен сдан — можно возвращаться за рекордом.';
      }
    }

    renderBadges(profile, completed, total);
    renderLeaderboard(profile);
    renderGameCards();
  }

  function renderBadges(profile, completed, total) {
    const box = $('#badges');
    if (!box) return;
    const stats = { completed, totalScore: total, games: profile.games || {} };
    box.innerHTML = BADGES.map((badge) => {
      const unlocked = badge.test(stats);
      return `<span class="badge ${unlocked ? '' : 'is-locked'}" title="${unlocked ? 'Получено' : 'Ещё не получено'}">
        ${icon(badge.icon)} ${esc(badge.title)}
      </span>`;
    }).join('');
  }

  function renderLeaderboard(profile) {
    const list = $('#leaderboard');
    const foot = $('#leaderboardFoot');
    if (!list) return;

    const entries = Object.values(store.profiles)
      .filter((item) => (item.totalScore || 0) > 0)
      .sort((a, b) => (b.totalScore || 0) - (a.totalScore || 0))
      .slice(0, 6);

    if (entries.length === 0) {
      list.innerHTML = '<li class="lb-empty">Пока пусто. Пройди первый тренажёр — и попадёшь в рейтинг.</li>';
    } else {
      list.innerHTML = entries.map((item, i) => {
        const isCurrent = item.id === profile.id;
        return `<li class="${i === 0 ? 'is-first' : ''} ${isCurrent ? 'is-current' : ''}">
          <span class="rank">${i + 1}</span>
          <span class="lb-name">${esc(item.name || 'Гость')}${isCurrent ? ' · ты' : ''}</span>
          <span class="lb-score">${pointsLabel(item.totalScore || 0)}</span>
        </li>`;
      }).join('');
    }

    if (foot) {
      foot.textContent = profile.name
        ? `Ты в рейтинге как «${profile.name}». Имя можно изменить в любой момент.`
        : 'Укажи имя — и результат появится в рейтинге.';
    }
  }

  /* ---------- Завершение тренажёра ---------- */
  function completeGame(gameId, score, meta = {}) {
    const profile = getProfile();
    if (!profile) return { best: 0, isNewBest: false, totalScore: 0, completed: 0 };

    const previous = profile.games[gameId]?.score || 0;
    const isNewBest = score > previous;
    profile.games[gameId] = {
      score: Math.max(previous, score),
      completed: true,
      accuracy: Number(meta.accuracy) || 0,
      time: Number(meta.time) || 0,
      tasks: Number(meta.tasks) || 0,
      correct: Number(meta.correct) || 0,
      updatedAt: Date.now()
    };
    recalc(profile);
    saveStore();
    refreshUI();

    return {
      best: profile.games[gameId].score,
      isNewBest,
      totalScore: profile.totalScore,
      completed: completedCount(profile)
    };
  }

  /* ---------- Имя ---------- */
  function openNameDialog() {
    const dialog = $('#nameDialog');
    const input = $('#nameInput');
    const error = $('#nameError');
    if (!dialog) return;
    const profile = getProfile();
    if (input) input.value = profile?.name || '';
    const skip = $('#nameSkip');
    if (skip) skip.textContent = profile?.name ? 'Отмена' : 'Остаться гостем';
    if (error) error.hidden = true;
    if (!dialog.open) dialog.showModal();
    setTimeout(() => input?.focus(), 50);
  }

  function handleNameSubmit(e) {
    e.preventDefault();
    const input = $('#nameInput');
    const error = $('#nameError');
    const name = (input?.value || '').trim();

    if (name.length < 2) {
      if (error) error.hidden = false;
      input?.focus();
      return;
    }

    const profile = getProfile();
    if (!profile) return;
    profile.name = name;
    profile.updatedAt = Date.now();
    saveStore();
    refreshUI();
    if (error) error.hidden = true;
    $('#nameDialog')?.close();
    toast(`Записал: ${name}`);
  }

  /* ---------- Демо в герое ---------- */
  function initHeroDemo() {
    const range = $('#heroShift');
    const output = $('#heroShiftValue');
    const plain = $('#heroPlain');
    const note = $('#heroNote');
    const card = $('#heroCard');
    if (!range || !output || !plain || !note || !card) return;

    const cipher = 'НСЖ РГМЖЗР';

    function update() {
      const shift = Number(range.value);
      output.textContent = String(shift);
      plain.textContent = caesar(cipher, -shift);
      const solved = shift === 3;
      card.classList.toggle('is-solved', solved);
      note.textContent = solved
        ? 'Верно: «КОД НАЙДЕН». Это сдвиг 3 — ключ найден.'
        : 'Двигай ползунок, пока не появится фраза.';
    }

    range.addEventListener('input', update);
    update();
  }

  /* ---------- Самопроверка в теории ---------- */
  function initTheoryCheck() {
    const card = $('#checkCard');
    const feedback = $('#checkFeedback');
    if (!card || !feedback) return;
    const correct = 1;

    $$('.check-option', card).forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        const index = Number(btn.dataset.check);
        const ok = index === correct;

        $$('.check-option', card).forEach((option) => {
          option.disabled = true;
          if (Number(option.dataset.check) === correct) option.classList.add('is-correct');
        });
        if (!ok) btn.classList.add('is-wrong');

        feedback.hidden = false;
        if (ok) {
          feedback.innerHTML = '<strong>Верно.</strong> «УФМЁИЦ РМФ» — это «ПРИВЕТ МИР», зашифрованный сдвигом 4. Без ключа смысл не читается.';
        } else if (index === 0) {
          feedback.innerHTML = '<strong>Мимо.</strong> «ПРИВЕТ МИР» — открытый текст: его читает любой, ключ не нужен.';
        } else {
          feedback.innerHTML = '<strong>Мимо.</strong> Двоичный код — это кодирование, а не шифрование: его легко перевести обратно по таблице.';
        }
      });
    });
  }

  /* ---------- Мобильное меню ---------- */
  function initMobileNav() {
    const toggle = $('#navToggle');
    const nav = $('#mobileNav');
    if (!toggle || !nav) return;

    function setOpen(open) {
      nav.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
    }

    toggle.addEventListener('click', () => setOpen(nav.hidden));
    nav.querySelectorAll('a').forEach((link) => link.addEventListener('click', () => setOpen(false)));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !nav.hidden) setOpen(false);
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth > 900 && !nav.hidden) setOpen(false);
    });
  }

  /* ---------- Пасхалка ---------- */
  function initEasterEgg() {
    const btn = $('#easterEgg');
    const text = $('#easterText');
    if (!btn || !text) return;
    let decoded = false;
    btn.addEventListener('click', () => {
      decoded = !decoded;
      text.textContent = decoded ? btn.dataset.answer : btn.dataset.cipher;
      btn.querySelector('.easter-label').textContent = decoded
        ? 'Пасхалка · расшифровано'
        : 'Пасхалка · атбаш';
      if (decoded) toast('Атбаш: МЯХСЯ → ТАЙНА');
    });
  }

  /* ---------- Сброс ---------- */
  function initReset() {
    const btn = $('#resetProgress');
    if (!btn) return;
    btn.addEventListener('click', () => {
      const profile = getProfile();
      if (!profile) return;
      const who = profile.name ? ` «${profile.name}»` : '';
      if (!window.confirm(`Сбросить прогресс${who}? Все результаты в этом браузере будут удалены.`)) return;
      profile.games = {};
      recalc(profile);
      saveStore();
      refreshUI();
      toast('Прогресс сброшен');
    });
  }

  /* ---------- Инициализация ---------- */
  function init() {
    ensureCurrent();
    Object.values(store.profiles).forEach(recalc);
    saveStore();

    renderTimeline();
    renderCheatsheets();
    renderLibrary();
    refreshUI();
    initHeroDemo();
    initTheoryCheck();
    initMobileNav();
    initEasterEgg();
    initReset();

    const nameButton = $('#nameButton');
    if (nameButton) nameButton.addEventListener('click', openNameDialog);

    const changeName = $('#changeName');
    if (changeName) changeName.addEventListener('click', openNameDialog);

    const nameForm = $('#nameForm');
    if (nameForm) nameForm.addEventListener('submit', handleNameSubmit);

    $$('[data-close-dialog]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dialog = document.getElementById(btn.dataset.closeDialog);
        if (dialog?.open) dialog.close();
      });
    });

    const nameDialog = $('#nameDialog');
    if (nameDialog) {
      nameDialog.addEventListener('click', (e) => {
        if (e.target === nameDialog) nameDialog.close();
      });
    }

    const articleDialog = $('#articleDialog');
    if (articleDialog) {
      articleDialog.addEventListener('click', (e) => {
        if (e.target === articleDialog) articleDialog.close();
      });
    }

    document.addEventListener('click', (e) => {
      const articleBtn = e.target.closest('[data-open-article]');
      if (articleBtn) {
        e.preventDefault();
        openArticle(articleBtn.dataset.openArticle);
        return;
      }

      const dynamicClose = e.target.closest('#articleDialog [data-close-dialog]');
      if (dynamicClose) {
        $('#articleDialog')?.close();
        return;
      }

      const btn = e.target.closest('[data-open-game]');
      if (!btn) return;
      e.preventDefault();
      window.CC_GAME.open(btn.dataset.openGame);
    });
  }

  window.CC_APP = { openGame: (id) => window.CC_GAME.open(id), completeGame, refreshUI, toast };

  document.addEventListener('DOMContentLoaded', init);
})();

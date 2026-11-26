/* =========================================================
   Город Шифров — демо-панель преподавателя
   ========================================================= */
(function () {
  'use strict';

  const { GAMES } = window.CC_DATA;
  const CREDS = { login: 'admin', password: 'cipher2026' };
  const SESSION_KEY = 'ciphercity.admin.session';
  const STORE_KEY = 'ciphercity.admin.v1';

  const DEFAULT_TEXTS = {
    heroTitle: 'Читай то, что скрыто.',
    heroLead: 'Десять тренажёров, 46 заданий и разбор каждой ошибки. От шифра Цезаря до HTTPS — без регистрации и скучных лекций.',
    theoryLead: 'Шифрование не удаляет информацию — оно делает её нечитаемой без ключа. Три понятия, без которых дальше не разобраться.',
    historyLead: 'Шифры старше компьютеров. Восемь остановок, после которых криптография перестаёт быть абстракцией.',
    gamesLead: 'Девять тренажёров и финальный экзамен: аркады, лабиринт, платформер и классические шифры. Ошибаться можно — везде есть разбор.',
    progressLead: 'Результаты сохраняются в этом браузере автоматически. Имя нужно только для рейтинга — его можно указать в любой момент.',
    lifeLead: 'Ты пользуешься криптографией чаще, чем думаешь. Четыре места, где она работает прямо сейчас.'
  };

  const STUDENTS = [
    { name: 'Алиса Морозова', cls: '9А', score: 510, accuracy: 100, passed: 9, exam: 100, seen: 'Сегодня' },
    { name: 'Тимур Волков', cls: '9А', score: 485, accuracy: 94, passed: 9, exam: 80, seen: 'Сегодня' },
    { name: 'София Лебедева', cls: '10Б', score: 465, accuracy: 91, passed: 9, exam: 70, seen: 'Вчера' },
    { name: 'Марк Соколов', cls: '9Б', score: 370, accuracy: 88, passed: 8, exam: 60, seen: 'Вчера' },
    { name: 'Полина Ким', cls: '10А', score: 350, accuracy: 86, passed: 8, exam: 60, seen: '2 дня назад' },
    { name: 'Артём Новиков', cls: '9А', score: 330, accuracy: 82, passed: 8, exam: 50, seen: '2 дня назад' },
    { name: 'Варвара Орлова', cls: '10Б', score: 300, accuracy: 80, passed: 7, exam: null, seen: '3 дня назад' },
    { name: 'Даниил Зайцев', cls: '9Б', score: 280, accuracy: 77, passed: 7, exam: null, seen: '3 дня назад' },
    { name: 'Мария Гусева', cls: '10А', score: 250, accuracy: 74, passed: 6, exam: null, seen: 'Неделю назад' },
    { name: 'Кирилл Егоров', cls: '9А', score: 200, accuracy: 70, passed: 5, exam: null, seen: 'Неделю назад' },
    { name: 'Ева Павлова', cls: '10Б', score: 170, accuracy: 66, passed: 4, exam: null, seen: '2 недели назад' },
    { name: 'Лев Борисов', cls: '9Б', score: 110, accuracy: 60, passed: 3, exam: null, seen: '2 недели назад' }
  ];

  const RESULT_ROWS = [
    ['Алиса Морозова', '9А', 'Экзамен', 100, 100, '23.11.2026'],
    ['Алиса Морозова', '9А', 'Перестановка', 50, 50, '23.11.2026'],
    ['Тимур Волков', '9А', 'Экзамен', 80, 100, '23.11.2026'],
    ['Тимур Волков', '9А', 'Двоичный код', 50, 50, '22.11.2026'],
    ['София Лебедева', '10Б', 'Экзамен', 70, 100, '22.11.2026'],
    ['София Лебедева', '10Б', 'Азбука Морзе', 50, 50, '22.11.2026'],
    ['Марк Соколов', '9Б', 'Экзамен', 60, 100, '21.11.2026'],
    ['Марк Соколов', '9Б', 'Шифр Цезаря', 40, 50, '21.11.2026'],
    ['Полина Ким', '10А', 'Экзамен', 60, 100, '21.11.2026'],
    ['Полина Ким', '10А', 'Атбаш', 40, 50, '20.11.2026'],
    ['Артём Новиков', '9А', 'Экзамен', 40, 100, '20.11.2026'],
    ['Артём Новиков', '9А', 'Перестановка', 40, 50, '20.11.2026'],
    ['Варвара Орлова', '10Б', 'Двоичный код', 40, 50, '19.11.2026'],
    ['Варвара Орлова', '10Б', 'Атбаш', 50, 50, '19.11.2026'],
    ['Даниил Зайцев', '9Б', 'Азбука Морзе', 40, 50, '18.11.2026'],
    ['Даниил Зайцев', '9Б', 'Шифр Цезаря', 40, 50, '18.11.2026'],
    ['Мария Гусева', '10А', 'Шифр Цезаря', 50, 50, '17.11.2026'],
    ['Кирилл Егоров', '9А', 'Азбука Морзе', 30, 50, '16.11.2026'],
    ['Ева Павлова', '10Б', 'Атбаш', 20, 50, '15.11.2026'],
    ['Лев Борисов', '9Б', 'Шифр Цезаря', 20, 50, '14.11.2026']
  ].map((row) => ({
    student: row[0],
    cls: row[1],
    game: row[2],
    score: row[3],
    max: row[4],
    date: row[5]
  }));

  let store = loadStore();
  let editingId = null;
  let toastTimer = null;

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

  function plural(n, forms) {
    const abs = Math.abs(n) % 100;
    const last = abs % 10;
    if (abs > 10 && abs < 20) return forms[2];
    if (last > 1 && last < 5) return forms[1];
    if (last === 1) return forms[0];
    return forms[2];
  }

  function toast(message) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2800);
  }

  /* ---------- Хранилище ---------- */
  function loadStore() {
    const empty = { games: {}, texts: {} };
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return empty;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return empty;
      return {
        games: parsed.games && typeof parsed.games === 'object' ? parsed.games : {},
        texts: parsed.texts && typeof parsed.texts === 'object' ? parsed.texts : {}
      };
    } catch (e) {
      return empty;
    }
  }

  function saveStore() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(store));
    } catch (e) {
      /* приватный режим */
    }
  }

  /* ---------- Представление игр ---------- */
  function gameView(game) {
    const override = store.games[game.id] || {};
    return {
      id: game.id,
      icon: game.icon,
      title: override.title || game.title,
      description: override.description || game.description,
      difficulty: Number(override.difficulty || game.difficulty),
      status: override.status || 'published',
      rounds: game.rounds.length,
      max: game.rounds.length * 10
    };
  }

  function gameViews() {
    return GAMES.map(gameView);
  }

  function effectiveGameTitle(title) {
    const game = GAMES.find((g) => g.title === title);
    return game ? gameView(game).title : title;
  }

  /* ---------- Вход ---------- */
  function setSession(active) {
    try {
      if (active) sessionStorage.setItem(SESSION_KEY, '1');
      else sessionStorage.removeItem(SESSION_KEY);
    } catch (e) {
      /* без сессии */
    }
    $('#loginScreen').hidden = active;
    $('#adminApp').hidden = !active;
    $('#logoutBtn').hidden = !active;
  }

  function initAuth() {
    const form = $('#loginForm');
    const error = $('#loginError');

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const login = $('#loginUser').value.trim();
      const password = $('#loginPass').value;
      if (login === CREDS.login && password === CREDS.password) {
        error.hidden = true;
        setSession(true);
        window.scrollTo({ top: 0 });
        toast('Добро пожаловать в демо-панель');
      } else {
        error.hidden = false;
        $('#loginPass').focus();
      }
    });

    $('#logoutBtn').addEventListener('click', () => {
      setSession(false);
      $('#loginPass').value = '';
      $('#loginUser').focus();
      toast('Вы вышли из панели');
    });

    let active = false;
    try { active = sessionStorage.getItem(SESSION_KEY) === '1'; } catch (e) { active = false; }
    setSession(active);
  }

  /* ---------- Статистика ---------- */
  function renderStats() {
    const box = $('#statCards');
    if (!box) return;
    const total = STUDENTS.reduce((sum, s) => sum + s.score, 0);
    const average = Math.round(total / STUDENTS.length);
    const exams = STUDENTS.filter((s) => (s.exam || 0) >= 60).length;
    const published = gameViews().filter((g) => g.status === 'published').length;

    const cards = [
      { value: STUDENTS.length, label: 'учеников в демо', accent: false },
      { value: average, label: 'средний балл из 510', accent: true },
      { value: exams, label: 'сдали экзамен', accent: false },
      { value: `${published} / ${GAMES.length}`, label: 'игр опубликовано', accent: false }
    ];

    box.innerHTML = cards.map((card) => `
      <div class="stat-card ${card.accent ? 'stat-card--accent' : ''}">
        <strong>${card.value}</strong>
        <span>${esc(card.label)}</span>
      </div>
    `).join('');
  }

  /* ---------- Игры ---------- */
  function renderGames() {
    const box = $('#gameRows');
    if (!box) return;
    const games = gameViews();

    box.innerHTML = games.map((game) => {
      const dots = [1, 2, 3].map((n) => `<i class="${n <= game.difficulty ? 'is-on' : ''}"></i>`).join('');
      return `
        <div class="game-row">
          <span class="game-row-icon">${icon(game.icon)}</span>
          <div class="game-row-main">
            <strong>${esc(game.title)}</strong>
            <span>${esc(game.description)}</span>
          </div>
          <span class="game-row-meta game-row-rounds">${game.rounds} ${plural(game.rounds, ['задание', 'задания', 'заданий'])} · до ${game.max}</span>
          <span class="game-row-meta game-row-difficulty">
            <span class="difficulty-dots" aria-label="Сложность ${game.difficulty} из 3">${dots}</span>
          </span>
          <span class="status game-row-status ${game.status === 'published' ? 'status--published' : 'status--draft'}">
            ${game.status === 'published' ? 'Опубликована' : 'Черновик'}
          </span>
          <button class="icon-btn" type="button" data-edit="${game.id}" aria-label="Настроить ${esc(game.title)}">
            ${icon('i-edit')}
          </button>
        </div>
      `;
    }).join('');

    const count = $('#gamesCount');
    if (count) {
      const published = games.filter((g) => g.status === 'published').length;
      count.textContent = `${published} из ${games.length} опубликовано`;
    }
  }

  function openEdit(id) {
    const game = GAMES.find((g) => g.id === id);
    if (!game) return;
    const view = gameView(game);
    editingId = id;

    $('#editTitle').textContent = view.title;
    $('#editName').value = view.title;
    $('#editDesc').value = view.description;
    $('#editDifficulty').value = String(view.difficulty);
    $('#editStatus').value = view.status;
    $('#editError').hidden = true;

    const dialog = $('#editDialog');
    if (!dialog.open) dialog.showModal();
    setTimeout(() => $('#editName').focus(), 40);
  }

  function initGameEditor() {
    $('#gameRows').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-edit]');
      if (btn) openEdit(btn.dataset.edit);
    });

    $('#editForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = $('#editName').value.trim();
      if (!name) {
        $('#editError').hidden = false;
        $('#editName').focus();
        return;
      }
      store.games[editingId] = {
        title: name,
        description: $('#editDesc').value.trim(),
        difficulty: Number($('#editDifficulty').value),
        status: $('#editStatus').value
      };
      saveStore();
      renderGames();
      renderStats();
      renderResultFilter();
      renderResults();
      $('#editDialog').close();
      toast('Настройки игры сохранены локально');
    });
  }

  /* ---------- Результаты ---------- */
  function renderResultFilter() {
    const select = $('#resultGame');
    if (!select) return;
    const current = select.value;
    select.innerHTML = '<option value="">Все тренажёры</option>' + gameViews()
      .map((g) => {
        const original = GAMES.find((item) => item.id === g.id).title;
        return `<option value="${esc(original)}">${esc(g.title)}</option>`;
      })
      .join('');
    if (current) select.value = current;
  }

  function initResultFilters() {
    const select = $('#resultGame');
    if (!select) return;
    renderResultFilter();

    $('#resultSearch').addEventListener('input', renderResults);
    select.addEventListener('change', renderResults);
    $('#exportCsv').addEventListener('click', exportCsv);
  }

  function filteredResults() {
    const query = ($('#resultSearch')?.value || '').trim().toLowerCase();
    const game = $('#resultGame')?.value || '';
    return RESULT_ROWS.filter((row) => {
      const byName = !query || row.student.toLowerCase().includes(query);
      const byGame = !game || row.game === game;
      return byName && byGame;
    });
  }

  function resultStatus(row) {
    if (row.game === 'Экзамен') {
      return row.score >= 60
        ? { text: 'Сдан', cls: 'status--published' }
        : { text: 'Не сдан', cls: 'status--failed' };
    }
    return { text: 'Пройден', cls: 'status--published' };
  }

  function renderResults() {
    const tbody = $('#resultsTable tbody');
    if (!tbody) return;
    const rows = filteredResults();

    if (rows.length === 0) {
      tbody.innerHTML = '<tr><td class="table-empty" colspan="6">Ничего не найдено. Измени запрос или фильтр.</td></tr>';
    } else {
      tbody.innerHTML = rows.map((row) => {
        const status = resultStatus(row);
        return `
          <tr>
            <td class="cell-name">${esc(row.student)}</td>
            <td class="cell-muted">${esc(row.cls)}</td>
            <td>${esc(effectiveGameTitle(row.game))}</td>
            <td class="cell-score">${row.score} / ${row.max}</td>
            <td class="cell-muted">${esc(row.date)}</td>
            <td><span class="status ${status.cls}">${status.text}</span></td>
          </tr>
        `;
      }).join('');
    }

    const note = $('#resultsNote');
    if (note) {
      note.textContent = `Показано ${rows.length} из ${RESULT_ROWS.length} ${plural(RESULT_ROWS.length, ['попытки', 'попыток', 'попыток'])}. Демо-набор.`;
    }
  }

  function exportCsv() {
    const rows = filteredResults();
    if (rows.length === 0) {
      toast('Нечего экспортировать');
      return;
    }
    const header = ['Ученик', 'Класс', 'Тренажёр', 'Очки', 'Максимум', 'Дата', 'Статус'];
    const lines = [header, ...rows.map((row) => [
      row.student, row.cls, effectiveGameTitle(row.game), row.score, row.max, row.date, resultStatus(row).text
    ])];
    const csv = '\uFEFF' + lines.map((line) => line
      .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
      .join(';')).join('\r\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'cipher-city-results.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`Экспортировано ${rows.length} ${plural(rows.length, ['строка', 'строки', 'строк'])}`);
  }

  /* ---------- Ученики ---------- */
  function renderStudents() {
    const tbody = $('#studentsTable tbody');
    if (!tbody) return;
    const rows = [...STUDENTS].sort((a, b) => b.score - a.score);

    tbody.innerHTML = rows.map((student) => {
      const percent = Math.round((student.passed / GAMES.length) * 100);
      const exam = student.exam === null ? '—' : `${student.exam} / 100`;
      return `
        <tr>
          <td class="cell-name">${esc(student.name)}</td>
          <td class="cell-muted">${esc(student.cls)}</td>
          <td>
            <span class="mini-progress" aria-hidden="true"><span style="width:${percent}%"></span></span>
            ${student.passed} / ${GAMES.length}
          </td>
          <td class="cell-score">${student.score} / 510</td>
          <td class="cell-muted">${student.accuracy}% · экзамен ${exam}</td>
          <td class="cell-muted">${esc(student.seen)}</td>
        </tr>
      `;
    }).join('');

    const count = $('#studentsCount');
    if (count) count.textContent = `${STUDENTS.length} учеников`;
  }

  /* ---------- Тексты ---------- */
  function textValues() {
    return { ...DEFAULT_TEXTS, ...store.texts };
  }

  function fillTexts() {
    const values = textValues();
    const form = $('#textForm');
    if (!form) return;
    Object.keys(DEFAULT_TEXTS).forEach((key) => {
      const field = form.elements.namedItem(key);
      if (field) field.value = values[key];
    });
  }

  function initTexts() {
    fillTexts();

    $('#textForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const texts = {};
      Object.keys(DEFAULT_TEXTS).forEach((key) => {
        const field = form.elements.namedItem(key);
        texts[key] = (field?.value || '').trim();
      });
      store.texts = texts;
      saveStore();
      toast('Тексты сохранены локально');
    });

    $('#resetTexts').addEventListener('click', () => {
      store.texts = {};
      saveStore();
      fillTexts();
      toast('Тексты возвращены к исходным');
    });
  }

  /* ---------- Вкладки ---------- */
  function initTabs() {
    const tabs = $$('.admin-tab');
    const panels = $$('.admin-panels .panel');

    function activate(name, focus = false) {
      tabs.forEach((tab) => {
        const active = tab.dataset.tab === name;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
        if (active && focus) tab.focus();
      });
      panels.forEach((panel) => {
        panel.hidden = panel.id !== `panel-${name}`;
      });
    }

    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => activate(tab.dataset.tab));
      tab.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault();
        const next = (index + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
        activate(tabs[next].dataset.tab, true);
      });
    });

    activate('games');
  }

  /* ---------- Инициализация ---------- */
  function init() {
    initAuth();
    renderStats();
    renderGames();
    initGameEditor();
    initResultFilters();
    renderResults();
    renderStudents();
    initTexts();
    initTabs();

    $$('[data-close-dialog]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dialog = document.getElementById(btn.dataset.closeDialog);
        if (dialog?.open) dialog.close();
      });
    });

    const editDialog = $('#editDialog');
    if (editDialog) {
      editDialog.addEventListener('click', (e) => {
        if (e.target === editDialog) editDialog.close();
      });
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();

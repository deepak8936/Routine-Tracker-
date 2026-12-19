(function () {
  'use strict';

  var STORAGE_KEY = 'routineTrackerPro.v1';
  var DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  var state = loadState();
  var selectedDate = todayStr();

  /* ---------- date helpers (local time, no UTC bugs) ---------- */
  function pad(n) { return String(n).padStart(2, '0'); }
  function fmt(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function todayStr() { return fmt(new Date()); }
  function parseDate(s) {
    var p = s.split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  }
  function addDays(s, n) {
    var d = parseDate(s);
    d.setDate(d.getDate() + n);
    return fmt(d);
  }
  function prettyDate(s) {
    var d = parseDate(s);
    return DAY_NAMES[d.getDay()] + ', ' + d.getDate() + ' ' + MONTH_NAMES[d.getMonth()] + ' ' + d.getFullYear();
  }

  /* ---------- storage ---------- */
  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var p = JSON.parse(raw);
        if (p && Array.isArray(p.tasks) && p.completions && typeof p.completions === 'object') {
          return p;
        }
      }
    } catch (e) { /* ignore corrupted data */ }
    return { tasks: [], completions: {} };
  }
  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* storage full or blocked */ }
  }

  /* ---------- data logic ---------- */
  function tasksFor(date) {
    return state.tasks.filter(function (t) {
      return t.createdAt <= date && (!t.deletedAt || date < t.deletedAt);
    });
  }
  function isDone(id, date) {
    var list = state.completions[date];
    return !!list && list.indexOf(id) !== -1;
  }
  function dayStats(date) {
    var list = tasksFor(date);
    var done = list.filter(function (t) { return isDone(t.id, date); }).length;
    var total = list.length;
    return { total: total, done: done, pct: total ? Math.round((done / total) * 100) : 0 };
  }
  function isPerfect(date) {
    var s = dayStats(date);
    return s.total > 0 && s.done === s.total;
  }
  function earliestDate() {
    if (!state.tasks.length) return null;
    return state.tasks.reduce(function (min, t) { return t.createdAt < min ? t.createdAt : min; }, state.tasks[0].createdAt);
  }
  function currentStreak() {
    var today = todayStr();
    var first = earliestDate();
    if (!first) return 0;
    var d = isPerfect(today) ? today : addDays(today, -1);
    var count = 0;
    while (d >= first && isPerfect(d)) {
      count++;
      d = addDays(d, -1);
    }
    return count;
  }
  function bestStreak() {
    var first = earliestDate();
    if (!first) return 0;
    var today = todayStr();
    var best = 0, run = 0, d = first;
    while (d <= today) {
      if (isPerfect(d)) { run++; if (run > best) best = run; } else if (d !== today) { run = 0; }
      d = addDays(d, 1);
    }
    return best;
  }
  function weekAverage() {
    var today = todayStr();
    var sum = 0, days = 0;
    for (var i = 6; i >= 0; i--) {
      var s = dayStats(addDays(today, -i));
      if (s.total > 0) { sum += s.pct; days++; }
    }
    return days ? Math.round(sum / days) : 0;
  }

  function addTask(name, category) {
    name = name.trim();
    if (!name) return;
    state.tasks.push({
      id: 't' + Date.now() + Math.floor(Math.random() * 1000),
      name: name,
      category: category,
      createdAt: todayStr(),
      deletedAt: null
    });
    saveState();
    render();
  }
  function toggleTask(id, date) {
    if (date > todayStr()) return;
    var list = state.completions[date] || [];
    var idx = list.indexOf(id);
    if (idx === -1) list.push(id); else list.splice(idx, 1);
    if (list.length) state.completions[date] = list; else delete state.completions[date];
    saveState();
    render();
  }
  function deleteTask(id) {
    var task = state.tasks.filter(function (t) { return t.id === id; })[0];
    if (!task) return;
    if (!window.confirm('Delete "' + task.name + '"? Past history will be kept.')) return;
    var today = todayStr();
    if (task.createdAt >= today) {
      state.tasks = state.tasks.filter(function (t) { return t.id !== id; });
      Object.keys(state.completions).forEach(function (date) {
        state.completions[date] = state.completions[date].filter(function (x) { return x !== id; });
        if (!state.completions[date].length) delete state.completions[date];
      });
    } else {
      task.deletedAt = today;
    }
    saveState();
    render();
  }

  /* ---------- DOM helpers ---------- */
  function $(id) { return document.getElementById(id); }
  function el(tag, className, text) {
    var e = document.createElement(tag);
    if (className) e.className = className;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  /* ---------- rendering ---------- */
  function renderDateNav() {
    var today = todayStr();
    $('dateTitle').textContent = prettyDate(selectedDate);
    var sub = '';
    if (selectedDate === today) sub = 'Today';
    else if (selectedDate === addDays(today, -1)) sub = 'Yesterday';
    else sub = 'Past day (you can still edit it)';
    $('dateSub').textContent = sub;
    $('nextDay').disabled = selectedDate >= today;
    $('todayBtn').disabled = selectedDate === today;
  }

  function renderProgress() {
    var s = dayStats(selectedDate);
    $('progressText').textContent = s.done + ' / ' + s.total + ' done (' + s.pct + '%)';
    $('progressFill').style.width = s.pct + '%';
    $('statStreak').textContent = currentStreak();
    $('statBest').textContent = bestStreak();
    $('statWeek').textContent = weekAverage() + '%';
  }

  function renderTasks() {
    var ul = $('taskList');
    ul.innerHTML = '';
    var list = tasksFor(selectedDate);
    var today = todayStr();
    var empty = $('emptyMsg');

    if (!list.length) {
      empty.hidden = false;
      empty.textContent = state.tasks.length
        ? 'No routines were scheduled on this day.'
        : 'No routines yet. Add your first one above.';
    } else {
      empty.hidden = true;
    }

    list.forEach(function (t) {
      var done = isDone(t.id, selectedDate);
      var li = el('li', 'task' + (done ? ' done' : ''));

      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = done;
      cb.setAttribute('aria-label', 'Mark ' + t.name + ' as done');
      cb.addEventListener('change', function () { toggleTask(t.id, selectedDate); });

      li.appendChild(cb);
      li.appendChild(el('span', 'name', t.name));
      li.appendChild(el('span', 'chip', t.category));

      if (done) {
        li.appendChild(el('span', 'chip badge-done', 'Done'));
      } else if (selectedDate < today) {
        li.appendChild(el('span', 'chip badge-missed', 'Missed'));
      }

      var del = el('button', 'del-btn', '\u00d7');
      del.type = 'button';
      del.setAttribute('aria-label', 'Delete ' + t.name);
      del.addEventListener('click', function () { deleteTask(t.id); });
      li.appendChild(del);

      ul.appendChild(li);
    });
  }

  function renderWeekChart() {
    var chart = $('weekChart');
    chart.innerHTML = '';
    var today = todayStr();
    for (var i = 6; i >= 0; i--) {
      (function (date) {
        var s = dayStats(date);
        var col = el('button', 'week-col' + (date === selectedDate ? ' selected' : ''));
        col.type = 'button';
        col.title = prettyDate(date);
        col.addEventListener('click', function () { selectedDate = date; render(); });

        col.appendChild(el('span', 'pct', s.total ? s.pct + '%' : '-'));
        var bar = el('div', 'col-bar' + (s.total ? '' : ' empty-bar'));
        bar.style.height = (s.total ? Math.max(s.pct, 3) * 1.1 : 3) + 'px';
        col.appendChild(bar);
        col.appendChild(el('span', 'lbl', DAY_NAMES[parseDate(date).getDay()]));
        chart.appendChild(col);
      })(addDays(today, -i));
    }
  }

  function renderMissed() {
    var ul = $('missedList');
    ul.innerHTML = '';
    var today = todayStr();
    var counts = {};
    var names = {};
    for (var i = 1; i <= 7; i++) {
      var date = addDays(today, -i);
      tasksFor(date).forEach(function (t) {
        if (!isDone(t.id, date)) {
          counts[t.id] = (counts[t.id] || 0) + 1;
          names[t.id] = t.name;
        }
      });
    }
    var ids = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; });
    if (!ids.length) {
      var li = el('li', null, state.tasks.length ? 'No missed tasks in the last 7 days. Great job!' : 'Add routines to start tracking.');
      ul.appendChild(li);
      return;
    }
    ids.forEach(function (id) {
      var li = el('li');
      li.appendChild(el('span', null, names[id]));
      var n = counts[id];
      li.appendChild(el('span', 'chip ' + (n >= 3 ? 'miss-bad' : 'miss-warn'), 'Missed ' + n + (n === 1 ? ' day' : ' days')));
      ul.appendChild(li);
    });
  }

  function renderBadges() {
    var box = $('badges');
    box.innerHTML = '';
    var best = bestStreak();
    var items = [
      { label: 'Perfect Day', earned: isPerfect(todayStr()) },
      { label: '3-Day Streak', earned: best >= 3 },
      { label: '7-Day Streak', earned: best >= 7 },
      { label: '14-Day Streak', earned: best >= 14 },
      { label: '30-Day Streak', earned: best >= 30 },
      { label: 'Consistent (7-day avg 80%+)', earned: weekAverage() >= 80 }
    ];
    items.forEach(function (b) {
      box.appendChild(el('div', 'award' + (b.earned ? ' earned' : ''), (b.earned ? '\u2713 ' : '') + b.label));
    });
  }

  function renderHistory() {
    var ul = $('historyList');
    ul.innerHTML = '';
    var today = todayStr();
    var shown = 0;
    for (var i = 0; i < 30; i++) {
      (function (date) {
        var s = dayStats(date);
        if (!s.total) return;
        shown++;
        var li = el('li');
        li.addEventListener('click', function () { selectedDate = date; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
        li.appendChild(el('span', 'h-date', prettyDate(date)));
        var bar = el('div', 'h-bar');
        var fill = el('div', 'h-fill');
        fill.style.width = s.pct + '%';
        bar.appendChild(fill);
        li.appendChild(bar);
        li.appendChild(el('span', 'h-count', s.done + '/' + s.total));
        ul.appendChild(li);
      })(addDays(today, -i));
    }
    if (!shown) ul.appendChild(el('li', null, 'History will appear here once you add routines.'));
  }

  function render() {
    renderDateNav();
    renderProgress();
    renderTasks();
    renderWeekChart();
    renderMissed();
    renderBadges();
    renderHistory();
  }

  /* ---------- events ---------- */
  $('prevDay').addEventListener('click', function () { selectedDate = addDays(selectedDate, -1); render(); });
  $('nextDay').addEventListener('click', function () {
    if (selectedDate < todayStr()) { selectedDate = addDays(selectedDate, 1); render(); }
  });
  $('todayBtn').addEventListener('click', function () { selectedDate = todayStr(); render(); });

  $('taskForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var input = $('taskName');
    addTask(input.value, $('taskCategory').value);
    input.value = '';
    input.focus();
  });

  $('exportBtn').addEventListener('click', function () {
    var blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'routine-tracker-data.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  });

  $('resetBtn').addEventListener('click', function () {
    if (window.confirm('This will delete ALL routines and history. Continue?')) {
      state = { tasks: [], completions: {} };
      saveState();
      selectedDate = todayStr();
      render();
    }
  });

  render();
})();

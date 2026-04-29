// ===== 考研加油站 v2 - Mobile-First =====

// ===== Store =====
const Store = {
  _c: {},
  get(k, d = null) {
    if (this._c[k] !== undefined) return this._c[k];
    try { const v = localStorage.getItem('kaoyan_' + k); this._c[k] = v ? JSON.parse(v) : d; return this._c[k]; }
    catch { return d; }
  },
  set(k, v) { this._c[k] = v; localStorage.setItem('kaoyan_' + k, JSON.stringify(v)); },
  getAll() {
    const d = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k.startsWith('kaoyan_')) { try { d[k] = JSON.parse(localStorage.getItem(k)); } catch {} }
    }
    return d;
  },
  importAll(d) {
    Object.entries(d).forEach(([k, v]) => {
      localStorage.setItem(k, JSON.stringify(v));
      if (k.startsWith('kaoyan_')) this._c[k.replace('kaoyan_', '')] = v;
    });
  }
};

// ===== 全局状态 =====
let currentFilter = 'all';
let currentSubjectFilter = 'all';
let editingTaskId = null;
let timerInterval = null;
let timerMode = 'pomodoro';
let timerState = 'idle';
let timerSeconds = 25 * 60;
let timerTotalSeconds = 25 * 60;
let pomodoroCount = 0;
let stopwatchSeconds = 0;
let currentSessionStart = null;
let timerSubject = 'politics';
let chartInstances = {};

const SUBJ = { politics: '政治', english: '英语', math: '数学', major: '专业课', other: '其他' };
const SUBJ_C = { politics: '#e74c3c', english: '#3498db', math: '#2ecc71', major: '#f39c12', other: '#9b59b6' };
let EXAM_DATE = new Date(Store.get('examDate', '2026-12-19'));

// ===== 初始化 =====
document.addEventListener('DOMContentLoaded', () => {
  updateExamCountdown();
  renderTasks();
  renderReminders();
  updateTodaySessions();
  startReminderCheck();
  requestNotifPermission();
  // 考试日期输入框
  const ed = document.getElementById('examDateInput');
  if (ed) ed.value = Store.get('examDate', '2026-12-19');
  setInterval(updateExamCountdown, 60000);
});

// ===== 页面切换 =====
function switchPage(name) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));
  const page = document.getElementById('page-' + name);
  if (page) page.classList.add('active');
  const tab = document.querySelector(`.nav-tab[data-page="${name}"]`);
  if (tab) tab.classList.add('active');
  const titles = { tasks: '📋 任务看板', timer: '⏱️ 专注计时', dashboard: '📊 数据看板', reminders: '🔔 提醒通知', more: '⚙️ 更多' };
  document.getElementById('page-title').textContent = titles[name] || '📚 考研加油站';
  if (name === 'dashboard') renderDashboard();
  if (name === 'more') { renderLogs(); renderJournals(); }
}

// ===== 倒计时 =====
function updateExamCountdown() {
  const days = Math.max(0, Math.ceil((EXAM_DATE - new Date()) / 86400000));
  const badge = document.getElementById('examBadge');
  if (badge) badge.textContent = `距考研 ${days} 天`;
}
function updateExamDate() {
  const v = document.getElementById('examDateInput').value;
  if (v) { Store.set('examDate', v); EXAM_DATE = new Date(v); updateExamCountdown(); toast('考试日期已更新'); }
}

// ===== 任务管理 =====
function getTasks() { return Store.get('tasks', []); }
function saveTasks(t) { Store.set('tasks', t); }

function openAddTask() {
  editingTaskId = null;
  document.getElementById('taskModalTitle').textContent = '新建任务';
  document.getElementById('taskName').value = '';
  document.getElementById('taskSubject').value = 'politics';
  document.getElementById('taskPriority').value = 'medium';
  document.getElementById('taskDue').value = '';
  document.getElementById('taskNote').value = '';
  openModal('taskModal');
}

function openEditTask(id) {
  const t = getTasks().find(x => x.id === id);
  if (!t) return;
  editingTaskId = id;
  document.getElementById('taskModalTitle').textContent = '编辑任务';
  document.getElementById('taskName').value = t.name;
  document.getElementById('taskSubject').value = t.subject;
  document.getElementById('taskPriority').value = t.priority;
  document.getElementById('taskDue').value = t.due || '';
  document.getElementById('taskNote').value = t.note || '';
  openModal('taskModal');
}

function saveTask() {
  const name = document.getElementById('taskName').value.trim();
  if (!name) { toast('请输入任务名称'); return; }
  const subj = document.getElementById('taskSubject').value;
  const pri = document.getElementById('taskPriority').value;
  const due = document.getElementById('taskDue').value;
  const note = document.getElementById('taskNote').value;
  let tasks = getTasks();
  if (editingTaskId) {
    tasks = tasks.map(t => t.id === editingTaskId ? { ...t, name, subject: subj, priority: pri, due, note } : t);
  } else {
    tasks.push({ id: uid(), name, subject: subj, priority: pri, due, note, done: false, createdAt: new Date().toISOString() });
  }
  saveTasks(tasks);
  closeModal('taskModal');
  renderTasks();
  toast(editingTaskId ? '任务已更新 ✅' : '任务已创建 ✅');
}

function toggleTask(id) {
  let tasks = getTasks();
  tasks = tasks.map(t => {
    if (t.id === id) {
      t.done = !t.done;
      if (t.done) { t.doneAt = now(); addLog('task_done', { taskName: t.name, subject: t.subject }); }
      else delete t.doneAt;
    }
    return t;
  });
  saveTasks(tasks);
  renderTasks();
}

function deleteTask(id) {
  if (!confirm('确定删除此任务？')) return;
  saveTasks(getTasks().filter(t => t.id !== id));
  renderTasks();
  toast('任务已删除');
}

function filterTasks(f) {
  currentFilter = f;
  document.querySelectorAll('.task-filters .chip').forEach(b => b.classList.toggle('active', b.dataset.filter === f));
  renderTasks();
}

function filterSubject(s) {
  currentSubjectFilter = s;
  document.querySelectorAll('.subject-tab').forEach(b => b.classList.toggle('active', b.dataset.subject === s));
  renderTasks();
}

function renderTasks() {
  let tasks = getTasks();
  const today = todayStr();
  if (currentFilter === 'today') tasks = tasks.filter(t => t.due === today);
  else if (currentFilter === 'pending') tasks = tasks.filter(t => !t.done);
  else if (currentFilter === 'done') tasks = tasks.filter(t => t.done);
  if (currentSubjectFilter !== 'all') tasks = tasks.filter(t => t.subject === currentSubjectFilter);

  // 排序: 未完成在前, 高优先级在前, 有截止日期在前
  const priOrder = { high: 0, medium: 1, low: 2 };
  tasks.sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (priOrder[a.priority] !== priOrder[b.priority]) return priOrder[a.priority] - priOrder[b.priority];
    if (a.due && b.due) return a.due.localeCompare(b.due);
    if (a.due) return -1;
    if (b.due) return 1;
    return 0;
  });

  const container = document.getElementById('taskListMobile');
  const empty = document.getElementById('taskEmpty');

  if (tasks.length === 0) {
    container.innerHTML = '';
    empty.style.display = '';
    return;
  }
  empty.style.display = 'none';

  container.innerHTML = tasks.map(t => {
    const isOverdue = t.due && !t.done && t.due < today;
    return `<div class="task-item ${t.done ? 'done' : ''}">
      <div class="task-check ${t.done ? 'checked' : ''}" onclick="toggleTask('${t.id}')">${t.done ? '✓' : ''}</div>
      <div class="task-item-body" onclick="openEditTask('${t.id}')">
        <div class="task-item-name">${esc(t.name)}</div>
        <div class="task-item-meta">
          <span class="task-tag tag-subject">${SUBJ[t.subject]}</span>
          ${t.priority === 'high' ? '<span class="task-tag tag-priority-high">🔴 高</span>' : ''}
          ${t.priority === 'low' ? '<span class="task-tag tag-priority-low">🟢 低</span>' : ''}
          ${t.due ? `<span class="task-tag ${isOverdue ? 'tag-overdue' : 'tag-due'}">${isOverdue ? '⚠️ ' : '📅 '}${t.due.slice(5)}</span>` : ''}
        </div>
      </div>
      <div class="task-item-actions">
        <button class="task-act-btn" onclick="deleteTask('${t.id}')">🗑</button>
      </div>
    </div>`;
  }).join('');
}

// ===== 导入导出任务 =====
function openImportModal() { openModal('importModal'); }
function importTasks() {
  const text = document.getElementById('importText').value.trim();
  if (!text) return;
  const lookup = { '政治': 'politics', '英语': 'english', '数学': 'math', '专业课': 'major', '其他': 'other' };
  const tasks = getTasks();
  let count = 0;
  text.split('\n').filter(l => l.trim()).forEach(line => {
    const p = line.split('|').map(s => s.trim());
    if (p.length >= 2) {
      tasks.push({ id: uid(), name: p[1], subject: lookup[p[0]] || 'major', priority: 'medium', due: p[2] || '', note: '', done: false, createdAt: now() });
      count++;
    }
  });
  saveTasks(tasks);
  closeModal('importModal');
  renderTasks();
  toast(`成功导入 ${count} 个任务 ✅`);
}

// ===== 计时器 =====
function setTimerMode(mode) {
  if (timerState === 'running') { if (!confirm('切换将重置当前计时')) return; resetTimer(); }
  timerMode = mode;
  document.getElementById('modePomodoro').classList.toggle('active', mode === 'pomodoro');
  document.getElementById('modeStopwatch').classList.toggle('active', mode === 'stopwatch');
  if (mode === 'pomodoro') { timerSeconds = gFocus() * 60; timerTotalSeconds = timerSeconds; }
  else { stopwatchSeconds = 0; }
  updateTimerUI();
}

function pickTimerSubject(s) {
  timerSubject = s;
  document.querySelectorAll('.subj-pill').forEach(b => b.classList.toggle('active', b.dataset.subj === s));
}

function gFocus() { return parseInt(document.getElementById('focusDuration').value) || 25; }
function gShort() { return parseInt(document.getElementById('shortBreak').value) || 5; }
function gLong() { return parseInt(document.getElementById('longBreak').value) || 15; }
function gInterval() { return parseInt(document.getElementById('longBreakInterval').value) || 4; }

function startTimer() {
  if (timerState === 'paused') timerState = 'running';
  else { timerState = 'running'; currentSessionStart = new Date(); }
  document.getElementById('btnStart').style.display = 'none';
  document.getElementById('btnPause').style.display = '';
  timerInterval = setInterval(() => {
    if (timerMode === 'pomodoro') {
      timerSeconds--;
      if (timerSeconds <= 0) { finishPomodoro(); return; }
    } else {
      stopwatchSeconds++;
    }
    updateTimerUI();
  }, 1000);
}

function pauseTimer() {
  timerState = 'paused';
  clearInterval(timerInterval);
  document.getElementById('btnStart').style.display = '';
  document.getElementById('btnPause').style.display = 'none';
}

function resetTimer() {
  clearInterval(timerInterval);
  timerState = 'idle';
  if (timerMode === 'pomodoro') { timerSeconds = gFocus() * 60; timerTotalSeconds = timerSeconds; }
  else stopwatchSeconds = 0;
  document.getElementById('btnStart').style.display = '';
  document.getElementById('btnPause').style.display = 'none';
  document.getElementById('timerLabel').textContent = '专注时间';
  document.getElementById('timerProgress').style.stroke = '#6c5ce7';
  updateTimerUI();
}

function finishPomodoro() {
  clearInterval(timerInterval);
  pomodoroCount++;
  recordSession(timerSubject, gFocus());
  toast(`🍅 完成！${SUBJ[timerSubject]} ${gFocus()}分钟`);
  playBeep();
  const isLong = pomodoroCount % gInterval() === 0;
  const bm = isLong ? gLong() : gShort();
  timerState = 'break'; timerSeconds = bm * 60; timerTotalSeconds = timerSeconds;
  document.getElementById('timerLabel').textContent = isLong ? '☕ 长休息' : '😌 短休息';
  document.getElementById('timerProgress').style.stroke = '#2ecc71';
  timerInterval = setInterval(() => {
    timerSeconds--;
    if (timerSeconds <= 0) {
      clearInterval(timerInterval);
      toast('休息结束，继续加油！🍅');
      playBeep();
      timerState = 'idle';
      timerSeconds = gFocus() * 60; timerTotalSeconds = timerSeconds;
      document.getElementById('timerLabel').textContent = '专注时间';
      document.getElementById('timerProgress').style.stroke = '#6c5ce7';
      document.getElementById('btnStart').style.display = '';
      document.getElementById('btnPause').style.display = 'none';
      updateTimerUI();
    }
    updateTimerUI();
  }, 1000);
}

function stopStopwatch() {
  if (timerMode !== 'stopwatch' || timerState === 'idle') return;
  clearInterval(timerInterval);
  const mins = Math.round(stopwatchSeconds / 60);
  if (mins >= 1) {
    recordSession(timerSubject, mins);
    toast(`⏱️ 记录 ${SUBJ[timerSubject]} ${mins}分钟`);
  }
  timerState = 'idle'; stopwatchSeconds = 0;
  document.getElementById('btnStart').style.display = '';
  document.getElementById('btnPause').style.display = 'none';
  updateTimerUI();
}

function recordSession(subj, mins) {
  const sessions = Store.get('sessions', []);
  sessions.push({
    id: uid(), subject: subj, minutes: mins, date: todayStr(),
    startTime: currentSessionStart ? currentSessionStart.toISOString() : now(),
    endTime: now(), mode: timerMode
  });
  Store.set('sessions', sessions);
  addLog('study_session', { subject: subj, minutes: mins, mode: timerMode });
  updateTodaySessions();
  const ck = Store.get('checkins', []);
  if (!ck.includes(todayStr())) { ck.push(todayStr()); Store.set('checkins', ck); }
}

function updateTimerUI() {
  const secs = timerMode === 'pomodoro' ? timerSeconds : stopwatchSeconds;
  const m = Math.floor(Math.abs(secs) / 60);
  const s = Math.abs(secs) % 60;
  document.getElementById('timerDisplay').textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  if (timerMode === 'pomodoro') {
    const circ = 2 * Math.PI * 90;
    document.getElementById('timerProgress').style.strokeDashoffset = circ * (1 - timerSeconds / timerTotalSeconds);
  }
}

function updateTodaySessions() {
  const sessions = Store.get('sessions', []).filter(s => s.date === todayStr());
  const totalM = sessions.reduce((s, x) => s + x.minutes, 0);
  const h = Math.floor(totalM / 60), m = totalM % 60;
  document.getElementById('todayTotal').textContent = `${h}h ${m}m`;
  document.getElementById('todayPomodoros').textContent = sessions.filter(s => s.mode === 'pomodoro').length;
  const el = document.getElementById('todaySessions');
  el.innerHTML = sessions.slice().reverse().map(s => `
    <div class="session-item">
      <span class="session-dot" style="background:${SUBJ_C[s.subject]}"></span>
      <span>${SUBJ[s.subject]}</span>
      <span style="margin-left:auto;font-weight:600">${s.minutes}min</span>
      <span style="color:var(--text-secondary);font-size:12px">${new Date(s.startTime).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})}</span>
    </div>
  `).join('') || '<p style="color:var(--text-secondary);font-size:13px;padding:8px 0">今天还没开始学习哦～</p>';
}

function togglePomodoroSettings() {
  document.getElementById('pomodoroSettings').classList.toggle('collapsed');
}

function playBeep() {
  try {
    const c = new (window.AudioContext || window.webkitAudioContext)();
    const o = c.createOscillator(), g = c.createGain();
    o.connect(g); g.connect(c.destination);
    o.frequency.value = 800; o.type = 'sine';
    g.gain.setValueAtTime(0.3, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.01, c.currentTime + 0.5);
    o.start(c.currentTime); o.stop(c.currentTime + 0.5);
  } catch {}
}

// ===== 数据看板 =====
function renderDashboard() {
  const sessions = Store.get('sessions', []);
  const tasks = getTasks();
  const checkins = Store.get('checkins', []);
  // 顶部统计
  document.getElementById('dashStreak').textContent = getStreak();
  const totalH = Math.floor(sessions.reduce((s, x) => s + x.minutes, 0) / 60);
  document.getElementById('dashTotalH').textContent = totalH + 'h';
  document.getElementById('dashTaskDone').textContent = tasks.filter(t => t.done).length;

  renderWeeklyChart(sessions);
  renderPieChart(sessions);
  renderTaskChart(tasks);
  renderTrendChart(sessions);
  renderCalendar(checkins);
  renderAchievements(sessions, tasks, checkins);
}

function renderWeeklyChart(sessions) {
  const days = []; for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); days.push(d.toISOString().slice(0, 10)); }
  const ds = Object.entries(SUBJ).map(([k, l]) => ({
    label: l, backgroundColor: SUBJ_C[k] + '99',
    data: days.map(d => sessions.filter(s => s.date === d && s.subject === k).reduce((a, s) => a + s.minutes, 0))
  }));
  if (chartInstances.w) chartInstances.w.destroy();
  chartInstances.w = new Chart(document.getElementById('weeklyChart'), {
    type: 'bar', data: { labels: days.map(d => d.slice(5)), datasets: ds },
    options: { responsive: true, maintainAspectRatio: true, plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } } }, scales: { x: { stacked: true }, y: { stacked: true, title: { display: true, text: '分钟', font: { size: 11 } } } } }
  });
}

function renderPieChart(sessions) {
  const data = Object.keys(SUBJ).map(k => sessions.filter(s => s.subject === k).reduce((a, s) => a + s.minutes, 0));
  if (chartInstances.p) chartInstances.p.destroy();
  chartInstances.p = new Chart(document.getElementById('subjectPieChart'), {
    type: 'doughnut', data: { labels: Object.values(SUBJ), datasets: [{ data, backgroundColor: Object.values(SUBJ_C) }] },
    options: { responsive: true, plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } } } }
  });
}

function renderTaskChart(tasks) {
  const done = tasks.filter(t => t.done).length, pending = tasks.length - done;
  if (chartInstances.tc) chartInstances.tc.destroy();
  chartInstances.tc = new Chart(document.getElementById('taskCompletionChart'), {
    type: 'doughnut', data: { labels: ['已完成', '待完成'], datasets: [{ data: [done, pending], backgroundColor: ['#2ecc71', '#dfe6e9'] }] },
    options: { responsive: true, plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } } } }
  });
}

function renderTrendChart(sessions) {
  const days = []; for (let i = 29; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); days.push(d.toISOString().slice(0, 10)); }
  const data = days.map(d => sessions.filter(s => s.date === d).reduce((a, s) => a + s.minutes, 0));
  if (chartInstances.t) chartInstances.t.destroy();
  chartInstances.t = new Chart(document.getElementById('trendChart'), {
    type: 'line', data: { labels: days.map(d => d.slice(5)), datasets: [{ label: '分钟', data, borderColor: '#6c5ce7', backgroundColor: '#6c5ce722', fill: true, tension: 0.4, pointRadius: 2 }] },
    options: { responsive: true, plugins: { legend: { display: false } }, scales: { x: { ticks: { maxTicksLimit: 8, font: { size: 10 } } } } }
  });
}

function renderCalendar(checkins) {
  const cal = document.getElementById('streakCalendar');
  const today = todayStr();
  let html = '';
  for (let i = 27; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const ds = d.toISOString().slice(0, 10);
    html += `<div class="streak-day ${checkins.includes(ds) ? 'active' : ''} ${ds === today ? 'today' : ''}" title="${ds}"></div>`;
  }
  cal.innerHTML = html;
}

function renderAchievements(sessions, tasks, checkins) {
  const totalH = sessions.reduce((s, x) => s + x.minutes, 0) / 60;
  const doneT = tasks.filter(t => t.done).length;
  const streak = getStreak();
  const list = [
    { icon: '🌱', name: '初心者', desc: '完成第一个番茄钟', ok: sessions.length > 0 },
    { icon: '🔥', name: '连续7天', desc: '连续打卡7天', ok: streak >= 7 },
    { icon: '💪', name: '百小时', desc: '累计学习100小时', ok: totalH >= 100 },
    { icon: '📚', name: '任务达人', desc: '完成50个任务', ok: doneT >= 50 },
    { icon: '🏅', name: '千小时', desc: '累计学习1000小时', ok: totalH >= 1000 },
    { icon: '👑', name: '考研王者', desc: '连续打卡100天', ok: streak >= 100 },
  ];
  document.getElementById('achievements').innerHTML = list.map(a => `
    <div class="achievement ${a.ok ? '' : 'locked'}">
      <span class="achievement-icon">${a.icon}</span>
      <div><strong>${a.name}</strong><br><small>${a.desc}</small></div>
    </div>
  `).join('');
}

function getStreak() {
  const ck = Store.get('checkins', []).sort();
  let streak = 0, d = todayStr();
  for (let i = 0; i < 365; i++) {
    if (ck.includes(d)) streak++;
    else if (i > 0) break;
    const dt = new Date(d); dt.setDate(dt.getDate() - 1);
    d = dt.toISOString().slice(0, 10);
  }
  return streak;
}

// ===== 提醒系统 =====
function getReminders() { return Store.get('reminders', []); }
function saveReminders(r) { Store.set('reminders', r); }

function openAddReminder() { openModal('reminderModal'); }

function saveReminder() {
  const text = document.getElementById('reminderText').value.trim();
  if (!text) { toast('请输入提醒内容'); return; }
  const reminders = getReminders();
  reminders.push({
    id: uid(), text,
    time: document.getElementById('reminderTime').value,
    repeat: document.getElementById('reminderRepeat').value,
    enabled: true, createdAt: now()
  });
  saveReminders(reminders);
  closeModal('reminderModal');
  renderReminders();
  toast('提醒已设置 🔔');
}

function addPresetReminder(type) {
  const map = {
    'daily-checkin': { text: '☀️ 新的一天，开始学习打卡！', time: '08:00', repeat: 'daily' },
    'daily-review': { text: '🌙 今天辛苦了，花5分钟做个小结', time: '22:00', repeat: 'daily' },
    'weekly-test': { text: '📝 每周模拟考试时间到！', time: '09:00', repeat: 'weekday' },
    'exam-countdown': { text: '🎯 距考研又近一天，加油！', time: '07:30', repeat: 'daily' },
  };
  const p = map[type]; if (!p) return;
  const r = getReminders();
  r.push({ id: uid(), ...p, enabled: true, createdAt: now() });
  saveReminders(r);
  renderReminders();
  toast('预设提醒已添加 ✅');
}

function toggleReminder(id) {
  saveReminders(getReminders().map(r => r.id === id ? { ...r, enabled: !r.enabled } : r));
  renderReminders();
}

function deleteReminder(id) {
  saveReminders(getReminders().filter(r => r.id !== id));
  renderReminders();
  toast('提醒已删除');
}

function renderReminders() {
  const list = getReminders();
  const el = document.getElementById('reminderList');
  const repMap = { daily: '每天', weekday: '工作日', once: '仅一次' };
  el.innerHTML = list.map(r => `
    <div class="reminder-item">
      <div class="toggle-switch ${r.enabled ? 'active' : ''}" onclick="toggleReminder('${r.id}')"></div>
      <div class="reminder-info">
        <div class="reminder-time">${r.time}</div>
        <div class="reminder-text">${esc(r.text)}</div>
        <div class="reminder-repeat">${repMap[r.repeat] || r.repeat}</div>
      </div>
      <button class="reminder-del" onclick="deleteReminder('${r.id}')">&times;</button>
    </div>
  `).join('') || '<p style="color:var(--text-secondary);text-align:center;padding:20px">暂无提醒，点击上方添加或使用快捷预设</p>';
}

function startReminderCheck() {
  setInterval(() => {
    const n = new Date();
    const ts = String(n.getHours()).padStart(2, '0') + ':' + String(n.getMinutes()).padStart(2, '0');
    const day = n.getDay();
    getReminders().filter(r => r.enabled && r.time === ts).forEach(r => {
      if (r.repeat === 'weekday' && (day === 0 || day === 6)) return;
      if (n.getSeconds() < 2) {
        toast(r.text);
        sendNotif(r.text);
        if (r.repeat === 'once') deleteReminder(r.id);
      }
    });
  }, 1000);
}

function requestNotifPermission() {
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
}
function sendNotif(text) {
  if ('Notification' in window && Notification.permission === 'granted') new Notification('考研加油站', { body: text });
}

// ===== 学习日志 =====
function addLog(type, data) {
  const logs = Store.get('logs', []);
  logs.push({ id: uid(), type, data, date: todayStr(), time: now() });
  Store.set('logs', logs);
}

function renderLogs() {
  const logs = Store.get('logs', []);
  const sessions = Store.get('sessions', []);
  const dates = [...new Set([...logs.map(l => l.date), ...sessions.map(s => s.date)])].sort().reverse().slice(0, 30);

  document.getElementById('logList').innerHTML = dates.map(date => {
    const ds = sessions.filter(s => s.date === date);
    const dl = logs.filter(l => l.date === date);
    const totalM = ds.reduce((a, s) => a + s.minutes, 0);
    const sm = {}; ds.forEach(s => { sm[s.subject] = (sm[s.subject] || 0) + s.minutes; });
    const ct = dl.filter(l => l.type === 'task_done').map(l => l.data.taskName);
    return `<div class="log-entry">
      <div class="log-date">📅 ${date} ${dayName(date)}</div>
      <div class="log-details">
        <div class="log-detail">⏱️ ${Math.floor(totalM / 60)}h${totalM % 60}m</div>
        <div class="log-detail">🍅 ${ds.filter(s => s.mode === 'pomodoro').length}</div>
        ${Object.entries(sm).map(([k, v]) => `<div class="log-detail" style="border-left:3px solid ${SUBJ_C[k]}">${SUBJ[k]} ${v}m</div>`).join('')}
      </div>
      ${ct.length ? `<div class="log-tasks">✅ ${ct.map(esc).join('、')}</div>` : ''}
    </div>`;
  }).join('') || '<p style="color:var(--text-secondary);text-align:center;padding:20px">暂无学习记录</p>';
}

function exportLogs() {
  const logs = Store.get('logs', []);
  const sessions = Store.get('sessions', []);
  let text = '# 考研学习日志\n\n';
  const dates = [...new Set([...logs.map(l => l.date), ...sessions.map(s => s.date)])].sort().reverse();
  dates.forEach(date => {
    const ds = sessions.filter(s => s.date === date);
    const dl = logs.filter(l => l.date === date);
    const totalM = ds.reduce((a, s) => a + s.minutes, 0);
    text += `## ${date} ${dayName(date)}\n- 总学习: ${Math.floor(totalM / 60)}h${totalM % 60}m\n- 番茄: ${ds.filter(s => s.mode === 'pomodoro').length}\n`;
    Object.entries(SUBJ).forEach(([k, l]) => {
      const m = ds.filter(s => s.subject === k).reduce((a, s) => a + s.minutes, 0);
      if (m > 0) text += `- ${l}: ${m}分钟\n`;
    });
    const ct = dl.filter(l => l.type === 'task_done').map(l => l.data.taskName);
    if (ct.length) text += `- 完成: ${ct.join('、')}\n`;
    text += '\n';
  });
  dlFile('考研日志_' + todayStr() + '.md', text);
  toast('日志已导出 📤');
}

// ===== 数据同步 =====
function exportAllData() {
  const data = Store.getAll();
  data._exportDate = now(); data._version = '2.0';
  dlFile('考研备份_' + todayStr() + '.json', JSON.stringify(data, null, 2));
  const h = Store.get('backupHistory', []);
  h.unshift({ date: now(), type: 'export' });
  Store.set('backupHistory', h.slice(0, 20));
  toast('数据已导出 ✅');
}
function importAllData() { document.getElementById('importFileInput').click(); }
function handleImportFile(e) {
  const f = e.target.files[0]; if (!f) return;
  const r = new FileReader();
  r.onload = (ev) => {
    try {
      const data = JSON.parse(ev.target.result);
      if (confirm('导入将覆盖当前数据，确定？')) {
        Store.importAll(data); Store._c = {};
        toast('导入成功，即将刷新');
        setTimeout(() => location.reload(), 1200);
      }
    } catch { toast('文件格式错误'); }
  };
  r.readAsText(f);
}
function copyDataToClipboard() {
  navigator.clipboard.writeText(JSON.stringify(Store.getAll())).then(() => toast('已复制到剪贴板 📋'));
}
function pasteDataFromClipboard() {
  navigator.clipboard.readText().then(text => {
    try {
      const data = JSON.parse(text);
      if (confirm('从剪贴板导入将覆盖数据，确定？')) {
        Store.importAll(data); Store._c = {};
        toast('导入成功，即将刷新');
        setTimeout(() => location.reload(), 1200);
      }
    } catch { toast('剪贴板内容格式错误'); }
  });
}
function testWebDAV() { toast('💡 WebDAV 同步需搭配坚果云使用，本地备份已可用'); }

// ===== 工具函数 =====
function todayStr() { return new Date().toISOString().slice(0, 10); }
function now() { return new Date().toISOString(); }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function esc(s) { const d = document.createElement('div'); d.textContent = s; return d.innerHTML; }
function dayName(ds) { return ['周日','周一','周二','周三','周四','周五','周六'][new Date(ds).getDay()]; }
function dlFile(name, content) {
  const b = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); URL.revokeObjectURL(a.href);
}
function openModal(id) { document.getElementById(id).classList.add('show'); }
function closeModal(id) { document.getElementById(id).classList.remove('show'); }
function toast(text) {
  const t = document.getElementById('toast');
  document.getElementById('toastText').textContent = text;
  t.classList.add('show');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), 3000);
}

// ===== 手动学习日志 =====
let journalAttachments = []; // {name, type, dataUrl}
let editingJournalId = null;
let viewingJournalId = null;
let selectedMood = '';

function getJournals() { return Store.get('journals', []); }
function saveJournals(j) { Store.set('journals', j); }

function openJournalEditor(prefillId) {
  editingJournalId = prefillId || null;
  journalAttachments = [];
  selectedMood = '';
  document.getElementById('journalModalTitle').textContent = prefillId ? '编辑日志' : '写学习日志';
  document.getElementById('journalDate').value = todayStr();
  document.getElementById('journalTitle').value = '';
  document.getElementById('journalSubject').value = '';
  document.getElementById('journalContent').value = '';
  document.querySelectorAll('.mood-btn').forEach(b => b.classList.remove('active'));
  document.getElementById('attachmentPreview').innerHTML = '';

  if (prefillId) {
    const j = getJournals().find(x => x.id === prefillId);
    if (j) {
      document.getElementById('journalDate').value = j.date || todayStr();
      document.getElementById('journalTitle').value = j.title || '';
      document.getElementById('journalSubject').value = j.subject || '';
      document.getElementById('journalContent').value = j.content || '';
      if (j.mood) { selectedMood = j.mood; pickMood(j.mood); }
      if (j.attachments) { journalAttachments = j.attachments; renderAttachmentPreview(); }
    }
  }
  openModal('journalModal');
}

function pickMood(mood) {
  selectedMood = mood;
  document.querySelectorAll('.mood-btn').forEach(b => b.classList.toggle('active', b.dataset.mood === mood));
}

function insertFormat(before, after) {
  const ta = document.getElementById('journalContent');
  const start = ta.selectionStart, end = ta.selectionEnd;
  const text = ta.value;
  const selected = text.substring(start, end) || '文本';
  ta.value = text.substring(0, start) + before + selected + after + text.substring(end);
  ta.focus();
  ta.selectionStart = start + before.length;
  ta.selectionEnd = start + before.length + selected.length;
}

function handleJournalFiles(e) {
  const files = Array.from(e.target.files);
  files.forEach(file => {
    if (file.size > 10 * 1024 * 1024) { toast(`${file.name} 超过10MB，已跳过`); return; }
    const reader = new FileReader();
    reader.onload = (ev) => {
      journalAttachments.push({
        name: file.name,
        type: file.type,
        size: file.size,
        dataUrl: ev.target.result
      });
      renderAttachmentPreview();
    };
    reader.readAsDataURL(file);
  });
  e.target.value = ''; // reset
}

function renderAttachmentPreview() {
  const el = document.getElementById('attachmentPreview');
  el.innerHTML = journalAttachments.map((a, i) => {
    if (a.type.startsWith('image/')) {
      return `<div class="attach-item"><img src="${a.dataUrl}" alt="${esc(a.name)}"><button class="attach-remove" onclick="removeAttachment(${i})">&times;</button></div>`;
    } else if (a.type.startsWith('video/')) {
      return `<div class="attach-item"><span class="attach-video-icon">🎬</span><button class="attach-remove" onclick="removeAttachment(${i})">&times;</button></div>`;
    } else {
      return `<div class="attach-item"><span class="attach-file-icon">📄</span><button class="attach-remove" onclick="removeAttachment(${i})">&times;</button></div>`;
    }
  }).join('');
}

function removeAttachment(idx) {
  journalAttachments.splice(idx, 1);
  renderAttachmentPreview();
}

function saveJournal() {
  const title = document.getElementById('journalTitle').value.trim();
  const content = document.getElementById('journalContent').value.trim();
  if (!title && !content) { toast('请输入标题或内容'); return; }

  const journal = {
    id: editingJournalId || uid(),
    date: document.getElementById('journalDate').value || todayStr(),
    title: title || '无标题日志',
    subject: document.getElementById('journalSubject').value,
    mood: selectedMood,
    content,
    attachments: journalAttachments,
    updatedAt: now()
  };

  let journals = getJournals();
  if (editingJournalId) {
    journals = journals.map(j => j.id === editingJournalId ? { ...j, ...journal } : j);
  } else {
    journal.createdAt = now();
    journals.unshift(journal);
  }
  saveJournals(journals);
  closeModal('journalModal');
  renderJournals();
  toast(editingJournalId ? '日志已更新 ✅' : '日志已保存 ✅');
}

function renderJournals() {
  const journals = getJournals();
  const el = document.getElementById('journalList');
  if (!el) return;
  const moodMap = { great: '😄', good: '🙂', normal: '😐', tired: '😫', sad: '😢' };

  el.innerHTML = journals.map(j => {
    const subjectColor = j.subject ? (SUBJ_C[j.subject] || '#9b59b6') : '';
    const attachCount = (j.attachments || []).length;
    return `<div class="journal-item" onclick="viewJournal('${j.id}')" style="${j.subject ? 'border-left-color:' + subjectColor : ''}">
      <div class="journal-item-header">
        <span class="journal-item-date">${j.date} ${dayName(j.date)}</span>
        ${j.mood ? `<span class="journal-item-mood">${moodMap[j.mood] || ''}</span>` : ''}
        ${j.subject ? `<span class="journal-item-subject">${SUBJ[j.subject] || j.subject}</span>` : ''}
      </div>
      <div class="journal-item-title">${esc(j.title)}</div>
      ${j.content ? `<div class="journal-item-preview">${esc(j.content)}</div>` : ''}
      ${attachCount > 0 ? `<div class="journal-item-attachments"><span>📎 ${attachCount}个附件</span></div>` : ''}
    </div>`;
  }).join('') || '<p style="color:var(--text-secondary);text-align:center;padding:16px;font-size:13px">还没有手动日志，点击上方"写日志"开始记录</p>';
}

function viewJournal(id) {
  const j = getJournals().find(x => x.id === id);
  if (!j) return;
  viewingJournalId = id;
  const moodMap = { great: '😄 状态很好', good: '🙂 还不错', normal: '😐 一般般', tired: '😫 有点累', sad: '😢 不太好' };

  document.getElementById('journalViewTitle').textContent = j.title || '日志详情';
  let html = '<div class="journal-view-meta">';
  html += `<span>📅 ${j.date} ${dayName(j.date)}</span>`;
  if (j.subject) html += `<span>${SUBJ[j.subject] || j.subject}</span>`;
  if (j.mood) html += `<span>${moodMap[j.mood] || j.mood}</span>`;
  html += '</div>';

  if (j.content) {
    // 简单Markdown渲染
    let rendered = esc(j.content)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/~~(.+?)~~/g, '<del>$1</del>')
      .replace(/^## (.+)$/gm, '<h4>$1</h4>')
      .replace(/^- (.+)$/gm, '<li>$1</li>')
      .replace(/\n/g, '<br>');
    html += `<div class="journal-view-content">${rendered}</div>`;
  }

  if (j.attachments && j.attachments.length > 0) {
    html += '<div class="journal-view-attachments"><h4>📎 附件</h4><div class="journal-attach-grid">';
    j.attachments.forEach(a => {
      if (a.type.startsWith('image/')) {
        html += `<div class="journal-attach-thumb" onclick="window.open('${a.dataUrl}')"><img src="${a.dataUrl}" alt="${esc(a.name)}"></div>`;
      } else if (a.type.startsWith('video/')) {
        html += `<div class="journal-attach-thumb"><video src="${a.dataUrl}" controls></video></div>`;
      } else {
        html += `<div class="journal-attach-file" onclick="downloadAttachment('${a.dataUrl}','${esc(a.name)}')"><span>📄</span><span>${esc(a.name.length > 10 ? a.name.slice(0, 10) + '...' : a.name)}</span></div>`;
      }
    });
    html += '</div></div>';
  }

  document.getElementById('journalViewBody').innerHTML = html;
  openModal('journalViewModal');
}

function editJournal(id) {
  closeModal('journalViewModal');
  setTimeout(() => openJournalEditor(id), 300);
}

function deleteJournal(id) {
  if (!confirm('确定删除这篇日志？')) return;
  saveJournals(getJournals().filter(j => j.id !== id));
  closeModal('journalViewModal');
  renderJournals();
  toast('日志已删除');
}

function downloadAttachment(dataUrl, name) {
  const a = document.createElement('a');
  a.href = dataUrl; a.download = name; a.click();
}

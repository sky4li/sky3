/* ============================================================
   TradeLog Pro — script.js
   ============================================================ */

'use strict';

// ==================== STATE ====================
let state = {
  accounts: [],
  trades: [],
  activeAccountId: null,
};

let editingTradeId = null;
let editingAccountId = null;
let pendingImages = []; // base64 array for current form
let calYear = new Date().getFullYear();
let calMonth = new Date().getMonth();
let charts = {};

// ==================== PERSIST ====================
function save() {
  try {
    localStorage.setItem('tlp_state', JSON.stringify(state));
  } catch (e) {
    toast('⚠️ Storage full — try removing old screenshots');
  }
}

function load() {
  const raw = localStorage.getItem('tlp_state');
  if (raw) {
    try { state = JSON.parse(raw); } catch (e) { state = { accounts: [], trades: [], activeAccountId: null }; }
  }
}

// ==================== HELPERS ====================
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2); }

function fmt$(n) {
  if (n === undefined || n === null || n === '') return '—';
  const v = parseFloat(n);
  return (v >= 0 ? '+$' : '-$') + Math.abs(v).toFixed(2);
}

function fmtPct(n) { return (n >= 0 ? '+' : '') + n.toFixed(1) + '%'; }

function activeAccount() { return state.accounts.find(a => a.id === state.activeAccountId) || null; }

function accountTrades(accId) { return state.trades.filter(t => t.accountId === (accId || state.activeAccountId)); }

function toast(msg, duration = 2500) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), duration);
}

function requireAccount() {
  if (!state.activeAccountId) { toast('⚠️ Please create or select an account first'); return false; }
  return true;
}

// ==================== NAVIGATION ====================
function navigate(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById('page-' + page).classList.add('active');
  document.querySelector(`.nav-item[data-page="${page}"]`).classList.add('active');
  // Close sidebar on mobile
  document.getElementById('sidebar').classList.remove('open');

  if (page === 'dashboard') renderDashboard();
  else if (page === 'journal') renderJournal();
  else if (page === 'calendar') renderCalendar();
  else if (page === 'analytics') renderAnalytics();
  else if (page === 'accounts') renderAccounts();
}

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('open');
}

// ==================== ACCOUNTS ====================
function openAccountModal(id) {
  editingAccountId = id || null;
  const title = document.getElementById('acc-modal-title');
  if (id) {
    const acc = state.accounts.find(a => a.id === id);
    title.textContent = 'Edit Account';
    document.getElementById('acc-name').value = acc.name;
    document.getElementById('acc-broker').value = acc.broker;
    document.getElementById('acc-type').value = acc.type;
    document.getElementById('acc-balance').value = acc.startingBalance;
  } else {
    title.textContent = 'New Account';
    document.getElementById('acc-name').value = '';
    document.getElementById('acc-broker').value = '';
    document.getElementById('acc-type').value = 'live';
    document.getElementById('acc-balance').value = '';
  }
  document.getElementById('acc-modal-overlay').classList.add('open');
}

function closeAccountModal(e) {
  if (e && e.target !== document.getElementById('acc-modal-overlay')) return;
  document.getElementById('acc-modal-overlay').classList.remove('open');
  editingAccountId = null;
}

function saveAccount() {
  const name = document.getElementById('acc-name').value.trim();
  const broker = document.getElementById('acc-broker').value.trim();
  const type = document.getElementById('acc-type').value;
  const bal = parseFloat(document.getElementById('acc-balance').value) || 0;

  if (!name) { toast('⚠️ Account name is required'); return; }

  if (editingAccountId) {
    const acc = state.accounts.find(a => a.id === editingAccountId);
    acc.name = name; acc.broker = broker; acc.type = type; acc.startingBalance = bal;
  } else {
    const acc = { id: uid(), name, broker, type, startingBalance: bal };
    state.accounts.push(acc);
    if (!state.activeAccountId) state.activeAccountId = acc.id;
  }
  save();
  closeAccountModal();
  updateNavAccount();
  renderAccounts();
  toast('✅ Account saved');
}

function deleteAccount(id) {
  if (!confirm('Delete this account and all its trades?')) return;
  state.accounts = state.accounts.filter(a => a.id !== id);
  state.trades = state.trades.filter(t => t.accountId !== id);
  if (state.activeAccountId === id) state.activeAccountId = state.accounts[0]?.id || null;
  save();
  updateNavAccount();
  renderAccounts();
  toast('🗑️ Account deleted');
}

function switchAccount(id) {
  state.activeAccountId = id;
  save();
  closeAccountMenu();
  updateNavAccount();
  renderDashboard();
  navigate('dashboard');
}

function renderAccounts() {
  const grid = document.getElementById('accounts-grid');
  if (!state.accounts.length) {
    grid.innerHTML = '<div class="empty-state"><div class="empty-icon">◱</div><p>No accounts yet. Create your first account!</p></div>';
    return;
  }
  grid.innerHTML = state.accounts.map(acc => {
    const trades = accountTrades(acc.id);
    const totalPnl = trades.reduce((s, t) => s + (parseFloat(t.pnl) || 0), 0);
    const currentBal = acc.startingBalance + totalPnl;
    const isActive = acc.id === state.activeAccountId;
    return `
      <div class="account-card ${isActive ? 'active-acc' : ''}">
        <div class="acc-card-top">
          <div>
            <div class="acc-card-name">${acc.name}</div>
            <div class="acc-card-broker">${acc.broker || 'No Broker'}</div>
          </div>
          <span class="acc-type-badge type-${acc.type}">${acc.type}</span>
        </div>
        <div class="acc-balance-row">
          <div class="acc-balance-item">
            <div class="acc-balance-label">Starting</div>
            <div class="acc-balance-val" style="color:var(--text2)">$${acc.startingBalance.toLocaleString()}</div>
          </div>
          <div class="acc-balance-item">
            <div class="acc-balance-label">Current</div>
            <div class="acc-balance-val" style="color:${currentBal >= acc.startingBalance ? 'var(--accent)' : 'var(--red)'}">$${currentBal.toFixed(2)}</div>
          </div>
          <div class="acc-balance-item">
            <div class="acc-balance-label">Trades</div>
            <div class="acc-balance-val" style="color:var(--accent2)">${trades.length}</div>
          </div>
        </div>
        <div class="acc-card-actions">
          ${!isActive ? `<button class="btn-primary" style="padding:7px 14px;font-size:12px" onclick="switchAccount('${acc.id}')">Switch</button>` : `<span style="color:var(--accent);font-size:12px;font-weight:700;padding:7px 0">● Active</span>`}
          <button class="btn-ghost" style="padding:7px 12px;font-size:12px" onclick="openAccountModal('${acc.id}')">Edit</button>
          <button class="btn-danger" style="padding:7px 12px;font-size:12px" onclick="deleteAccount('${acc.id}')">Delete</button>
        </div>
      </div>`;
  }).join('');
}

function updateNavAccount() {
  const acc = activeAccount();
  document.getElementById('nav-acc-name').textContent = acc ? acc.name : 'No Account';
  document.getElementById('nav-acc-type').textContent = acc ? acc.type : 'Select account';
  document.getElementById('nav-acc-avatar').textContent = acc ? acc.name[0].toUpperCase() : '?';
  document.getElementById('dash-account-label').textContent = acc ? `${acc.broker || 'No broker'} · ${acc.type}` : 'Select an account to get started';
}

// Account dropdown
function toggleAccountMenu() {
  const menu = document.getElementById('account-menu');
  const list = document.getElementById('account-menu-list');
  list.innerHTML = state.accounts.map(acc => `
    <div class="acc-menu-item ${acc.id === state.activeAccountId ? 'selected' : ''}" onclick="switchAccount('${acc.id}')">
      <div class="acc-avatar" style="width:28px;height:28px;font-size:12px">${acc.name[0].toUpperCase()}</div>
      <div>
        <div class="acc-menu-name">${acc.name}</div>
        <div class="acc-menu-sub">${acc.broker || '—'} · ${acc.type}</div>
      </div>
    </div>`).join('') || '<div style="padding:10px 12px;color:var(--text3);font-size:13px">No accounts</div>';
  menu.classList.toggle('open');
}
function closeAccountMenu() { document.getElementById('account-menu').classList.remove('open'); }
document.addEventListener('click', e => {
  if (!e.target.closest('#account-switcher') && !e.target.closest('#account-menu')) closeAccountMenu();
});

// ==================== TRADES ====================
function openTradeModal(id) {
  if (!requireAccount()) return;
  editingTradeId = id || null;
  pendingImages = [];
  document.getElementById('trade-modal-title').textContent = id ? 'Edit Trade' : 'New Trade';
  document.querySelectorAll('.tag-btn').forEach(b => b.classList.remove('active'));

  if (id) {
    const t = state.trades.find(x => x.id === id);
    document.getElementById('f-date').value = t.date;
    document.getElementById('f-pair').value = t.pair;
    document.getElementById('f-direction').value = t.direction;
    document.getElementById('f-session').value = t.session;
    document.getElementById('f-entry').value = t.entry;
    document.getElementById('f-sl').value = t.sl;
    document.getElementById('f-tp').value = t.tp;
    document.getElementById('f-lot').value = t.lot;
    document.getElementById('f-risk').value = t.risk;
    document.getElementById('f-rr').value = t.rr;
    document.getElementById('f-result').value = t.result;
    document.getElementById('f-pnl').value = t.pnl;
    document.getElementById('f-notes').value = t.notes;
    (t.tags || []).forEach(tag => {
      const btn = [...document.querySelectorAll('.tag-btn')].find(b => b.textContent.trim() === tag);
      if (btn) btn.classList.add('active');
    });
    pendingImages = t.screenshots ? [...t.screenshots] : [];
  } else {
    document.getElementById('f-date').value = new Date().toISOString().split('T')[0];
    ['f-pair','f-entry','f-sl','f-tp','f-lot','f-risk','f-rr','f-pnl','f-notes'].forEach(id => document.getElementById(id).value = '');
    document.getElementById('f-direction').value = 'BUY';
    document.getElementById('f-session').value = 'London';
    document.getElementById('f-result').value = 'Win';
  }
  renderScreenshotPreviews();
  document.getElementById('trade-modal-overlay').classList.add('open');
}

function closeTradeModal(e) {
  if (e && e.target !== document.getElementById('trade-modal-overlay')) return;
  document.getElementById('trade-modal-overlay').classList.remove('open');
  editingTradeId = null;
}

function saveTrade() {
  const date = document.getElementById('f-date').value;
  const pair = document.getElementById('f-pair').value.trim().toUpperCase();
  if (!date || !pair) { toast('⚠️ Date and Pair are required'); return; }

  const tags = [...document.querySelectorAll('.tag-btn.active')].map(b => b.textContent.trim());

  const trade = {
    id: editingTradeId || uid(),
    accountId: state.activeAccountId,
    date,
    pair,
    direction: document.getElementById('f-direction').value,
    session: document.getElementById('f-session').value,
    entry: parseFloat(document.getElementById('f-entry').value) || '',
    sl: parseFloat(document.getElementById('f-sl').value) || '',
    tp: parseFloat(document.getElementById('f-tp').value) || '',
    lot: parseFloat(document.getElementById('f-lot').value) || '',
    risk: parseFloat(document.getElementById('f-risk').value) || '',
    rr: parseFloat(document.getElementById('f-rr').value) || '',
    result: document.getElementById('f-result').value,
    pnl: parseFloat(document.getElementById('f-pnl').value) || 0,
    notes: document.getElementById('f-notes').value.trim(),
    tags,
    screenshots: pendingImages,
  };

  if (editingTradeId) {
    const idx = state.trades.findIndex(t => t.id === editingTradeId);
    state.trades[idx] = trade;
  } else {
    state.trades.push(trade);
  }
  save();
  closeTradeModal();
  renderJournal();
  toast('✅ Trade saved');
}

function deleteTrade(id) {
  if (!confirm('Delete this trade?')) return;
  state.trades = state.trades.filter(t => t.id !== id);
  save();
  renderJournal();
  toast('🗑️ Trade deleted');
}

function toggleTag(btn, name) { btn.classList.toggle('active'); }

// ==================== SCREENSHOTS ====================
function handleImages(input) {
  const files = Array.from(input.files);
  files.forEach(file => {
    const reader = new FileReader();
    reader.onload = e => {
      pendingImages.push(e.target.result);
      renderScreenshotPreviews();
    };
    reader.readAsDataURL(file);
  });
  input.value = '';
}

function removeImage(idx) {
  pendingImages.splice(idx, 1);
  renderScreenshotPreviews();
}

function renderScreenshotPreviews() {
  const wrap = document.getElementById('screenshots-preview');
  wrap.innerHTML = pendingImages.map((src, i) => `
    <div class="screenshot-thumb" onclick="openLightbox('${src}')">
      <img src="${src}" alt="screenshot ${i+1}">
      <button class="thumb-del" onclick="event.stopPropagation();removeImage(${i})">✕</button>
    </div>`).join('');
}

function openLightbox(src) {
  document.getElementById('lightbox-img').src = src;
  document.getElementById('lightbox').classList.add('open');
}
function closeLightbox() { document.getElementById('lightbox').classList.remove('open'); }

// ==================== JOURNAL RENDER ====================
function getFilteredTrades() {
  const q = (document.getElementById('search-input')?.value || '').toLowerCase();
  const resF = document.getElementById('filter-result')?.value || '';
  const sesF = document.getElementById('filter-session')?.value || '';
  const sort = document.getElementById('filter-sort')?.value || 'date-desc';

  let trades = accountTrades();
  if (q) trades = trades.filter(t =>
    t.pair.toLowerCase().includes(q) ||
    (t.notes || '').toLowerCase().includes(q) ||
    (t.tags || []).join(' ').toLowerCase().includes(q)
  );
  if (resF) trades = trades.filter(t => t.result === resF);
  if (sesF) trades = trades.filter(t => t.session === sesF);

  trades.sort((a, b) => {
    if (sort === 'date-desc') return b.date.localeCompare(a.date);
    if (sort === 'date-asc')  return a.date.localeCompare(b.date);
    if (sort === 'pnl-desc')  return (b.pnl || 0) - (a.pnl || 0);
    if (sort === 'pnl-asc')   return (a.pnl || 0) - (b.pnl || 0);
    return 0;
  });
  return trades;
}

function sessionBadge(s) {
  const cls = s === 'London' ? 'badge-london' : s === 'New York' ? 'badge-ny' : 'badge-asia';
  return `<span class="badge ${cls}">${s}</span>`;
}
function resultBadge(r) {
  const cls = r === 'Win' ? 'badge-win' : r === 'Loss' ? 'badge-loss' : 'badge-be';
  return `<span class="badge ${cls}">${r}</span>`;
}

function renderJournal() {
  const tbody = document.getElementById('journal-tbody');
  const empty = document.getElementById('journal-empty');
  const trades = getFilteredTrades();

  if (!trades.length) { tbody.innerHTML = ''; empty.style.display = 'block'; return; }
  empty.style.display = 'none';

  tbody.innerHTML = trades.map(t => {
    const pnlCls = t.pnl >= 0 ? 'pnl-pos' : 'pnl-neg';
    const tags = (t.tags || []).map(tag => `<span class="tag-pill">${tag}</span>`).join('');
    const hasScr = t.screenshots && t.screenshots.length;
    return `
      <tr>
        <td>${t.date}</td>
        <td><strong>${t.pair}</strong></td>
        <td><span class="badge ${t.direction === 'BUY' ? 'badge-buy' : 'badge-sell'}">${t.direction}</span></td>
        <td>${sessionBadge(t.session)}</td>
        <td>${t.entry || '—'}</td>
        <td>${t.sl || '—'}</td>
        <td>${t.tp || '—'}</td>
        <td>${t.lot || '—'}</td>
        <td>${t.risk ? t.risk + '%' : '—'}</td>
        <td>${t.rr ? t.rr + 'R' : '—'}</td>
        <td>${resultBadge(t.result)}</td>
        <td class="${pnlCls}">${fmt$(t.pnl)}</td>
        <td style="max-width:180px">${tags || '—'}</td>
        <td>
          <div style="display:flex;gap:6px;align-items:center">
            ${hasScr ? `<button class="action-btn" onclick="openLightbox('${t.screenshots[0]}')">📷${t.screenshots.length > 1 ? ' '+t.screenshots.length : ''}</button>` : ''}
            <button class="action-btn" onclick="openTradeModal('${t.id}')">Edit</button>
            <button class="action-btn del" onclick="deleteTrade('${t.id}')">Del</button>
          </div>
        </td>
      </tr>`;
  }).join('');
}

// ==================== DASHBOARD ====================
function calcStats(trades) {
  const wins   = trades.filter(t => t.result === 'Win');
  const losses = trades.filter(t => t.result === 'Loss');
  const total  = trades.length;
  const totalPnl = trades.reduce((s, t) => s + (parseFloat(t.pnl) || 0), 0);
  const winRate = total ? (wins.length / total * 100) : 0;
  const avgRR   = trades.filter(t => t.rr).length
    ? trades.filter(t => t.rr).reduce((s, t) => s + parseFloat(t.rr), 0) / trades.filter(t => t.rr).length : 0;

  // best / worst day
  const byDay = {};
  trades.forEach(t => {
    byDay[t.date] = (byDay[t.date] || 0) + (parseFloat(t.pnl) || 0);
  });
  const dayVals = Object.values(byDay);
  const bestDay  = dayVals.length ? Math.max(...dayVals) : 0;
  const worstDay = dayVals.length ? Math.min(...dayVals) : 0;

  // streaks
  const sorted = [...trades].sort((a,b) => a.date.localeCompare(b.date));
  let curStreak = 0, maxWin = 0, maxLoss = 0, tempW = 0, tempL = 0;
  sorted.forEach(t => {
    if (t.result === 'Win') { tempW++; tempL = 0; }
    else if (t.result === 'Loss') { tempL++; tempW = 0; }
    else { tempW = 0; tempL = 0; }
    maxWin  = Math.max(maxWin, tempW);
    maxLoss = Math.max(maxLoss, tempL);
  });
  // current streak (from end)
  const rev = [...sorted].reverse();
  const firstResult = rev[0]?.result;
  if (firstResult === 'Win') { for (const t of rev) { if (t.result !== 'Win') break; curStreak++; } }
  else if (firstResult === 'Loss') { for (const t of rev) { if (t.result !== 'Loss') break; curStreak--; } }

  // profit factor
  const grossWin  = wins.reduce((s, t) => s + (parseFloat(t.pnl) || 0), 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + (parseFloat(t.pnl) || 0), 0));
  const pf = grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? Infinity : 0;

  return { total, wins: wins.length, losses: losses.length, totalPnl, winRate, avgRR, bestDay, worstDay, curStreak, maxWin, maxLoss, pf };
}

function renderDashboard() {
  const acc    = activeAccount();
  const trades = accountTrades();
  const s      = calcStats(trades);

  document.getElementById('dash-account-label').textContent =
    acc ? `${acc.broker || 'No broker'} · ${acc.type} · Starting $${acc.startingBalance.toLocaleString()}` : 'Select an account to get started';

  const statsData = [
    { label: 'Total P&L',   value: fmt$(s.totalPnl),         color: s.totalPnl >= 0 ? 'green' : 'red',  sub: 'Realized' },
    { label: 'Win Rate',    value: s.winRate.toFixed(1)+'%',  color: 'blue',   sub: `${s.wins}W · ${s.losses}L` },
    { label: 'Total Trades',value: s.total,                   color: 'purple', sub: `${s.wins} wins` },
    { label: 'Avg R:R',     value: s.avgRR.toFixed(2)+'R',   color: 'gold',   sub: 'Risk/Reward' },
    { label: 'Best Day',    value: fmt$(s.bestDay),           color: 'green',  sub: 'Single day' },
    { label: 'Worst Day',   value: fmt$(s.worstDay),          color: 'red',    sub: 'Single day' },
  ];
  document.getElementById('dash-stats').innerHTML = statsData.map(d => `
    <div class="stat-card ${d.color}">
      <div class="stat-label">${d.label}</div>
      <div class="stat-value">${d.value}</div>
      <div class="stat-sub">${d.sub}</div>
    </div>`).join('');

  // streaks
  document.getElementById('streaks-row').innerHTML = [
    { num: s.curStreak >= 0 ? '+'+s.curStreak+'W' : s.curStreak+'L', label: 'Current Streak', color: s.curStreak > 0 ? 'var(--accent)' : s.curStreak < 0 ? 'var(--red)' : 'var(--text2)' },
    { num: s.maxWin,  label: 'Max Win Streak',  color: 'var(--accent)' },
    { num: s.maxLoss, label: 'Max Loss Streak', color: 'var(--red)' },
    { num: isFinite(s.pf) ? s.pf.toFixed(2) : '∞', label: 'Profit Factor', color: 'var(--gold)' },
  ].map(x => `
    <div class="streak-card">
      <div class="streak-num" style="color:${x.color}">${x.num}</div>
      <div class="streak-label">${x.label}</div>
    </div>`).join('');

  renderEquityChart(trades, acc);
  renderWinLossChart(s);
  renderMonthlyChart(trades);
}

// ==================== CHARTS ====================
function destroyChart(key) { if (charts[key]) { charts[key].destroy(); charts[key] = null; } }

const CHART_DEFAULTS = {
  color: '#6b7fa0',
  plugins: { legend: { labels: { color: '#6b7fa0', font: { family: 'DM Sans' } } } },
  scales: {
    x: { ticks: { color: '#4a5a6a', font: { family: 'DM Sans', size: 11 } }, grid: { color: 'rgba(255,255,255,0.04)' } },
    y: { ticks: { color: '#4a5a6a', font: { family: 'DM Sans', size: 11 } }, grid: { color: 'rgba(255,255,255,0.04)' } }
  }
};

function renderEquityChart(trades, acc) {
  const sorted = [...trades].sort((a,b) => a.date.localeCompare(b.date));
  let bal = acc ? acc.startingBalance : 0;
  const labels = ['Start'], data = [bal], colors = [];
  sorted.forEach(t => {
    bal += parseFloat(t.pnl) || 0;
    labels.push(t.date);
    data.push(parseFloat(bal.toFixed(2)));
    colors.push(bal >= (acc ? acc.startingBalance : 0) ? 'rgba(0,229,160,0.8)' : 'rgba(255,71,87,0.8)');
  });

  const change = data.length > 1 ? data[data.length-1] - data[0] : 0;
  const changeEl = document.getElementById('equity-change');
  if (changeEl) {
    changeEl.textContent = fmt$(change);
    changeEl.style.color = change >= 0 ? 'var(--accent)' : 'var(--red)';
  }

  destroyChart('equity');
  const ctx = document.getElementById('equityChart')?.getContext('2d');
  if (!ctx) return;

  const gradient = ctx.createLinearGradient(0, 0, 0, 220);
  gradient.addColorStop(0, 'rgba(0,229,160,0.18)');
  gradient.addColorStop(1, 'rgba(0,229,160,0)');

  charts.equity = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'Balance',
        data,
        borderColor: '#00e5a0',
        backgroundColor: gradient,
        fill: true, tension: 0.4,
        pointRadius: 3, pointBackgroundColor: '#00e5a0', pointBorderColor: 'transparent',
      }]
    },
    options: {
      responsive: true,
      plugins: { legend: { display: false } },
      scales: CHART_DEFAULTS.scales
    }
  });
}

function renderWinLossChart(s) {
  destroyChart('winloss');
  const ctx = document.getElementById('winLossChart')?.getContext('2d');
  if (!ctx) return;
  charts.winloss = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: ['Wins', 'Losses', 'Break Even'],
      datasets: [{
        data: [s.wins, s.losses, s.total - s.wins - s.losses],
        backgroundColor: ['rgba(0,229,160,0.8)', 'rgba(255,71,87,0.8)', 'rgba(255,201,71,0.8)'],
        borderWidth: 0, hoverOffset: 8
      }]
    },
    options: {
      responsive: true, cutout: '68%',
      plugins: { legend: { position: 'bottom', labels: { color: '#6b7fa0', font: { family: 'DM Sans' }, padding: 12, boxWidth: 12 } } }
    }
  });
}

function renderMonthlyChart(trades) {
  const byMonth = {};
  trades.forEach(t => {
    const m = t.date.slice(0, 7);
    byMonth[m] = (byMonth[m] || 0) + (parseFloat(t.pnl) || 0);
  });
  const labels = Object.keys(byMonth).sort();
  const data   = labels.map(l => parseFloat(byMonth[l].toFixed(2)));
  const colors = data.map(v => v >= 0 ? 'rgba(0,229,160,0.75)' : 'rgba(255,71,87,0.75)');

  destroyChart('monthly');
  const ctx = document.getElementById('monthlyChart')?.getContext('2d');
  if (!ctx) return;
  charts.monthly = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: labels.length ? labels : ['No data'],
      datasets: [{ label: 'P&L', data: data.length ? data : [0], backgroundColor: colors, borderRadius: 6, borderSkipped: false }]
    },
    options: {
      responsive: true,
      plugins: { legend: { display: false } },
      scales: CHART_DEFAULTS.scales
    }
  });
}

// ==================== CALENDAR ====================
function calPrev() { calMonth--; if (calMonth < 0) { calMonth = 11; calYear--; } renderCalendar(); }
function calNext() { calMonth++; if (calMonth > 11) { calMonth = 0; calYear++; } renderCalendar(); }

function renderCalendar() {
  const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  document.getElementById('cal-month-label').textContent = `${MONTHS[calMonth]} ${calYear}`;

  const trades = accountTrades();
  const dayMap = {};
  trades.forEach(t => {
    const [y, m] = t.date.split('-').map(Number);
    if (y === calYear && m === calMonth + 1) {
      const d = parseInt(t.date.split('-')[2]);
      if (!dayMap[d]) dayMap[d] = { pnl: 0, count: 0, wins: 0 };
      dayMap[d].pnl   += parseFloat(t.pnl) || 0;
      dayMap[d].count++;
      if (t.result === 'Win') dayMap[d].wins++;
    }
  });

  const firstDay = new Date(calYear, calMonth, 1).getDay();
  const days     = new Date(calYear, calMonth + 1, 0).getDate();
  const today    = new Date();
  let html = '';

  for (let i = 0; i < firstDay; i++) html += '<div class="cal-cell empty"></div>';
  for (let d = 1; d <= days; d++) {
    const isToday = today.getFullYear() === calYear && today.getMonth() === calMonth && today.getDate() === d;
    const info = dayMap[d];
    const pnlHtml = info
      ? `<div class="cal-pnl" style="color:${info.pnl >= 0 ? 'var(--accent)' : 'var(--red)'}">${fmt$(info.pnl)}</div>
         <div class="cal-meta">${info.count} trade${info.count > 1 ? 's' : ''}</div>
         <div class="cal-winrate" style="color:${info.count ? (info.wins/info.count*100 >= 50 ? 'var(--accent)' : 'var(--red)') : 'var(--text3)'}">${info.count ? Math.round(info.wins/info.count*100)+'%' : ''}</div>`
      : '';
    html += `<div class="cal-cell${isToday ? ' today' : ''}" onclick="${info ? `openDayModal(${calYear},${calMonth+1},${d})` : ''}">
      <div class="cal-date-num">${d}</div>${pnlHtml}</div>`;
  }
  document.getElementById('cal-grid').innerHTML = html;
}

function openDayModal(y, m, d) {
  const dateStr = `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
  const trades = accountTrades().filter(t => t.date === dateStr);
  document.getElementById('day-modal-title').textContent = `Trades — ${dateStr}`;
  const totalPnl = trades.reduce((s,t) => s + (parseFloat(t.pnl)||0), 0);
  document.getElementById('day-modal-body').innerHTML = `
    <div style="margin-bottom:16px;padding:16px;background:var(--bg2);border-radius:10px;display:flex;gap:24px">
      <div><div style="font-size:11px;color:var(--text2);margin-bottom:4px">TOTAL P&L</div><div style="font-size:20px;font-weight:700;color:${totalPnl>=0?'var(--accent)':'var(--red)'}">${fmt$(totalPnl)}</div></div>
      <div><div style="font-size:11px;color:var(--text2);margin-bottom:4px">TRADES</div><div style="font-size:20px;font-weight:700">${trades.length}</div></div>
      <div><div style="font-size:11px;color:var(--text2);margin-bottom:4px">WINS</div><div style="font-size:20px;font-weight:700;color:var(--accent)">${trades.filter(t=>t.result==='Win').length}</div></div>
    </div>
    ${trades.map(t => `
      <div style="background:var(--bg2);border:1px solid var(--border);border-radius:10px;padding:16px;margin-bottom:10px">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <div style="display:flex;gap:8px;align-items:center">
            <strong>${t.pair}</strong>
            <span class="badge ${t.direction==='BUY'?'badge-buy':'badge-sell'}">${t.direction}</span>
            ${resultBadge(t.result)}
          </div>
          <div class="${t.pnl>=0?'pnl-pos':'pnl-neg'}">${fmt$(t.pnl)}</div>
        </div>
        ${t.notes ? `<div style="font-size:13px;color:var(--text2)">${t.notes}</div>` : ''}
        ${t.screenshots?.length ? `<div style="display:flex;gap:8px;margin-top:10px">${t.screenshots.map(s=>`<img src="${s}" style="height:60px;border-radius:6px;cursor:pointer" onclick="openLightbox('${s}')">`).join('')}</div>` : ''}
      </div>`).join('')}`;
  document.getElementById('day-modal-overlay').classList.add('open');
}
function closeDayModal(e) {
  if (e && e.target !== document.getElementById('day-modal-overlay')) return;
  document.getElementById('day-modal-overlay').classList.remove('open');
}

// ==================== ANALYTICS ====================
function renderAnalytics() {
  const trades = accountTrades();
  const s = calcStats(trades);

  // By pair
  const pairMap = {};
  trades.forEach(t => {
    if (!pairMap[t.pair]) pairMap[t.pair] = { pnl: 0, count: 0 };
    pairMap[t.pair].pnl += parseFloat(t.pnl) || 0;
    pairMap[t.pair].count++;
  });
  const pairsSorted = Object.entries(pairMap).sort((a,b) => b[1].pnl - a[1].pnl).slice(0, 8);
  renderBarChart('pairChart', pairsSorted.map(p => p[0]), pairsSorted.map(p => parseFloat(p[1].pnl.toFixed(2))), 'P&L by Pair');

  // By session
  const sesMap = { London: 0, 'New York': 0, Asia: 0 };
  trades.forEach(t => { sesMap[t.session] = (sesMap[t.session] || 0) + (parseFloat(t.pnl) || 0); });
  renderBarChart('sessionChart', Object.keys(sesMap), Object.values(sesMap).map(v => parseFloat(v.toFixed(2))), 'P&L by Session');

  // By weekday
  const dayNames = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const wdMap = { Sun:0, Mon:0, Tue:0, Wed:0, Thu:0, Fri:0, Sat:0 };
  trades.forEach(t => {
    const wd = dayNames[new Date(t.date + 'T12:00:00').getDay()];
    wdMap[wd] += parseFloat(t.pnl) || 0;
  });
  renderBarChart('weekdayChart', Object.keys(wdMap), Object.values(wdMap).map(v => parseFloat(v.toFixed(2))), 'P&L by Weekday');

  // By setup tag
  const tagMap = {};
  trades.forEach(t => (t.tags || []).forEach(tag => {
    if (!tagMap[tag]) tagMap[tag] = 0;
    tagMap[tag] += parseFloat(t.pnl) || 0;
  }));
  const tagsSorted = Object.entries(tagMap).sort((a,b) => b[1]-a[1]);
  if (tagsSorted.length) renderBarChart('setupChart', tagsSorted.map(x=>x[0]), tagsSorted.map(x=>parseFloat(x[1].toFixed(2))), 'P&L by Setup');

  // Expectancy
  const wins = trades.filter(t => t.result === 'Win');
  const losses = trades.filter(t => t.result === 'Loss');
  const avgWin  = wins.length  ? wins.reduce((s,t) => s + (parseFloat(t.pnl)||0), 0) / wins.length : 0;
  const avgLoss = losses.length ? Math.abs(losses.reduce((s,t) => s + (parseFloat(t.pnl)||0), 0) / losses.length) : 0;
  const wr = s.total ? wins.length / s.total : 0;
  const expectancy = (wr * avgWin) - ((1 - wr) * avgLoss);
  const avgRisk = trades.filter(t=>t.risk).length ? trades.filter(t=>t.risk).reduce((s,t)=>s+parseFloat(t.risk),0)/trades.filter(t=>t.risk).length : 0;

  document.getElementById('analytics-stats').innerHTML = [
    { label: 'Profit Factor',   value: s.pf === Infinity ? '∞' : s.pf.toFixed(2),  color: 'gold' },
    { label: 'Expectancy',      value: fmt$(expectancy),                              color: expectancy >= 0 ? 'green' : 'red' },
    { label: 'Avg Win',         value: fmt$(avgWin),                                 color: 'green' },
    { label: 'Avg Loss',        value: '-$' + avgLoss.toFixed(2),                   color: 'red' },
    { label: 'Avg Risk %',      value: avgRisk.toFixed(1) + '%',                     color: 'blue' },
    { label: 'Win Rate',        value: s.winRate.toFixed(1) + '%',                   color: 'purple' },
  ].map(d => `
    <div class="stat-card ${d.color}">
      <div class="stat-label">${d.label}</div>
      <div class="stat-value">${d.value}</div>
    </div>`).join('');
}

function renderBarChart(canvasId, labels, data, label) {
  const key = canvasId;
  destroyChart(key);
  const ctx = document.getElementById(canvasId)?.getContext('2d');
  if (!ctx) return;
  const colors = data.map(v => v >= 0 ? 'rgba(0,229,160,0.75)' : 'rgba(255,71,87,0.75)');
  charts[key] = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: labels.length ? labels : ['No data'],
      datasets: [{ label, data: data.length ? data : [0], backgroundColor: colors, borderRadius: 6, borderSkipped: false }]
    },
    options: {
      responsive: true,
      plugins: { legend: { display: false } },
      scales: CHART_DEFAULTS.scales
    }
  });
}

// ==================== EXPORT / IMPORT ====================
function exportData() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `tradelog-backup-${new Date().toISOString().split('T')[0]}.json`;
  a.click();
  toast('✅ Data exported');
}

function importData(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    try {
      const imported = JSON.parse(ev.target.result);
      if (!imported.accounts || !imported.trades) throw new Error('Invalid file');
      if (!confirm(`Import ${imported.trades.length} trades and ${imported.accounts.length} accounts? This will REPLACE current data.`)) return;
      state = imported;
      save();
      updateNavAccount();
      renderDashboard();
      navigate('dashboard');
      toast('✅ Data imported successfully');
    } catch (err) {
      toast('❌ Invalid file format');
    }
  };
  reader.readAsText(file);
  e.target.value = '';
}

// ==================== INIT ====================
function init() {
  load();
  updateNavAccount();
  renderDashboard();
  // Set today's date in form
  document.getElementById('f-date').value = new Date().toISOString().split('T')[0];
}

init();

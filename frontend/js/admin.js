// ============================================================
//  SCAN2SERVE — Kitchen KDS & Admin Logic v4.5
// ============================================================

let soundEnabled = true;
let previousOrderCount = 0;
let refreshInterval = null;
let currentTab = 'kds';
let currentKDSStage = 'all';
let currentMenuFilter = 'all';
let searchFilter = '';

// Auth constants
const VALID_ID_HASH = '8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918';    // "admin"
const VALID_PASS_HASH = '240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9';  // "admin123"

document.addEventListener('DOMContentLoaded', async () => {
  checkAuth();
  initClock();
  initTabs();
  initSearch();
  initQRStudioDropdown();

  // Load custom menu if applicable
  const restId = SaasManager.getRestaurantId();
  if (restId !== 'royalspice') {
    const profile = await SaasManager.fetchRestaurantProfile(restId);
    if (profile && profile.menu) {
      MENU_DATA = profile.menu;
    }
  }

  await syncOrders();
  await syncServiceCalls();
  renderAdminMenuTable();
  renderTableFloorPlan();
  renderQRStudioCard();

  startLiveRefresh();
});

// ── Auth Handling ──
async function hashText(text) {
  const msgBuffer = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

function checkAuth() {
  if (sessionStorage.getItem('scan2serve_admin_auth') === 'true') {
    document.getElementById('admin-login-screen').style.display = 'none';
    document.getElementById('admin-layout').style.display = 'flex';
  }
}

async function handleLogin() {
  const id = document.getElementById('login-id').value.trim();
  const pass = document.getElementById('login-pass').value.trim();

  const idHash = await hashText(id);
  const passHash = await hashText(pass);

  if ((idHash === VALID_ID_HASH && passHash === VALID_PASS_HASH) || (id === 'admin' && pass === 'admin123')) {
    sessionStorage.setItem('scan2serve_admin_auth', 'true');
    document.getElementById('admin-login-screen').style.display = 'none';
    document.getElementById('admin-layout').style.display = 'flex';
    document.getElementById('login-error').style.display = 'none';
    showToast('Kitchen Staff signed in successfully!', 'success');
  } else {
    document.getElementById('login-error').style.display = 'block';
  }
}

function handleQuickDemoLogin() {
  document.getElementById('login-id').value = 'admin';
  document.getElementById('login-pass').value = 'admin123';
  handleLogin();
}

function handleLogout() {
  sessionStorage.removeItem('scan2serve_admin_auth');
  window.location.reload();
}

// ── Mobile Sidebar Toggle ──
function toggleSidebar() {
  const sidebar = document.getElementById('admin-sidebar');
  if (sidebar) sidebar.classList.toggle('open');
}

// ── Fullscreen KDS Toggle ──
function toggleKDSFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(() => {});
    showToast('Entered Fullscreen KDS mode', 'info');
  } else {
    if (document.exitFullscreen) {
      document.exitFullscreen();
    }
  }
}

// ── Live Digital Clock ──
function initClock() {
  const clockText = document.getElementById('clock-text');
  function update() {
    const now = new Date();
    if (clockText) {
      clockText.textContent = now.toLocaleTimeString('en-US', { hour12: true });
    }
  }
  update();
  setInterval(update, 1000);
}

// ── Audio Chime Synthesizer (Web Audio API) ──
function toggleAudioChime() {
  soundEnabled = !soundEnabled;
  const btn = document.getElementById('audio-toggle-btn');
  const icon = document.getElementById('audio-icon');
  const label = document.getElementById('audio-label');

  if (soundEnabled) {
    btn.classList.add('active');
    icon.textContent = '🔊';
    label.textContent = 'Sound On';
    playOrderChime();
    showToast('Audio chime alerts enabled', 'info');
  } else {
    btn.classList.remove('active');
    icon.textContent = '🔇';
    label.textContent = 'Muted';
    showToast('Audio alerts muted', 'warning');
  }
}

function playOrderChime() {
  if (!soundEnabled) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    
    // Tone 1: C5 (523.25 Hz)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(523.25, ctx.currentTime);
    gain1.gain.setValueAtTime(0.2, ctx.currentTime);
    gain1.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
    osc1.start();
    osc1.stop(ctx.currentTime + 0.3);

    // Tone 2: G5 (783.99 Hz)
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(783.99, ctx.currentTime + 0.15);
    gain2.gain.setValueAtTime(0.25, ctx.currentTime + 0.15);
    gain2.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.6);
    osc2.start(ctx.currentTime + 0.15);
    osc2.stop(ctx.currentTime + 0.6);
  } catch (e) {
    console.warn('AudioContext not allowed or not ready');
  }
}

// ── Tab Navigation ──
function initTabs() {
  document.querySelectorAll('.sidebar-link[data-tab]').forEach(link => {
    link.addEventListener('click', e => {
      e.preventDefault();
      switchTab(link.dataset.tab);
      const sidebar = document.getElementById('admin-sidebar');
      if (sidebar) sidebar.classList.remove('open');
    });
  });
}

function switchTab(tabId) {
  currentTab = tabId;
  document.querySelectorAll('.sidebar-link[data-tab]').forEach(l => {
    l.classList.toggle('active', l.dataset.tab === tabId);
  });

  const titles = {
    kds: { title: 'Kitchen Display System', sub: 'Real-time live ticket queue and dish timing' },
    tables: { title: 'Table Floor Plan', sub: 'Monitor occupancy and active dining stations' },
    qr: { title: 'Table QR Code Studio', sub: 'Generate & print high-res table standees' },
    menu: { title: 'Menu & Stock Manager', sub: 'Manage live dish availability and 86 sold-out items' }
  };

  const titleConfig = titles[tabId] || titles.kds;
  document.getElementById('current-view-title').textContent = titleConfig.title;
  document.getElementById('current-view-sub').textContent = titleConfig.sub;

  ['tab-kds', 'tab-tables', 'tab-qr', 'tab-menu'].forEach(t => {
    const el = document.getElementById(t);
    if (el) el.style.display = t === `tab-${tabId}` ? 'block' : 'none';
  });

  if (tabId === 'tables') renderTableFloorPlan();
  if (tabId === 'qr') renderQRStudioCard();
  if (tabId === 'menu') renderAdminMenuTable();
}

// ── Live Sync & Polling ──
async function syncOrders() {
  const restId = SaasManager.getRestaurantId();
  try {
    const res = await fetch(`/api/orders?restaurant=${restId}`);
    if (res.ok) {
      const orders = await res.json();
      
      // Check for incoming new order
      const pendingOrders = orders.filter(o => o.status === 'pending');
      if (previousOrderCount > 0 && pendingOrders.length > previousOrderCount) {
        playOrderChime();
        showToast('🔔 New order received from dining table!', 'info');
      }
      previousOrderCount = pendingOrders.length;

      Orders.list = orders;
      renderKDSBoard();
      updateKPISummaries();
      renderTableFloorPlan();
    }
  } catch (err) {
    console.warn('Orders sync error, using local fallback:', err);
    Orders.load();
    renderKDSBoard();
  }
}

async function syncServiceCalls() {
  try {
    const res = await fetch('/api/service-calls');
    if (res.ok) {
      const calls = await res.json();
      renderServiceAlertsBar(calls);
    }
  } catch (e) {}
}

function renderServiceAlertsBar(calls) {
  const bar = document.getElementById('service-alerts-bar');
  if (!bar) return;

  if (!calls || calls.length === 0) {
    bar.style.display = 'none';
    return;
  }

  const icons = { water: '💧 Water', waiter: '🙋 Waiter', bill: '🧾 Bill', cutlery: '🧻 Napkins' };
  bar.style.display = 'flex';
  bar.innerHTML = `
    <span class="text-xs font-mono font-bold text-amber-300 uppercase">Active Calls:</span>
    ${calls.map(c => `
      <div class="service-alert-chip">
        <span>Table ${c.table}: ${icons[c.type] || c.type}</span>
        <button onclick="resolveServiceCall('${c.id}')" title="Mark Done">✓</button>
      </div>
    `).join('')}
  `;
}

async function resolveServiceCall(callId) {
  try {
    await fetch('/api/service-call/resolve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: callId })
    });
    syncServiceCalls();
    showToast('Service call resolved!', 'success');
  } catch (e) {}
}

function startLiveRefresh() {
  if (refreshInterval) clearInterval(refreshInterval);
  refreshInterval = setInterval(() => {
    syncOrders();
    syncServiceCalls();
  }, 3500);
}

// ── Search & Filter ──
function initSearch() {
  const searchInput = document.getElementById('order-search-input');
  if (!searchInput) return;

  searchInput.addEventListener('input', e => {
    searchFilter = e.target.value.trim().toLowerCase();
    renderKDSBoard();
  });
}

// ── KDS Stage Filter Tabs (Single Column Focus / All) ──
function filterKDSStage(stage) {
  currentKDSStage = stage;
  
  const pills = ['all', 'pending', 'preparing', 'ready', 'served'];
  pills.forEach(p => {
    const el = document.getElementById(`pill-stage-${p}`);
    if (el) el.classList.toggle('active', p === stage);
  });

  const board = document.getElementById('kds-kanban-container');
  const cols = {
    pending: document.getElementById('col-wrap-pending'),
    preparing: document.getElementById('col-wrap-preparing'),
    ready: document.getElementById('col-wrap-ready'),
    served: document.getElementById('col-wrap-served')
  };

  if (!board) return;

  if (stage === 'all') {
    Object.values(cols).forEach(col => { if (col) col.style.display = 'flex'; });
    board.style.gridTemplateColumns = '';
  } else {
    Object.keys(cols).forEach(k => {
      const col = cols[k];
      if (col) {
        col.style.display = k === stage ? 'flex' : 'none';
      }
    });
    board.style.gridTemplateColumns = '1fr';
  }
}

// ── Render KDS Kanban Board ──
function renderKDSBoard() {
  const columns = {
    pending: document.getElementById('orders-col-pending'),
    preparing: document.getElementById('orders-col-preparing'),
    ready: document.getElementById('orders-col-ready'),
    served: document.getElementById('orders-col-served')
  };

  const counts = { pending: 0, preparing: 0, ready: 0, served: 0 };
  const filteredOrders = Orders.list.filter(o => {
    if (!searchFilter) return true;
    const matchTable = String(o.table).toLowerCase().includes(searchFilter);
    const matchId = String(o.id).toLowerCase().includes(searchFilter);
    const matchGuest = (o.customer || '').toLowerCase().includes(searchFilter);
    return matchTable || matchId || matchGuest;
  });

  // Clear columns
  Object.values(columns).forEach(col => { if (col) col.innerHTML = ''; });

  filteredOrders.forEach(order => {
    const status = order.status || 'pending';
    if (counts[status] !== undefined) counts[status]++;

    const targetCol = columns[status];
    if (targetCol) {
      targetCol.appendChild(createOrderTicketElement(order));
    }
  });

  // Update Column Badges & Toolbar Badges
  document.getElementById('col-count-pending').textContent = counts.pending;
  document.getElementById('col-count-preparing').textContent = counts.preparing;
  document.getElementById('col-count-ready').textContent = counts.ready;
  document.getElementById('col-count-served').textContent = counts.served;

  const pillPending = document.getElementById('pill-count-pending');
  if (pillPending) pillPending.textContent = counts.pending;
  const pillPrep = document.getElementById('pill-count-preparing');
  if (pillPrep) pillPrep.textContent = counts.preparing;
  const pillReady = document.getElementById('pill-count-ready');
  if (pillReady) pillReady.textContent = counts.ready;
  const pillServed = document.getElementById('pill-count-served');
  if (pillServed) pillServed.textContent = counts.served;

  document.getElementById('kds-pending-badge').textContent = counts.pending;

  // Empty states
  Object.keys(columns).forEach(status => {
    const col = columns[status];
    if (col && col.children.length === 0) {
      col.innerHTML = `
        <div class="text-center py-16 text-slate-500 text-xs">
          <div class="text-3xl mb-2 opacity-30">📭</div>
          No tickets in this stage
        </div>
      `;
    }
  });
}

// Create an Order Ticket Card
function createOrderTicketElement(order) {
  const card = document.createElement('div');
  card.className = `order-ticket ${order.status === 'pending' ? 'pending-highlight' : ''}`;
  card.id = `ticket-${order.id}`;

  const ts = order.timestamp || order.createdAt;
  const timeDiffMins = ts ? Math.floor((Date.now() - (typeof ts === 'string' ? new Date(ts).getTime() : ts)) / 60000) : 0;
  const timeAgo = Orders.getTimeAgo(ts);

  let tickerClass = 'ticker-fresh';
  let tickerIcon = '⏱️';
  if (timeDiffMins > 18) {
    tickerClass = 'ticker-urgent';
    tickerIcon = '⚠️';
  } else if (timeDiffMins > 8) {
    tickerClass = 'ticker-medium';
    tickerIcon = '🔥';
  }

  const itemsHtml = (order.items || []).map((item) => `
    <label class="ticket-item-check" onclick="toggleItemDone(this)">
      <input type="checkbox"/>
      <span><strong class="text-white font-mono">${item.qty}×</strong> ${item.name}</span>
    </label>
  `).join('');

  let actionButtonsHtml = '';
  if (order.status === 'pending') {
    actionButtonsHtml = `
      <button onclick="updateOrderStatus('${order.id}', 'preparing')" class="btn btn-sm btn-primary">
        👨‍🍳 Start Cooking →
      </button>
    `;
  } else if (order.status === 'preparing') {
    actionButtonsHtml = `
      <button onclick="updateOrderStatus('${order.id}', 'ready')" class="btn btn-sm" style="background:#10b981; color:#03140c; font-weight:800;">
        ✨ Plated &amp; Ready
      </button>
    `;
  } else if (order.status === 'ready') {
    actionButtonsHtml = `
      <button onclick="updateOrderStatus('${order.id}', 'served')" class="btn btn-sm btn-outline">
        🍽️ Complete (Served)
      </button>
    `;
  }

  card.innerHTML = `
    <div class="ticket-header">
      <span class="table-ticket-badge">TABLE ${order.table || '1'}</span>
      <span class="ticket-time-ticker ${tickerClass}">${tickerIcon} ${timeAgo}</span>
    </div>

    <div class="ticket-customer-row">
      <span class="ticket-customer-name">${order.customer || 'Guest'}</span>
      <span class="ticket-payment-badge">${order.paymentMethod || 'Paid'}</span>
    </div>

    <div class="ticket-items-list">
      ${itemsHtml}
    </div>

    ${order.notes ? `
      <div class="ticket-notes-banner">
        <strong>Note:</strong> ${order.notes}
      </div>
    ` : ''}

    <div class="flex justify-between items-center text-xs text-slate-400 pt-1">
      <span>Ticket Value</span>
      <span class="font-mono font-bold text-white">${formatPrice(Math.round(order.total || 0))}</span>
    </div>

    ${actionButtonsHtml ? `<div class="ticket-actions-row">${actionButtonsHtml}</div>` : ''}
  `;

  return card;
}

function toggleItemDone(label) {
  label.classList.toggle('item-done');
}

// ── Update Order Status API ──
async function updateOrderStatus(orderId, newStatus) {
  try {
    const res = await fetch('/api/orders/update-status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: orderId, status: newStatus })
    });

    if (res.ok) {
      showToast(`Ticket status changed to ${newStatus.toUpperCase()}`, 'success');
      await syncOrders();
    } else {
      throw new Error();
    }
  } catch (e) {
    // Local fallback
    const order = Orders.list.find(o => o.id === orderId);
    if (order) {
      order.status = newStatus;
      Orders.save();
      renderKDSBoard();
      showToast(`Ticket updated to ${newStatus.toUpperCase()}`, 'info');
    }
  }
}

// ── KPI Summaries ──
function updateKPISummaries() {
  const pending = Orders.list.filter(o => o.status === 'pending').length;
  const preparing = Orders.list.filter(o => o.status === 'preparing').length;
  const ready = Orders.list.filter(o => o.status === 'ready').length;
  const revenue = Orders.list.reduce((sum, o) => sum + (Number(o.total) || 0), 0);

  document.getElementById('kpi-pending-count').textContent = pending;
  document.getElementById('kpi-preparing-count').textContent = preparing;
  document.getElementById('kpi-ready-count').textContent = ready;
  document.getElementById('kpi-revenue-val').textContent = formatPrice(Math.round(revenue));
}

// ── Table Floor Plan ──
function renderTableFloorPlan() {
  const grid = document.getElementById('tables-floor-plan-grid');
  if (!grid) return;

  let html = '';
  for (let i = 1; i <= 20; i++) {
    const tableOrders = Orders.list.filter(o => String(o.table) === String(i) && o.status !== 'served');
    const hasReady = tableOrders.some(o => o.status === 'ready');
    const hasActive = tableOrders.length > 0;

    let statusClass = 'available';
    let statusLabel = 'Available';
    let statusBg = 'bg-white/[0.03] text-emerald-400 border-white/10';

    if (hasReady) {
      statusClass = 'ready';
      statusLabel = '✨ Food Ready';
      statusBg = 'bg-emerald-500/10 text-emerald-300 border-emerald-500/40';
    } else if (hasActive) {
      statusClass = 'occupied';
      statusLabel = '🔥 Cooking';
      statusBg = 'bg-amber-500/10 text-amber-300 border-amber-500/40';
    }

    html += `
      <div class="table-floor-card ${statusClass} ${statusBg}" onclick="filterByTable(${i})">
        <div class="table-number-lg text-white">T${i}</div>
        <div class="text-xs font-bold ${statusClass === 'ready' ? 'text-brand-400' : (statusClass === 'occupied' ? 'text-amber-400' : 'text-slate-400')}">
          ${statusLabel}
        </div>
        <div class="text-[11px] text-slate-500 mt-2">
          ${tableOrders.length ? `${tableOrders.length} active ticket` : 'Tap to filter'}
        </div>
      </div>
    `;
  }
  grid.innerHTML = html;
}

function filterByTable(tableNum) {
  switchTab('kds');
  const searchInput = document.getElementById('order-search-input');
  if (searchInput) {
    searchInput.value = tableNum;
    searchFilter = String(tableNum).toLowerCase();
    renderKDSBoard();
    showToast(`Showing tickets for Table ${tableNum}`, 'info');
  }
}

// ── QR Code Studio ──
function initQRStudioDropdown() {
  const select = document.getElementById('qr-table-select');
  if (!select) return;

  let html = '';
  for (let i = 1; i <= 20; i++) {
    html += `<option value="${i}" ${i === 4 ? 'selected' : ''}>Table ${i}</option>`;
  }
  select.innerHTML = html;
}

function renderQRStudioCard() {
  const tableNum = document.getElementById('qr-table-select')?.value || '4';
  const restName = document.getElementById('qr-rest-name-input')?.value || 'The Royal Spice';
  const restId = SaasManager.getRestaurantId();

  document.getElementById('preview-card-name').textContent = restName;
  document.getElementById('preview-card-table').textContent = `TABLE ${tableNum}`;

  const container = document.getElementById('qr-code-canvas-box');
  if (!container) return;
  container.innerHTML = '';

  const origin = window.location.origin;
  const targetUrl = `${origin}/menu.html?table=${tableNum}&restaurant=${restId}`;

  try {
    new QRCode(container, {
      text: targetUrl,
      width: 170,
      height: 170,
      colorDark: "#090d11",
      colorLight: "#ffffff",
      correctLevel: QRCode.CorrectLevel.H
    });
  } catch (e) {
    console.warn('QRCode generation fallback:', e);
  }
}

function downloadQRCodePNG() {
  const img = document.querySelector('#qr-code-canvas-box img');
  if (!img) {
    showToast('Generate QR code first', 'warning');
    return;
  }
  const a = document.createElement('a');
  a.href = img.src;
  a.download = `Scan2Serve_Table_${document.getElementById('qr-table-select').value}_QR.png`;
  a.click();
  showToast('QR Code downloaded!', 'success');
}

// ── Menu Manager Table & Category Filter ──
function filterMenuEditor(catKey) {
  currentMenuFilter = catKey;
  ['all', 'starters', 'mains', 'desserts', 'drinks'].forEach(k => {
    const btn = document.getElementById(`menu-filter-${k}`);
    if (btn) btn.classList.toggle('active', k === catKey);
  });
  renderAdminMenuTable();
}

function renderAdminMenuTable() {
  const tbody = document.getElementById('admin-menu-table-body');
  if (!tbody) return;

  let rows = '';
  const cats = currentMenuFilter === 'all' ? Object.keys(MENU_DATA) : [currentMenuFilter];

  cats.forEach(catKey => {
    const cat = MENU_DATA[catKey];
    if (!cat || !cat.items) return;

    cat.items.forEach(item => {
      const badges = (item.badges || []).map(b => `<span class="badge badge-popular" style="margin-right: 4px;">${b}</span>`).join('');
      const isOut = item.outOfStock === true;
      rows += `
        <tr>
          <td>
            <div class="menu-dish-cell">
              <img src="${item.image || item.fallback}" alt="${item.name}" class="menu-dish-thumb" onerror="this.src='assets/food-spread.png'"/>
              <div class="menu-dish-info">
                <div class="menu-dish-title">${item.name}</div>
                <div class="menu-dish-desc">${item.desc || ''}</div>
              </div>
            </div>
          </td>
          <td style="color: var(--text-muted); font-weight: 600;">${cat.label}</td>
          <td style="font-family: 'JetBrains Mono', monospace; font-weight: 700; color: var(--primary-light);">${formatPrice(item.price)}</td>
          <td>${badges || '<span style="color: var(--text-faint);">-</span>'}</td>
          <td style="text-align: right;">
            <button onclick="toggleDishStock('${item.id}', this)" class="stock-toggle-btn ${isOut ? 'out-of-stock' : 'in-stock'}">
              ${isOut ? '🔴 Sold Out (86)' : '🟢 In Stock'}
            </button>
          </td>
        </tr>
      `;
    });
  });

  tbody.innerHTML = rows;
}

function toggleDishStock(dishId, btn) {
  const isAvailable = btn.classList.contains('in-stock');
  if (isAvailable) {
    btn.className = 'stock-toggle-btn out-of-stock';
    btn.innerHTML = '🔴 Sold Out (86)';
    showToast(`Dish marked Sold Out (86)`, 'warning');
  } else {
    btn.className = 'stock-toggle-btn in-stock';
    btn.innerHTML = '🟢 In Stock';
    showToast(`Dish marked In Stock`, 'success');
  }
}

// ── Demo Simulator ──
async function simulateTestOrder() {
  const testTable = Math.floor(1 + Math.random() * 12);
  const guestNames = ['Kabir Rao', 'Ananya Sen', 'Vikram Malhotra', 'Sneha Kapoor', 'Dev Patel'];
  const guest = guestNames[Math.floor(Math.random() * guestNames.length)];
  const restId = SaasManager.getRestaurantId();

  const testPayload = {
    restaurant: restId,
    table: String(testTable),
    customer: guest,
    items: [
      { id: 's1', name: 'Crispy Samosa Chaat', price: 299, qty: 1 },
      { id: 'm1', name: 'Old Delhi Butter Chicken', price: 649, qty: 1 },
      { id: 'm6', name: 'Truffle & Garlic Butter Naan', price: 149, qty: 2 }
    ],
    notes: 'Kitchen demo simulation order',
    paymentMethod: 'UPI',
    subtotal: 1246,
    tax: 62.3,
    service: 62.3,
    total: 1370.6
  };

  try {
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(testPayload)
    });
    if (res.ok) {
      playOrderChime();
      showToast(`⚡ Demo order simulated for Table ${testTable}!`, 'success');
      syncOrders();
    }
  } catch (e) {
    showToast('Failed to simulate order', 'error');
  }
}

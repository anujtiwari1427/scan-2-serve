// ============================================================
//  SCAN2SERVE — Orders Manager & State Logic
// ============================================================

const ORDERS_KEY = 'scan2serve_orders';
const ORDER_STATUS = ['pending', 'preparing', 'ready', 'served'];

const STATUS_LABELS = {
  pending:   { label: 'Pending',   icon: '⏳', color: 'amber',  badgeClass: 'badge-popular' },
  preparing: { label: 'Cooking',   icon: '👨‍🍳', color: 'cyan',   badgeClass: 'badge-chef' },
  ready:     { label: 'Ready',     icon: '✨', color: 'emerald', badgeClass: 'badge-veg' },
  served:    { label: 'Served',    icon: '🍽️', color: 'slate',   badgeClass: 'badge-nonveg' }
};

const Orders = {
  list: [],

  load() {
    try {
      const saved = localStorage.getItem(ORDERS_KEY);
      this.list = saved ? JSON.parse(saved) : [];
    } catch {
      this.list = [];
    }
    return this;
  },

  save() {
    localStorage.setItem(ORDERS_KEY, JSON.stringify(this.list));
    return this;
  },

  getById(orderId) {
    return this.list.find(o => o.id === orderId) || null;
  },

  getByTable(tableNum) {
    return this.list.filter(o => o.table == tableNum && o.status !== 'served');
  },

  getActive() {
    return this.list.filter(o => o.status !== 'served');
  },

  getTimeAgo(ts) {
    if (!ts) return 'Just now';
    const now = Date.now();
    const diffMs = now - (typeof ts === 'string' ? new Date(ts).getTime() : ts);
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'Just now';
    if (mins === 1) return '1 min ago';
    if (mins < 60) return `${mins} mins ago`;
    const hrs = Math.floor(mins / 60);
    return `${hrs} hr${hrs > 1 ? 's' : ''} ago`;
  }
};

// ============================================================
//  SCAN2SERVE — Cart & Client State Manager
// ============================================================

const CART_KEY = 'scan2serve_cart';
const TAX_RATE = 0.05;      // 5% GST
const SERVICE_RATE = 0.05;  // 5% Restaurant Service Charge

const Cart = {
  items: [],

  load() {
    try {
      const saved = localStorage.getItem(CART_KEY);
      this.items = saved ? JSON.parse(saved) : [];
    } catch {
      this.items = [];
    }
    return this;
  },

  save() {
    localStorage.setItem(CART_KEY, JSON.stringify(this.items));
    return this;
  },

  add(item, qty = 1) {
    const existing = this.items.find(i => i.id === item.id);
    if (existing) {
      existing.qty += qty;
    } else {
      this.items.push({
        id: item.id,
        name: item.name,
        price: item.price,
        image: item.image || item.fallback || 'assets/food-spread.png',
        qty: qty
      });
    }
    this.save();
    return this;
  },

  remove(itemId) {
    this.items = this.items.filter(i => i.id !== itemId);
    this.save();
    return this;
  },

  updateQty(itemId, delta) {
    const item = this.items.find(i => i.id === itemId);
    if (item) {
      item.qty = Math.max(0, item.qty + delta);
      if (item.qty === 0) {
        this.remove(itemId);
      } else {
        this.save();
      }
    }
    return this;
  },

  getQty(itemId) {
    const item = this.items.find(i => i.id === itemId);
    return item ? item.qty : 0;
  },

  getCount() {
    return this.items.reduce((sum, i) => sum + i.qty, 0);
  },

  getSubtotal() {
    return this.items.reduce((sum, i) => sum + i.price * i.qty, 0);
  },

  getTax() {
    return Math.round(this.getSubtotal() * TAX_RATE * 100) / 100;
  },

  getService() {
    return Math.round(this.getSubtotal() * SERVICE_RATE * 100) / 100;
  },

  getTotal() {
    return Math.round((this.getSubtotal() + this.getTax() + this.getService()) * 100) / 100;
  },

  clear() {
    this.items = [];
    this.save();
    return this;
  },

  isEmpty() {
    return this.items.length === 0;
  }
};

// Format currency (Indian Rupees ₹)
function formatPrice(val) {
  return '₹' + Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  });
}

// Global Toast notifications
function showToast(msg, type = 'info', duration = 3200) {
  let container = document.querySelector('.toast-container');
  if (!container) {
    container = document.createElement('div');
    container.className = 'toast-container';
    document.body.appendChild(container);
  }
  const icons = {
    success: '✓',
    error: '✕',
    info: 'ℹ',
    warning: '⚠'
  };
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `<span style="font-weight:800">${icons[type] || '•'}</span><span>${msg}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(10px)';
    toast.style.transition = 'all 0.25s ease';
    setTimeout(() => toast.remove(), 250);
  }, duration);
}

// Global DOM ready setup
document.addEventListener('DOMContentLoaded', () => {
  Cart.load();
});

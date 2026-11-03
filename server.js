require('dotenv').config();
const express = require('express');
const cors = require('cors');
const Razorpay = require('razorpay');
const path = require('path');
const fs = require('fs');

const app = express();
app.use(cors());
app.use(express.json());

// Serve static frontend files
app.use(express.static(path.join(__dirname, 'frontend')));

// Ensure data directory and files exist
const isVercel = process.env.VERCEL === '1';
const DATA_DIR = isVercel ? path.join('/tmp', 'data') : path.join(__dirname, 'data');
const RESTAURANTS_FILE = path.join(DATA_DIR, 'restaurants.json');
const ORDERS_FILE = path.join(DATA_DIR, 'orders.json');
const SERVICE_CALLS_FILE = path.join(DATA_DIR, 'service_calls.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Load default menu data to populate initial tenant
const { MENU_DATA } = require('./frontend/js/data.js');

const defaultRestaurant = {
  id: 'royalspice',
  name: "The Royal Spice",
  description: "Scan2Serve's flagship fine dining experience with a seamless QR ordering system featuring authentic Indian cuisine.",
  themeColor: '#10b981',
  logo: 'assets/logo.png',
  menu: MENU_DATA
};

const bistroRestaurant = {
  id: 'loiseaunoir',
  name: "L'Oiseau Noir Bistro",
  description: "An intimate modern dining experience with craft artisanal creations and touchless table ordering.",
  themeColor: '#10b981',
  logo: 'assets/logo.png',
  menu: MENU_DATA
};

// Helper: Read/Write files
function readJSON(file, defaultVal = []) {
  try {
    if (!fs.existsSync(file)) {
      fs.writeFileSync(file, JSON.stringify(defaultVal, null, 2));
      return defaultVal;
    }
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    console.error(`Error reading file ${file}:`, err);
    return defaultVal;
  }
}

function writeJSON(file, data) {
  try {
    fs.writeFileSync(file, JSON.stringify(data, null, 2));
  } catch (err) {
    console.error(`Error writing file ${file}:`, err);
  }
}

// Initialize restaurants if empty
const restaurants = readJSON(RESTAURANTS_FILE, {});
let needRestSave = false;
if (!restaurants.royalspice) {
  restaurants.royalspice = defaultRestaurant;
  needRestSave = true;
}
if (!restaurants.loiseaunoir) {
  restaurants.loiseaunoir = bistroRestaurant;
  needRestSave = true;
}
if (needRestSave) {
  writeJSON(RESTAURANTS_FILE, restaurants);
}

// Seed sample orders if orders file is empty (ensures KDS is immediately alive and impressive!)
function seedSampleOrders() {
  const existingOrders = readJSON(ORDERS_FILE, []);
  if (!existingOrders || existingOrders.length === 0) {
    const now = Date.now();
    const demoOrders = [
      {
        id: `ord_${now - 180000}_101`,
        restaurant: 'royalspice',
        table: '4',
        customer: 'Aarav Sharma',
        items: [
          { id: 's2', name: 'Tandoori Malai Paneer Tikka', price: 449, qty: 1 },
          { id: 'm1', name: 'Old Delhi Butter Chicken', price: 649, qty: 1 },
          { id: 'm6', name: 'Truffle & Garlic Butter Naan', price: 149, qty: 2 }
        ],
        notes: 'Please make butter chicken medium spice. Extra napkins!',
        paymentMethod: 'UPI',
        status: 'pending',
        subtotal: 1396,
        tax: 69.8,
        service: 69.8,
        total: 1535.6,
        timestamp: new Date(now - 180000).toISOString(),
        ago: 3
      },
      {
        id: `ord_${now - 480000}_102`,
        restaurant: 'royalspice',
        table: '7',
        customer: 'Priya Mehta',
        items: [
          { id: 'm2', name: 'Nawabi Dum Lamb Biryani', price: 799, qty: 2 },
          { id: 'r1', name: 'Royal Saffron Mango Lassi', price: 199, qty: 2 }
        ],
        notes: 'Serve biryani with cold raita. Celebrating birthday!',
        paymentMethod: 'Razorpay',
        status: 'preparing',
        subtotal: 1996,
        tax: 99.8,
        service: 99.8,
        total: 2195.6,
        timestamp: new Date(now - 480000).toISOString(),
        ago: 8
      },
      {
        id: `ord_${now - 780000}_103`,
        restaurant: 'royalspice',
        table: '2',
        customer: 'Rohan Verma',
        items: [
          { id: 'm4', name: '24-Hour Slow-Cooked Dal Makhani', price: 469, qty: 1 },
          { id: 'm6', name: 'Truffle & Garlic Butter Naan', price: 149, qty: 2 },
          { id: 'd1', name: 'Hot Saffron Gulab Jamun', price: 249, qty: 1 }
        ],
        notes: 'Dessert to be served together with main course.',
        paymentMethod: 'Cash',
        status: 'ready',
        subtotal: 1016,
        tax: 50.8,
        service: 50.8,
        total: 1117.6,
        timestamp: new Date(now - 780000).toISOString(),
        ago: 13
      }
    ];
    writeJSON(ORDERS_FILE, demoOrders);
  }
}
seedSampleOrders();

// ── RESTAURANT TENANT ENDPOINTS ──

// List all restaurants (public info only)
app.get('/api/restaurants', (req, res) => {
  const allRestaurants = readJSON(RESTAURANTS_FILE, {});
  const publicList = Object.keys(allRestaurants).map(key => {
    const { id, name, description, themeColor, logo } = allRestaurants[key];
    return { id, name, description, themeColor, logo };
  });
  res.json(publicList);
});

// Get a single restaurant by ID (includes menu)
app.get('/api/restaurants/:id', (req, res) => {
  const allRestaurants = readJSON(RESTAURANTS_FILE, {});
  const id = req.params.id.toLowerCase();
  let rest = allRestaurants[id];
  // Graceful fallback to default if requested restaurant not explicitly found
  if (!rest && (id === 'loiseaunoir' || id === 'royalspice' || id === 'default')) {
    rest = allRestaurants.royalspice || defaultRestaurant;
  }
  if (!rest) {
    return res.status(404).json({ error: 'Restaurant not found' });
  }
  // Exclude password from the public response
  const { password, ...publicData } = rest;
  res.json(publicData);
});

// Register or update a restaurant profile
app.post('/api/restaurants', (req, res) => {
  const { id, name, description, themeColor, logo, menu, password } = req.body;
  
  if (!id || !name) {
    return res.status(400).json({ error: 'Restaurant slug ID and Name are required' });
  }
  
  const cleanId = id.toLowerCase().replace(/[^a-z0-9-_]/g, '');
  if (!cleanId) {
    return res.status(400).json({ error: 'Invalid restaurant ID slug' });
  }

  const allRestaurants = readJSON(RESTAURANTS_FILE, {});
  const existing = allRestaurants[cleanId];
  
  // Simple authentication: if restaurant exists, verify password
  if (existing && password && existing.password && existing.password !== password) {
    return res.status(401).json({ error: 'Invalid password. Cannot modify existing restaurant.' });
  }

  const updatedRest = {
    id: cleanId,
    name,
    description: description || '',
    themeColor: themeColor || '#10b981',
    logo: logo || 'assets/logo.png',
    menu: menu || MENU_DATA,
    password: password || existing?.password || ''
  };

  allRestaurants[cleanId] = updatedRest;
  writeJSON(RESTAURANTS_FILE, allRestaurants);

  // Return public profile
  const { password: _, ...responseProfile } = updatedRest;
  res.json(responseProfile);
});

// ── MULTI-TENANT ORDER ENDPOINTS ──

// Get orders filtered by restaurant ID
app.get('/api/orders', (req, res) => {
  const { restaurant } = req.query;
  const allOrders = readJSON(ORDERS_FILE, []);
  
  if (!restaurant || restaurant === 'all') {
    return res.json(allOrders);
  }
  
  // Also treat 'loiseaunoir' and 'royalspice' gently in demo mode
  const filtered = allOrders.filter(o => 
    !o.restaurant || 
    o.restaurant.toLowerCase() === restaurant.toLowerCase() ||
    (restaurant.toLowerCase() === 'loiseaunoir' && o.restaurant.toLowerCase() === 'royalspice')
  );
  res.json(filtered);
});

// Place a new order
app.post('/api/orders', (req, res) => {
  const { restaurant, table, customer, items, notes, paymentMethod, subtotal, tax, service, total } = req.body;
  
  if (!restaurant || !table || !items || items.length === 0) {
    return res.status(400).json({ error: 'Missing required order fields: restaurant, table, and items' });
  }

  const allOrders = readJSON(ORDERS_FILE, []);
  
  const newOrder = {
    id: `ord_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`,
    restaurant: restaurant.toLowerCase(),
    table: table.toString(),
    customer: customer || `Table ${table}`,
    items,
    notes: notes || '',
    paymentMethod: paymentMethod || 'Cash at Counter',
    status: 'pending', // pending, preparing, ready, served
    subtotal: subtotal || 0,
    tax: tax || 0,
    service: service || 0,
    total: total || 0,
    timestamp: new Date().toISOString(),
    ago: 0
  };

  allOrders.unshift(newOrder); // Add to beginning (latest first)
  writeJSON(ORDERS_FILE, allOrders);
  res.json(newOrder);
});

// Update order status (called from kitchen admin dashboard)
app.post('/api/orders/update-status', (req, res) => {
  const { id, status } = req.body;
  if (!id || !status) {
    return res.status(400).json({ error: 'Order ID and status are required' });
  }

  const allOrders = readJSON(ORDERS_FILE, []);
  const orderIdx = allOrders.findIndex(o => o.id === id);
  
  if (orderIdx === -1) {
    return res.status(404).json({ error: 'Order not found' });
  }

  allOrders[orderIdx].status = status;
  writeJSON(ORDERS_FILE, allOrders);
  res.json(allOrders[orderIdx]);
});

// Reset / Seed sample demo orders
app.post('/api/orders/reset', (req, res) => {
  writeJSON(ORDERS_FILE, []);
  seedSampleOrders();
  const freshOrders = readJSON(ORDERS_FILE, []);
  res.json({ success: true, count: freshOrders.length, orders: freshOrders });
});

// ── SERVICE CALLS ENDPOINTS (Call Waiter / Water / Bill) ──

app.get('/api/service-calls', (req, res) => {
  const calls = readJSON(SERVICE_CALLS_FILE, []);
  res.json(calls);
});

app.post('/api/service-call', (req, res) => {
  const { restaurant, table, type, notes } = req.body;
  if (!table || !type) {
    return res.status(400).json({ error: 'Table and service request type required' });
  }

  const calls = readJSON(SERVICE_CALLS_FILE, []);
  const newCall = {
    id: `call_${Date.now()}`,
    restaurant: (restaurant || 'royalspice').toLowerCase(),
    table: table.toString(),
    type: type, // 'waiter', 'water', 'bill', 'cutlery'
    notes: notes || '',
    status: 'pending',
    timestamp: new Date().toISOString()
  };

  calls.unshift(newCall);
  writeJSON(SERVICE_CALLS_FILE, calls);
  res.json(newCall);
});

app.post('/api/service-call/resolve', (req, res) => {
  const { id } = req.body;
  let calls = readJSON(SERVICE_CALLS_FILE, []);
  calls = calls.filter(c => c.id !== id);
  writeJSON(SERVICE_CALLS_FILE, calls);
  res.json({ success: true });
});

// ── RAZORPAY INTEGRATION ──
const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder',
  key_secret: process.env.RAZORPAY_KEY_SECRET || 'secret_placeholder',
});

app.get('/api/config', (req, res) => {
  res.json({ key_id: process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder' });
});

app.post('/api/create-order', async (req, res) => {
  try {
    const { amount, currency = 'INR', receipt } = req.body;
    
    if (!amount) {
      return res.status(400).json({ error: 'Amount is required' });
    }

    const options = {
      amount: Math.round(amount * 100),
      currency,
      receipt: receipt || `rcpt_${Date.now()}`,
    };

    const order = await razorpay.orders.create(options);
    res.json(order);
  } catch (error) {
    console.error('Error creating Razorpay order:', error);
    res.status(500).json({ error: 'Failed to create order. Have you set your Razorpay keys in .env?' });
  }
});

if (process.env.NODE_ENV !== 'production' && !process.env.VERCEL) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
  });
}

module.exports = app;

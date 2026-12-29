require("dotenv").config();
const express = require("express");

const path = require("path");
const fs = require("fs");

const app = express();

app.use(express.json());

// Serve static frontend files
app.use(express.static(path.join(__dirname, "frontend")));

// Ensure data directory and files exist
const isVercel = process.env.VERCEL === "1";
const DATA_DIR =
  process.env.SCAN_DATA_DIR ||
  (isVercel ? path.join("/tmp", "data") : path.join(__dirname, "data"));
const RESTAURANTS_FILE = path.join(DATA_DIR, "restaurants.json");
const ORDERS_FILE = path.join(DATA_DIR, "orders.json");
const SERVICE_CALLS_FILE = path.join(DATA_DIR, "service_calls.json");

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Load default menu data to populate initial tenant
const { MENU_DATA } = require("./frontend/js/data.js");

const defaultRestaurant = {
  id: "royalspice",
  name: "The Royal Spice",
  description:
    "Scan2Serve's flagship fine dining experience with a seamless QR ordering system featuring authentic Indian cuisine.",
  themeColor: "#10b981",
  logo: "assets/logo.png",
  menu: MENU_DATA,
};

const bistroRestaurant = {
  id: "loiseaunoir",
  name: "L'Oiseau Noir Bistro",
  description:
    "An intimate modern dining experience with craft artisanal creations and touchless table ordering.",
  themeColor: "#10b981",
  logo: "assets/logo.png",
  menu: MENU_DATA,
};

function readJSON(file, fallback = []) {
  return fs.existsSync(file)
    ? JSON.parse(fs.readFileSync(file, "utf8"))
    : fallback;
}
function writeJSON(file, data) {
  fs.writeFileSync(file + ".tmp", JSON.stringify(data), { mode: 0o600 });
  fs.renameSync(file + ".tmp", file);
}
const { randomUUID, randomBytes, scryptSync } = require("node:crypto");
const sessions = new Map();
const demos = new Set(["royalspice", "loiseaunoir"]);
const restaurants = readJSON(RESTAURANTS_FILE, {});
restaurants.royalspice ??= defaultRestaurant;
restaurants.loiseaunoir ??= bistroRestaurant;

function passwordHash(password, salt = randomBytes(16).toString("hex")) {
  return salt + ":" + scryptSync(password, salt, 64).toString("hex");
}
for (const r of Object.values(restaurants)) {
  if (r.password) r.hash = passwordHash(r.password);
  delete r.password;
}
writeJSON(RESTAURANTS_FILE, restaurants);
const lookup = (id) =>
  typeof id === "string" && Object.hasOwn(restaurants, id)
    ? restaurants[id]
    : null;
const profile = ({
  id,
  name,
  description,
  logo,
  menu,
  themeColor,
  phone,
  hours,
  address,
}) => ({
  id,
  name,
  description,
  logo,
  menu,
  themeColor,
  phone,
  hours,
  address,
});
const fail = (res, error, status = 400) => res.status(status).json({ error });
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (
    req.method === "POST" &&
    (!req.is("json") || !req.body || req.get("sec-fetch-site") === "cross-site")
  )
    return fail(res, "Invalid request");
  next();
});
function sessionId(req) {
  return req.headers.cookie?.match(/(?:^|; *)staff=([a-f0-9]+)/)?.[1];
}
function signIn(req, res, r) {
  const token = randomBytes(32).toString("hex");
  const maxAge = 12 * 3600000;
  sessions.delete(sessionId(req));
  for (const [key, value] of sessions)
    if (value.until < Date.now()) sessions.delete(key);
  sessions.set(token, { id: r.id, until: Date.now() + maxAge });
  res.cookie("staff", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: req.secure || !!process.env.VERCEL,
    maxAge,
  });
  res.json(profile(r));
}
function staff(req, res, next) {
  const session = sessions.get(sessionId(req));
  if (!session || session.until <= Date.now())
    return fail(res, "Sign in again", 401);
  req.shop = lookup(session.id);
  if (req.query.restaurant && req.query.restaurant !== session.id)
    return fail(res, "Wrong restaurant", 403);
  next();
}
app.post("/api/login", (req, res) => {
  const { id, password } = req.body;
  const r = lookup(id);
  if (
    !r ||
    typeof password !== "string" ||
    !(r.hash
      ? passwordHash(password, r.hash.split(":")[0]) === r.hash
      : demos.has(id) && ["admin123", "owner123"].includes(password))
  )
    return fail(res, "Check restaurant ID and password", 401);
  signIn(req, res, r);
});
app.get("/api/session", staff, (req, res) => res.json(profile(req.shop)));
app.post("/api/logout", (req, res) => {
  sessions.delete(sessionId(req));
  res.clearCookie("staff").json({ success: true });
});
app.get("/api/restaurants", (req, res) =>
  res.json(
    Object.values(restaurants).map(
      ({ id, name, description, themeColor, logo }) => ({
        id,
        name,
        description,
        themeColor,
        logo,
      }),
    ),
  ),
);
app.get("/api/restaurants/:id", (req, res) => {
  const r = lookup(req.params.id);
  return r ? res.json(profile(r)) : fail(res, "Restaurant not found", 404);
});
function saveRestaurant(r) {
  writeJSON(RESTAURANTS_FILE, { ...restaurants, [r.id]: r });
  restaurants[r.id] = r;
}
const validId = (id) =>
  typeof id === "string" &&
  /^[a-z0-9_-]{1,64}$/.test(id) &&
  !(id in Object.prototype);
const validText = (s, max) => typeof s === "string" && s.length <= max;
const validPhoto = (s) =>
  s === undefined ||
  s === "" ||
  (typeof s === "string" && /^(https?:\/\/|assets\/)[^"'<>\s]+$/.test(s));
function validMenu(menu) {
  if (!menu || typeof menu !== "object" || Array.isArray(menu)) return false;
  const seen = new Set();
  return Object.entries(menu).every(
    ([key, c]) =>
      validId(key) &&
      validText(c?.label, 100) &&
      validText(c.icon ?? "", 30) &&
      Array.isArray(c.items) &&
      c.items.every((i) => {
        if (!validId(i?.id) || seen.has(i.id)) return false;
        seen.add(i.id);
        return (
          validText(i.name, 150) &&
          i.name.trim() &&
          validText(i.desc ?? "", 1000) &&
          Number.isFinite(i.price) &&
          i.price >= 0 &&
          i.price <= 1000000 &&
          validPhoto(i.image) &&
          validPhoto(i.fallback) &&
          ["badges", "allergens"].every(
            (k) =>
              Array.isArray(i[k] ?? []) &&
              (i[k] ?? []).every((x) => validText(x, 80)),
          )
        );
      }),
  );
}
app.post("/api/restaurants", (req, res, next) => {
  const {
    id,
    name,
    description = "",
    phone = "",
    hours = "",
    address = "",
    themeColor = "#10b981",
    logo,
    menu = MENU_DATA,
    password,
  } = req.body;
  if (
    !validText(phone, 22) ||
    !/^([+0-9 ()-]{7,22})?$/.test(phone) ||
    !validText(hours, 160) ||
    !validText(address, 300) ||
    !validId(id) ||
    !validText(name, 100) ||
    !name.trim() ||
    !validText(description, 1500) ||
    typeof themeColor !== "string" ||
    !/^#[a-f0-9]{6}$/i.test(themeColor) ||
    !validPhoto(logo) ||
    !validMenu(menu)
  )
    return fail(res, "Check restaurant and dish details");
  const r = {
    id,
    name,
    description,
    phone,
    hours,
    address,
    themeColor,
    logo: logo || "assets/logo.png",
    menu,
  };
  if (lookup(id)) {
    if (password !== undefined) return fail(res, "Restaurant ID taken", 409);
    return staff(req, res, () => {
      if (req.shop.id !== id) return fail(res, "Wrong restaurant", 403);
      const stock = new Map(dishes(req.shop).map((i) => [i.id, i.outOfStock]));
      for (const i of dishes(r))
        if (stock.has(i.id)) i.outOfStock = !!stock.get(i.id);
      saveRestaurant({ ...r, hash: req.shop.hash });
      res.json(r);
    });
  }
  if (!validText(password, 256) || password.length < 8)
    return fail(res, "Use at least eight characters");
  r.hash = passwordHash(password);
  saveRestaurant(r);
  signIn(req, res, r);
});
const dishes = (r) => Object.values(r.menu).flatMap((c) => c.items);
app.post("/api/stock", staff, (req, res) => {
  const r = structuredClone(req.shop);
  const item = dishes(r).find((i) => i.id === req.body.id);
  if (!item || typeof req.body.outOfStock !== "boolean")
    return fail(res, "Invalid item");
  item.outOfStock = req.body.outOfStock;
  saveRestaurant(r);
  res.json(item);
});
const tableOK = (t) =>
  ["number", "string"].includes(typeof t) && /^([1-9]|[1-4]\d|50)$/.test(t);
const scoped = (file, id) => readJSON(file).filter((o) => o.restaurant === id);
app.get("/api/orders", staff, (req, res) =>
  res.json(scoped(ORDERS_FILE, req.shop.id)),
);
app.get("/api/orders/:id", (req, res) => {
  if (!/^[a-f0-9-]{36}$/.test(req.params.id))
    return fail(res, "Order not found", 404);
  const order = scoped(ORDERS_FILE, req.query.restaurant).find(
    (o) => o.id === req.params.id,
  );
  if (!order) return fail(res, "Order not found", 404);
  res.json(order);
});
const money = (n) => Math.round(n * 100) / 100;
app.post("/api/orders", (req, res) => {
  const {
    restaurant,
    table,
    customer = "",
    items,
    notes = "",
    requestId,
  } = req.body;
  const r = lookup(restaurant);
  if (
    !r ||
    !tableOK(table) ||
    !Array.isArray(items) ||
    !items.length ||
    items.length > 100 ||
    !validText(customer, 80) ||
    !validText(notes, 500) ||
    !validText(requestId, 80) ||
    requestId.length < 16
  )
    return fail(res, "Check table and order details");
  const orders = readJSON(ORDERS_FILE);
  const previous = orders.find(
    (o) => o.restaurant === restaurant && o.requestId === requestId,
  );
  if (previous) return res.json(previous);
  const catalog = dishes(r),
    lines = [];
  for (const line of items) {
    const dish = catalog.find((i) => i.id === line?.id);
    if (!dish || dish.outOfStock || dish.price !== line.price)
      return fail(res, "Menu changed. Reload and review your order.", 409);
    if (
      !Number.isInteger(line.qty) ||
      line.qty < 1 ||
      line.qty > 99 ||
      lines.some((i) => i.id === dish.id)
    )
      return fail(res, "Check quantities");
    lines.push({
      id: dish.id,
      name: dish.name,
      price: dish.price,
      qty: line.qty,
    });
  }
  const subtotal = money(lines.reduce((n, i) => n + i.price * i.qty, 0)),
    tax = money(subtotal * 0.05);
  const order = {
    id: randomUUID(),
    requestId,
    restaurant,
    table: String(table),
    customer: customer.trim() || "Table " + table,
    items: lines,
    notes,
    paymentMethod: "Pay at counter",
    status: "pending",
    subtotal,
    tax,
    service: 0,
    total: money(subtotal + tax),
    timestamp: new Date().toISOString(),
  };
  writeJSON(ORDERS_FILE, [order, ...orders]);
  res.json(order);
});
app.post("/api/orders/update-status", staff, (req, res) => {
  const orders = readJSON(ORDERS_FILE);
  const order = orders.find(
    (o) => o.id === req.body.id && o.restaurant === req.shop.id,
  );
  if (!order) return fail(res, "Order not found", 404);
  const next = { pending: "preparing", preparing: "ready", ready: "served" }[
    order.status
  ];
  if (!next || next !== req.body.status)
    return fail(res, "Refresh order status", 409);
  order.status = next;
  writeJSON(ORDERS_FILE, orders);
  res.json(order);
});
app.get("/api/service-calls", staff, (req, res) =>
  res.json(scoped(SERVICE_CALLS_FILE, req.shop.id)),
);
app.post("/api/service-call", (req, res) => {
  const { restaurant, table, type } = req.body;
  if (
    !lookup(restaurant) ||
    !tableOK(table) ||
    !["water", "cutlery", "waiter", "bill"].includes(type)
  )
    return fail(res, "Check service request");
  const calls = readJSON(SERVICE_CALLS_FILE);
  const existing = calls.find(
    (c) =>
      c.restaurant === restaurant &&
      c.table === String(table) &&
      c.type === type,
  );
  if (existing) return res.json(existing);
  const call = {
    restaurant,
    table: String(table),
    type,
    id: randomUUID(),
    timestamp: new Date().toISOString(),
  };
  writeJSON(SERVICE_CALLS_FILE, [call, ...calls]);
  res.json(call);
});
app.post("/api/service-call/resolve", staff, (req, res) => {
  const calls = readJSON(SERVICE_CALLS_FILE);
  writeJSON(
    SERVICE_CALLS_FILE,
    calls.filter((c) => c.restaurant !== req.shop.id || c.id !== req.body.id),
  );
  res.json({ success: true });
});
if (require.main === module && !process.env.VERCEL) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
  });
}

module.exports = app;

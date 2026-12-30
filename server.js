require("dotenv").config();
const express = require("express");
const path = require("node:path");
const {
  randomUUID,
  randomBytes,
  createHash,
  scryptSync,
  timingSafeEqual,
} = require("node:crypto");
const { setTimeout: delay } = require("node:timers/promises");
const { transaction, valid, cloud } = require("./database");
const payments = require("./payments");
const google = require("./google-signin");
const app = express();
app.disable("x-powered-by");
app.use(express.static(path.join(__dirname, "frontend")));
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (
    req.method === "POST" &&
    (!req.is("json") || req.get("sec-fetch-site") === "cross-site")
  )
    return res.status(400).json({ error: "Invalid request" });
  next();
});
app.use(
  express.json({
    limit: "250kb",
    verify(req, res, buf) {
      if (req.path.startsWith("/api/webhook/")) req.raw = buf;
    },
  }),
);
app.use("/api", (req, res, next) => {
  if (req.method === "POST" && !req.body)
    return res.status(400).json({ error: "JSON body required" });
  next();
});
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

const venues = require("./venues");
const profile = ({
  venue = "restaurant",
  taxRate = 5,
  whatsapp = "",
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
  venue,
  taxRate,
  whatsapp,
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
const demos = new Map([
  ...venues.samples,
  [defaultRestaurant.id, defaultRestaurant],
  [bistroRestaurant.id, bistroRestaurant],
]);
const reject = (status, message) => {
  throw Object.assign(Error(message), { status });
};
const fail = (_, message, status = 400) => reject(status, message);
const run = async (id, fn) => (await transaction(id, fn)).result;
const setting = (db, key) =>
  JSON.parse(
    db.prepare("SELECT value FROM settings WHERE key=?").get(key)?.value ||
      "null",
  );
const save = (db, key, value) =>
  db
    .prepare("INSERT OR REPLACE INTO settings VALUES(?,?)")
    .run(key, JSON.stringify(value));
const shop = (db, id) =>
  setting(db, "profile") || structuredClone(demos.get(id));
const publicInfo = (db, r) => ({
  ...profile(r),
  counterOpen: ["cafe", "canteen"].includes(r.venue)
    ? demos.has(r.id) ||
      Boolean(
        setting(db, "seat:pickup")?.expires > Date.now() &&
        setting(db, "seat:pickup").tries < 10,
      )
    : undefined,
  requiresCode: !demos.has(r.id),
  online: !!setting(db, "payments")?.enabled,
});
const hashToken = (t) => createHash("sha256").update(t).digest("hex");
const validPassword = (p) => validText(p, 256) && p.length >= 8;
function passwordHash(password, salt = randomBytes(16).toString("hex")) {
  return salt + ":" + scryptSync(password, salt, 64).toString("hex");
}
function matches(password, hash) {
  if (!hash || !validText(password, 256)) return false;
  return timingSafeEqual(
    Buffer.from(hash),
    Buffer.from(passwordHash(password, hash.split(":")[0])),
  );
}
const lifetime = 12 * 3600000;
function signIn(db, r, username) {
  const token = randomBytes(32).toString("hex");
  db.prepare("DELETE FROM sessions WHERE expires<=?").run(Date.now());
  db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(
    hashToken(token),
    username,
    Date.now() + lifetime,
  );
  return {
    token,
    role: username ? "kitchen" : "owner",
    data: { ...publicInfo(db, r), username },
  };
}
function respond(req, res, login) {
  res.cookie(login.role, login.data.id + "." + login.token, {
    httpOnly: true,
    sameSite: "lax",
    secure: req.secure || cloud,
    maxAge: lifetime,
  });
  res.json({ ...login.data, role: login.role });
}
function credentials(req, owner = false) {
  const role = owner || req.query.role !== "kitchen" ? "owner" : "kitchen";
  const value =
    req.headers.cookie
      ?.split(/; */)
      .find((c) => c.startsWith(role + "="))
      ?.slice(role.length + 1) || "";
  const [id, token] = value.split(".");
  if (!valid(id) || !token) reject(401, "Sign in again");
  if (req.query.restaurant && id !== req.query.restaurant)
    reject(403, "Wrong restaurant");
  return { id, role, token: hashToken(token) };
}
function authorize(db, auth) {
  const session = db
    .prepare("SELECT * FROM sessions WHERE token=? AND expires>?")
    .get(auth.token, Date.now());
  if (!session) reject(401, "Sign in again");
  if ((session.username ? "kitchen" : "owner") !== auth.role)
    reject(403, "Wrong role");
  return { ...auth, ...session };
}
function staff(req, fn, owner = false) {
  const auth = credentials(req, owner);
  return run(auth.id, (db) => fn(db, authorize(db, auth)));
}
// Only a verified Google subject can match a binding. Emails are for display only.
app.get("/api/google/config", google.config);
app.post("/api/google/login", async (req, res) => {
  const { id, role, username, password, link } = req.body;
  if (!valid(id) || !["kitchen", "owner"].includes(role))
    reject(400, "Check restaurant ID and role.");
  privateOnly(id);
  const identity = await google.verify(req, role);
  const kitchen = role === "kitchen";
  const result = await run(id, (db) => {
    const r = shop(db, id);
    if (!r)
      reject(404, "Restaurant not found. Check the ID or register first.");
    const bindings = setting(db, "google") || {};
    const linked = Object.keys(bindings).find(
      (key) => bindings[key] === identity.sub,
    );
    const account = kitchen ? username || linked : "owner";
    if (linked && linked !== account)
      reject(
        403,
        "Use the correct sign-in screen and staff ID for this account.",
      );
    if (kitchen && account === "owner")
      reject(403, "Use owner sign-in for this account.");
    const user =
      kitchen && valid(account)
        ? db.prepare("SELECT hash FROM staff WHERE username=?").get(account)
        : null;
    if (!linked) {
      if (!link) return { needsLink: true, email: identity.email };
      if (!matches(password, kitchen ? user?.hash : r.hash))
        reject(401, "Check the original account ID and password.");
      if (bindings[account])
        reject(409, "A different Google account is already linked.");
      bindings[account] = identity.sub;
      save(db, "google", bindings);
    }
    if (kitchen && !user)
      reject(403, "Ask the owner to create a kitchen account first.");
    return signIn(db, r, kitchen ? account : null);
  });
  if (result.needsLink) return res.json(result);
  google.clear(res, role);
  respond(req, res, result);
});
// Short source-based limits on authentication endpoints, per server instance.
const buckets = new Map();
app.use(["/api/login", "/api/recovery/reset"], (req, res, next) => {
  const source = process.env.VERCEL ? req.get("x-real-ip") || req.ip : req.ip;
  const key = hashToken(String(source));
  const now = Date.now();
  if (buckets.size >= 5000)
    for (const [k, b] of buckets) if (b.until <= now) buckets.delete(k);
  let b = buckets.get(key);
  if (!b || b.until <= now) b = { count: 0, until: now + 60000 };
  if ((!buckets.has(key) && buckets.size >= 5000) || ++b.count > 30)
    return res
      .status(429)
      .json({ error: "Too many attempts. Retry in one minute." });
  buckets.set(key, b);
  next();
});
app.post("/api/login", async (req, res) => {
  const { id, password, role = "owner", username } = req.body;
  const kitchen = role === "kitchen";
  const result = await run(id, (db) => {
    const r = shop(db, id);
    const user =
      kitchen && valid(username)
        ? db.prepare("SELECT hash FROM staff WHERE username=?").get(username)
        : null;
    const ok = demos.has(id)
      ? kitchen
        ? username === "demo" && password === "admin123"
        : password === "owner123"
      : matches(password, kitchen ? user?.hash : r?.hash);
    if (!r || !ok) reject(401, "Check your restaurant ID and credentials");
    return signIn(db, r, kitchen ? username : null);
  });
  respond(req, res, result);
});
app.get("/api/session", async (req, res) =>
  res.json(
    await staff(req, (db, s) => ({
      ...publicInfo(db, shop(db, s.id)),
      role: s.role,
      username: s.username,
    })),
  ),
);
app.post("/api/logout", async (req, res) => {
  const a = credentials(req);
  await run(a.id, (db) =>
    db.prepare("DELETE FROM sessions WHERE token=?").run(a.token),
  );
  res.clearCookie(a.role).json({ success: true });
});
function privateOnly(id) {
  if (demos.has(id))
    reject(403, "Create your own restaurant to manage staff and payments.");
}
function settings(db, s) {
  const keys = setting(db, "payments");
  return {
    demo: demos.has(s.id),
    staff: db
      .prepare("SELECT username FROM staff ORDER BY username")
      .all()
      .map((x) => x.username),
    payment: keys
      ? {
          mode: keys.keyId.startsWith("rzp_live_") ? "live" : "test",
          enabled: keys.enabled,
        }
      : null,
  };
}
app.get("/api/manage", async (req, res) =>
  res.json(await staff(req, settings, true)),
);
app.post("/api/staff", async (req, res) =>
  res.json(
    await staff(
      req,
      (db, s) => {
        privateOnly(s.id);
        const { username, password, remove } = req.body;
        if (!valid(username) || username === "owner")
          reject(400, "Use a valid staff ID");
        if (remove === true)
          db.prepare("DELETE FROM staff WHERE username=?").run(username);
        else {
          if (!validPassword(password))
            reject(400, "Use at least eight characters");
          if (matches(password, shop(db, s.id).hash))
            reject(400, "Choose a separate staff password");
          db.prepare("INSERT OR REPLACE INTO staff VALUES(?,?)").run(
            username,
            passwordHash(password),
          );
        }
        // A replacement staff member must never inherit an earlier Google login.
        const bindings = setting(db, "google");
        if (bindings?.[username]) {
          delete bindings[username];
          save(db, "google", bindings);
        }
        db.prepare("DELETE FROM sessions WHERE username=?").run(username);
        return settings(db, s);
      },
      true,
    ),
  ),
);
app.get("/api/restaurants/:id", async (req, res) => {
  const id = req.params.id;
  res.json(
    await run(id, (db) => {
      const r = shop(db, id);
      if (!r) reject(404, "Restaurant not found");
      return publicInfo(db, r);
    }),
  );
});
app.get("/api/restaurants", async (req, res) => {
  const rows = await Promise.all(
    [...demos.keys()].map((id) =>
      run(id, (db) => {
        const { name, description, logo, themeColor } = shop(db, id);
        return { id, name, description, logo, themeColor };
      }),
    ),
  );
  res.json(rows);
});
app.post("/api/restaurants", async (req, res) => {
  const {
    id,
    name,
    description = "",
    phone = "",
    hours = "",
    address = "",
    themeColor = "#10b981",
    logo,
    venue = "restaurant",
    whatsapp = "",
    taxRate = venue === "restaurant" ? 5 : 0,
    menu = venue === "restaurant" ? MENU_DATA : venues.starterMenu(venue),
    password,
  } = req.body;
  if (
    !venues.types.includes(venue) ||
    ![0, 5].includes(taxRate) ||
    typeof whatsapp !== "string" ||
    !/^([1-9][0-9]{7,14})?$/.test(whatsapp) ||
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
    venue,
    taxRate,
    whatsapp,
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
  if (password !== undefined || req.body.credential !== undefined) {
    const identity =
      req.body.credential !== undefined
        ? await google.verify(req, "owner")
        : null;
    if ((!identity || password) && !validPassword(password))
      reject(400, "Use at least eight characters");
    const login = await run(id, (db) => {
      if (shop(db, id)) reject(409, "Restaurant ID taken");
      if (password) r.hash = passwordHash(password);
      if (identity) save(db, "google", { owner: identity.sub });
      save(db, "profile", r);
      return signIn(db, r, null);
    });
    if (identity) google.clear(res, "owner");
    return respond(req, res, login);
  }
  res.json(
    await staff(
      req,
      (db, s) => {
        if (s.id !== id) reject(403, "Wrong restaurant");
        const existing = shop(db, id);
        if (venues.samples.some(([slug]) => slug === id))
          reject(403, "Create your own venue to edit this demo");
        for (const k of ["venue", "taxRate", "whatsapp"])
          if (req.body[k] === undefined) r[k] = existing[k] ?? r[k];
        if ((existing.venue || "restaurant") !== r.venue)
          db.exec("DELETE FROM settings WHERE key LIKE 'seat:%'");
        const stock = new Map(
          dishes(existing).map((i) => [i.id, i.outOfStock]),
        );
        for (const i of dishes(r))
          if (stock.has(i.id)) i.outOfStock = !!stock.get(i.id);
        save(db, "profile", { ...r, hash: existing.hash });
        return publicInfo(db, r);
      },
      true,
    ),
  );
});
const dishes = (r) => Object.values(r.menu).flatMap((c) => c.items);
app.post("/api/stock", async (req, res) =>
  res.json(
    await staff(req, (db, s) => {
      const r = shop(db, s.id);
      const item = dishes(r).find((i) => i.id === req.body.id);
      if (!item || typeof req.body.outOfStock !== "boolean")
        reject(400, "Invalid item");
      item.outOfStock = req.body.outOfStock;
      save(db, "profile", r);
      return item;
    }),
  ),
);
const tableOK = (t) =>
  ["number", "string"].includes(typeof t) && /^([1-9]|[1-4]\d|50)$/.test(t);
const rows = (db, table) =>
  db
    .prepare("SELECT detail FROM " + table + " ORDER BY rowid DESC")
    .all()
    .map((row) => JSON.parse(row.detail));
const tickets = (db) =>
  rows(db, "orders").filter((o) => o.status !== "awaiting_payment");
const orderBy = (db, id) =>
  JSON.parse(
    db.prepare("SELECT detail FROM orders WHERE id=?").get(id)?.detail ||
      "null",
  ) || reject(404, "Order not found");
const update = (db, o) =>
  db
    .prepare("UPDATE orders SET gateway=?,detail=? WHERE id=?")
    .run(o.gateway || null, JSON.stringify(o), o.id);
app.get("/api/orders", async (req, res) => res.json(await staff(req, tickets)));
app.get("/api/orders/:id", async (req, res) =>
  res.json(await run(req.query.restaurant, (db) => orderBy(db, req.params.id))),
);
const money = (n) => Math.round(n * 100) / 100;
function createOrder(db, req, res) {
  const {
    restaurant,
    table,
    customer = "",
    items,
    notes = "",
    requestId,
    online = false,
  } = req.body;
  const r = shop(db, restaurant);
  const pickup = ["cafe", "canteen"].includes(r?.venue);
  if (
    !r ||
    (pickup ? table !== "pickup" : !tableOK(table)) ||
    !Array.isArray(items) ||
    !items.length ||
    items.length > 100 ||
    !validText(customer, 80) ||
    !validText(notes, 500) ||
    !validText(requestId, 80) ||
    requestId.length < 16 ||
    typeof online !== "boolean"
  )
    reject(400, "Check order details");
  if (!ops.check(db, req.body)) return null;
  const duplicate = db
    .prepare("SELECT detail FROM orders WHERE request=?")
    .get(requestId);
  if (duplicate) return JSON.parse(duplicate.detail);
  if (online && !setting(db, "payments")?.enabled)
    reject(409, "Online payments unavailable");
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
    tax = money((subtotal * (r.taxRate ?? 5)) / 100);
  const order = {
    id: randomUUID(),
    pickup,
    taxRate: r.taxRate ?? 5,
    invoice: (setting(db, "invoice") || 0) + 1,
    seller: { name: r.name, address: r.address },
    requestId,
    restaurant,
    table: String(table),
    customer: customer.trim() || (pickup ? "Counter pickup" : "Table " + table),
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
  if (online) {
    order.status = "awaiting_payment";
    order.paymentMethod = "Awaiting Razorpay";
    order.merchant = setting(db, "payments").keyId;
    if (order.total < 1) reject(400, "Order too small for online payment");
  }
  save(db, "invoice", order.invoice);
  db.prepare("INSERT INTO orders(id,request,detail) VALUES(?,?,?)").run(
    order.id,
    requestId,
    JSON.stringify(order),
  );
  return order;
}
app.post("/api/orders", async (req, res) =>
  sendTable(
    res,
    await run(req.body.restaurant, (db) => createOrder(db, req, res)),
  ),
);
app.post("/api/orders/update-status", async (req, res) =>
  res.json(
    await staff(req, (db) => {
      const o = orderBy(db, req.body.id);
      const next = {
        pending: "preparing",
        preparing: "ready",
        ready: "served",
      }[o.status];
      if (!next || next !== req.body.status)
        reject(409, "Refresh order status");
      o.status = next;
      update(db, o);
      return o;
    }),
  ),
);
app.get("/api/service-calls", async (req, res) =>
  res.json(await staff(req, (db) => rows(db, "calls"))),
);
function sendTable(res, result) {
  if (!result)
    reject(
      403,
      "Ask staff for the current order code. Codes expire after three hours or ten incorrect attempts.",
    );
  res.json(result);
}
app.post("/api/service-call", async (req, res) => {
  const { restaurant, table, type } = req.body;
  sendTable(
    res,
    await run(restaurant, (db) => {
      if (
        !shop(db, restaurant) ||
        ["canteen", "cafe"].includes(shop(db, restaurant).venue) ||
        !tableOK(table) ||
        !["water", "cutlery", "waiter", "bill"].includes(type)
      )
        reject(400, "Check service request");
      if (!ops.check(db, req.body)) return null;
      const call = {
        restaurant,
        table: String(table),
        type,
        id: randomUUID(),
        timestamp: new Date().toISOString(),
      };
      db.prepare("INSERT OR IGNORE INTO calls VALUES(?,?,?,?)").run(
        call.id,
        call.table,
        type,
        JSON.stringify(call),
      );
      return JSON.parse(
        db
          .prepare("SELECT detail FROM calls WHERE seat=? AND kind=?")
          .get(call.table, type).detail,
      );
    }),
  );
});
app.post("/api/service-call/resolve", async (req, res) =>
  res.json(
    await staff(req, (db) => {
      db.prepare("DELETE FROM calls WHERE id=?").run(req.body.id);
      return { success: true };
    }),
  ),
);
// Only the owner can install payment credentials. The private database is
// encrypted before upload. Public endpoints only receive the checkout key ID.
app.post("/api/payments/config", async (req, res) => {
  const { keyId, secret, webhook, enabled } = req.body;
  const existing = await staff(
    req,
    (db, s) => {
      privateOnly(s.id);
      return setting(db, "payments");
    },
    true,
  );
  if (enabled === false || enabled === true) {
    if (!existing) reject(400, "Connect Razorpay first");
  } else {
    if (
      !/^rzp_(test|live)_[A-Za-z0-9]+$/.test(keyId) ||
      !validText(secret, 256) ||
      !secret ||
      !validText(webhook, 256) ||
      webhook.length < 16
    )
      reject(400, "Check all three Razorpay fields");
    if (existing && existing.keyId !== keyId && existing.enabled)
      reject(409, "Disable checkout before switching accounts");
    await payments.razorpay({ keyId, secret }, "orders?count=1");
  }
  res.json(
    await staff(
      req,
      (db, s) => {
        privateOnly(s.id);
        const current = setting(db, "payments");
        if (JSON.stringify(current) !== JSON.stringify(existing))
          reject(409, "Refresh settings");
        save(
          db,
          "payments",
          typeof enabled === "boolean"
            ? { ...current, enabled }
            : { keyId, secret, webhook, enabled: true },
        );
        return settings(db, s);
      },
      true,
    ),
  );
});
const paise = (o) => Math.round(o.total * 100);
const ops = require("./operations")({
  app,
  run,
  staff,
  setting,
  save,
  shop,
  privateOnly,
  reject,
  tableOK,
  hashToken,
  validPassword,
  passwordHash,
  orderBy,
  update,
  paise,
  demos,
});
app.post("/api/payments/start", async (req, res) => {
  const { restaurant, id } = req.body;
  const { keys, order, name } = await run(restaurant, (db) => ({
    keys: setting(db, "payments"),
    order: orderBy(db, id),
    name: shop(db, restaurant).name,
  }));
  if (order.status !== "awaiting_payment") return res.json({ complete: true });
  if (!keys?.enabled || order.merchant !== keys.keyId)
    reject(409, "Online payment is unavailable");
  let gateway = order.gateway;
  if (!gateway) {
    const created = await payments.razorpay(keys, "orders", {
      amount: paise(order),
      currency: "INR",
      receipt: id,
      notes: { restaurant, order: id },
    });
    if (
      !created.id ||
      created.amount !== paise(order) ||
      created.currency !== "INR"
    )
      reject(502, "Payment amount mismatch");
    gateway = await run(restaurant, (db) => {
      const latest = orderBy(db, id);
      if (latest.gateway) return latest.gateway;
      latest.gateway = created.id;
      update(db, latest);
      return latest.gateway;
    });
  }
  res.json({
    key: keys.keyId,
    order_id: gateway,
    amount: paise(order),
    currency: "INR",
    name,
  });
});
async function recordPayment(restaurant, payment) {
  return run(restaurant, (db) => {
    const row = db
      .prepare("SELECT detail FROM orders WHERE gateway=?")
      .get(payment.order_id);
    if (!row) reject(404, "Payment order missing");
    const o = JSON.parse(row.detail);
    if (
      !payment.id ||
      payment.status !== "captured" ||
      payment.currency !== "INR" ||
      payment.amount !== paise(o)
    )
      reject(409, "Payment has not been confirmed");
    if (o.status === "awaiting_payment") {
      o.paymentId = payment.id;
      o.paidAt = new Date().toISOString();
      o.paymentMethod = o.merchant.startsWith("rzp_test_")
        ? "Test payment"
        : "Paid online";
      o.status = "pending";
      o.timestamp = new Date().toISOString();
      update(db, o);
    }
    return o;
  });
}
// Recovery when a customer closes Checkout before the callback arrives.
app.post("/api/payments/recheck", async (req, res) => {
  const { restaurant, id } = req.body;
  const { keys, o } = await run(restaurant, (db) => ({
    keys: setting(db, "payments"),
    o: orderBy(db, id),
  }));
  if (o.status !== "awaiting_payment") return res.json(o);
  if (!o.gateway || keys?.keyId !== o.merchant)
    reject(409, "No payment found yet. If charged, ask staff before retrying.");
  const result = await payments.razorpay(
    keys,
    "orders/" + encodeURIComponent(o.gateway) + "/payments",
  );
  const payment = result.items?.find(
    (p) => p.order_id === o.gateway && p.status === "captured",
  );
  if (!payment)
    reject(409, "Waiting for payment. If charged, do not pay again.");
  res.json(await recordPayment(restaurant, payment));
});
app.post("/api/payments/confirm", async (req, res) => {
  const {
    restaurant,
    id,
    razorpay_payment_id: pid,
    razorpay_signature: sig,
    razorpay_order_id: gid,
  } = req.body;
  const { keys, o } = await run(restaurant, (db) => ({
    keys: setting(db, "payments"),
    o: orderBy(db, id),
  }));
  if (
    !o.gateway ||
    gid !== o.gateway ||
    !/^pay_[A-Za-z0-9]+$/.test(pid) ||
    !payments.checkSignature(keys?.secret, o.gateway + "|" + pid, sig)
  )
    reject(400, "Invalid payment signature");
  const payment = await payments.razorpay(keys, "payments/" + pid);
  if (payment.order_id !== o.gateway || payment.id !== pid)
    reject(409, "Payment mismatch");
  res.json(await recordPayment(restaurant, payment));
});
app.post("/api/webhook/:id", async (req, res) => {
  const id = req.params.id;
  const keys = await run(id, (db) => setting(db, "payments"));
  if (
    !payments.checkSignature(
      keys?.webhook,
      req.raw,
      req.get("x-razorpay-signature"),
    )
  )
    reject(400, "Invalid webhook");
  if (
    ["refund.processed", "refund.failed", "refund.created"].includes(
      req.body.event,
    )
  )
    await ops.refundEvent(id, req.body.payload?.refund?.entity);
  const payment = req.body.payload?.payment?.entity;
  if (
    ["order.paid", "payment.captured"].includes(req.body.event) &&
    payment?.order_id &&
    payment.status === "captured"
  ) {
    const known = await run(
      id,
      (db) =>
        !!db
          .prepare("SELECT id FROM orders WHERE gateway=?")
          .get(payment.order_id),
    );
    if (known) await recordPayment(id, payment);
  }
  res.json({ received: true });
});
// Revalidate the snapshot across independent instances. Stream only changes.
// The short lifetime allows EventSource to reconnect on serverless hosts.
app.get("/api/live", async (req, res) => {
  const { restaurant, order } = req.query;
  const auth = order ? null : credentials(req);
  let etag,
    last,
    expires = Infinity;
  res.set({
    "Content-Type": "text/event-stream",
    "X-Accel-Buffering": "no",
    "Cache-Control": "no-store, no-transform",
  });
  const until = Date.now() + 24000;
  while (!res.destroyed && Date.now() < until && Date.now() < expires) {
    const snapshot = await transaction(
      restaurant,
      (db) => {
        if (order) return orderBy(db, order);
        expires = authorize(db, auth).expires;
        return {
          orders: tickets(db),
          calls: rows(db, "calls"),
          menu: shop(db, restaurant).menu,
        };
      },
      etag,
    );
    etag = snapshot.etag;
    if (!snapshot.unchanged) {
      const data = JSON.stringify(snapshot.result);
      if (data !== last) res.write("retry: 1000\ndata: " + data + "\n\n");
      last = data;
    }
    if (snapshot.result?.status === "served" || res.destroyed) break;
    await delay(cloud ? 1500 : 450);
  }
  res.end();
});
app.use((error, req, res, next) => {
  if (res.headersSent) return res.end();
  if (!error.status)
    console.error("Service failure", error.name, error.code || "");
  const status = error.status || 503;
  res.status(status).json({
    error: error.type
      ? "Invalid request"
      : error.status
        ? error.message
        : "Service unavailable. Retry shortly.",
  });
});
if (require.main === module && !process.env.VERCEL)
  app.listen(process.env.PORT || 3000);
module.exports = app;

const { randomInt, randomBytes } = require("node:crypto");
const payments = require("./payments");
const plans = {
  starter: { price: 0, tables: 5 },
  professional: { price: 999, tables: 30 },
  premium: { price: 1999, tables: 50 },
};
function platform() {
  const {
    SCAN_RAZORPAY_KEY_ID: keyId,
    SCAN_RAZORPAY_KEY_SECRET: secret,
    SCAN_RAZORPAY_WEBHOOK_SECRET: webhook,
  } = process.env;
  return keyId && secret && webhook?.length >= 16
    ? { keyId, secret, webhook }
    : null;
}
module.exports = function operations({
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
}) {
  function account(db, id) {
    const keys = platform(),
      sub = setting(db, "subscription");
    const active =
      sub?.until > Date.now() && sub.key === keys?.keyId ? sub.plan : "starter";
    const enabled = !!keys && !demos.has(id);
    return {
      plans,
      active,
      enabled,
      limit: enabled ? plans[active].tables : 50,
      test: keys?.keyId.startsWith("rzp_test_"),
      sub,
    };
  }
  app.get("/api/billing", async (req, res) =>
    res.json(await staff(req, (db, s) => account(db, s.id), true)),
  );
  app.post("/api/billing", async (req, res) => {
    const keys = platform(),
      { plan, cancel } = req.body;
    const { id, sub } = await staff(
      req,
      (db, s) => {
        privateOnly(s.id);
        if (!keys) reject(503, "Platform billing is offline");
        const sub = setting(db, "subscription");
        if (cancel) {
          if (!sub?.id || sub.key !== keys.keyId || sub.ended)
            reject(409, "No subscription to cancel");
        } else {
          if (!["professional", "premium"].includes(plan))
            reject(400, "Choose a paid plan");
          if (
            sub &&
            !sub.ended &&
            (!sub.creating || sub.creating > Date.now() - 120000)
          )
            reject(409, "Refresh your existing subscription");
          if (sub?.until > Date.now())
            reject(409, "Current subscription still active");
          save(db, "subscription", { plan, creating: Date.now() });
        }
        return { id: s.id, sub };
      },
      true,
    );
    if (cancel) {
      const byEnd = sub.until > Date.now();
      const result = await payments.razorpay(
        keys,
        "subscriptions/" + sub.id + "/cancel",
        { cancel_at_cycle_end: byEnd ? 1 : 0 },
      );
      if (result.id !== sub.id) reject(502, "Check cancellation with Razorpay");
      await run(id, (db) => {
        const latest = setting(db, "subscription");
        if (latest.id === sub.id)
          save(db, "subscription", {
            ...latest,
            ending: true,
            ended: latest.ended || result.status === "cancelled",
            url: null,
          });
      });
    } else {
      const item = await payments.razorpay(keys, "plans", {
        period: "monthly",
        interval: 1,
        item: {
          name: "Scan2Serve " + plan,
          amount: plans[plan].price * 100,
          currency: "INR",
        },
      });
      const result = await payments.razorpay(keys, "subscriptions", {
        plan_id: item.id,
        total_count: 60,
        quantity: 1,
        customer_notify: 0,
        notes: { restaurant: id },
        expire_by: Math.floor(Date.now() / 1000) + 86400,
      });
      if (
        !result.id ||
        !/^https:\/\/(rzp\.io|rzp\.to|([\w-]+\.)?razorpay\.com)\//.test(
          result.short_url,
        )
      )
        reject(502, "No checkout URL received");
      await run(id, (db) =>
        save(db, "subscription", {
          id: result.id,
          key: keys.keyId,
          plan,
          planId: item.id,
          url: result.short_url,
          until: 0,
        }),
      );
    }
    res.json(await run(id, (db) => account(db, id)));
  });
  app.post("/api/webhook/platform/billing", async (req, res) => {
    const keys = platform();
    if (
      !payments.checkSignature(
        keys?.webhook,
        req.raw,
        req.get("x-razorpay-signature"),
      )
    )
      reject(400, "Invalid billing signature");
    const entity = req.body.payload?.subscription?.entity,
      payment = req.body.payload?.payment?.entity,
      id = entity?.notes?.restaurant;
    if (id)
      await run(id, (db) => {
        const sub = setting(db, "subscription");
        if (
          !sub?.id ||
          sub.id !== entity.id ||
          sub.planId !== entity.plan_id ||
          sub.key !== keys.keyId
        )
          return;
        if (req.body.event === "subscription.charged") {
          if (
            payment?.status !== "captured" ||
            payment.currency !== "INR" ||
            payment.amount !== plans[sub.plan].price * 100 ||
            !Number.isSafeInteger(entity.current_end)
          )
            reject(409, "Unconfirmed subscription charge");
          sub.until = Math.max(sub.until, entity.current_end * 1000);
          sub.url = null;
        } else if (
          [
            "subscription.cancelled",
            "subscription.expired",
            "subscription.completed",
          ].includes(req.body.event)
        ) {
          sub.ended = true;
          sub.url = null;
        } else return;
        save(db, "subscription", sub);
      });
    res.json({ received: true });
  });
  app.post("/api/tables", async (req, res) =>
    res.json(
      await staff(req, (db, s) => {
        privateOnly(s.id);
        const { table, close } = req.body;
        const pickup = ["cafe", "canteen"].includes(shop(db, s.id).venue);
        if (pickup ? table !== "pickup" : !tableOK(table))
          reject(400, "Choose a valid service location");
        const key = "seat:" + table;
        if (close) {
          save(db, key, null);
          return { closed: true };
        }
        if (!pickup && Number(table) > account(db, s.id).limit)
          reject(403, "Table exceeds your plan limit");
        const code = String(randomInt(10000000, 100000000)),
          expires = Date.now() + 3 * 3600000;
        save(db, key, { hash: hashToken(code), expires, tries: 0 });
        return { code, expires };
      }),
    ),
  );
  function check(db, { restaurant, table, code }) {
    if (demos.has(restaurant)) return true;
    const seat = setting(db, "seat:" + table);
    if (!seat || seat.expires <= Date.now() || seat.tries >= 10) return false;
    if (
      typeof code !== "string" ||
      code.length !== 8 ||
      hashToken(code) !== seat.hash
    ) {
      save(db, "seat:" + table, { ...seat, tries: seat.tries + 1 });
      return false;
    }
    return true;
  }
  app.post("/api/recovery/code", async (req, res) =>
    res.json(
      await staff(
        req,
        (db, s) => {
          privateOnly(s.id);
          const code = randomBytes(20).toString("hex");
          save(db, "recovery", hashToken(code));
          return { code };
        },
        true,
      ),
    ),
  );
  app.post("/api/recovery/reset", async (req, res) => {
    const { id, password, code } = req.body;
    privateOnly(id);
    if (!validPassword(password)) reject(400, "Use at least eight characters");
    await run(id, (db) => {
      if (
        typeof code !== "string" ||
        code.length !== 40 ||
        setting(db, "recovery") !== hashToken(code)
      )
        reject(403, "Invalid recovery code");
      save(db, "profile", { ...shop(db, id), hash: passwordHash(password) });
      save(db, "recovery", null);
      const links = setting(db, "google") || {};
      delete links.owner;
      save(db, "google", links);
      db.exec("DELETE FROM sessions");
    });
    res.json({ reset: true });
  });
  function settle(db, o, refund) {
    if (
      refund?.payment_id !== o.paymentId ||
      refund.amount !== paise(o) ||
      !refund.id ||
      !["pending", "processed", "failed"].includes(refund.status)
    )
      reject(409, "Check refund with Razorpay");
    if (
      o.refund === "processed" ||
      (o.refund === "failed" && refund.status === "pending") ||
      (o.refundId && o.refundId !== refund.id)
    )
      return;
    o.refund = refund.status;
    o.refundId = refund.id;
    if (o.refund === "processed") o.refundedAt = new Date().toISOString();
    update(db, o);
  }
  async function refundEvent(id, refund) {
    if (!refund?.payment_id) return;
    await run(id, (db) => {
      const row = db
        .prepare(
          "SELECT detail FROM orders WHERE json_extract(detail,'$.paymentId')=?",
        )
        .get(refund.payment_id);
      if (row && refund.amount === paise(JSON.parse(row.detail)))
        settle(db, JSON.parse(row.detail), refund);
    });
  }
  app.post("/api/sales/action", async (req, res) => {
    const { action, id } = req.body;
    const work = await staff(
      req,
      (db, s) => {
        privateOnly(s.id);
        const o = orderBy(db, id);
        if (o.status === "awaiting_payment") reject(409, "Awaiting payment");
        const now = new Date().toISOString();
        if (
          action === "cash" &&
          !o.paymentId &&
          !o.paidAt &&
          o.status !== "cancelled"
        ) {
          o.paidAt = now;
          o.paymentMethod = "Paid at counter";
        } else if (
          action === "cancel" &&
          !["served", "cancelled"].includes(o.status)
        ) {
          o.status = "cancelled";
          o.cancelledAt = now;
        } else if (
          action === "refund" &&
          ["cancelled", "served"].includes(o.status) &&
          (o.paidAt || o.paymentId) &&
          !o.refund
        ) {
          if (o.paymentId) {
            const keys = setting(db, "payments");
            if (keys?.keyId !== o.merchant)
              reject(409, "Reconnect original merchant account");
            o.refund = "requested";
            update(db, o);
            return { keys, o, restaurant: s.id };
          }
          o.refund = "processed";
          o.refundedAt = now;
        } else reject(409, "Refresh sales before retrying");
        update(db, o);
        return { o };
      },
      true,
    );
    if (work.keys) {
      const refund = await payments.razorpay(
        work.keys,
        "payments/" + encodeURIComponent(work.o.paymentId) + "/refund",
        { amount: paise(work.o), notes: { order: id } },
      );
      await run(work.restaurant, (db) => settle(db, orderBy(db, id), refund));
    }
    res.json({ saved: true });
  });
  return { check, refundEvent };
};

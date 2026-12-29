const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
test("dining service", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "scan-test-"));
  process.env.SCAN_DATA_DIR = dir;
  const server = require("./server").listen(0);
  t.after(() => {
    server.close();
    fs.rmSync(dir, { recursive: true });
  });
  async function request(route, status, body, cookie = "") {
    const r = await fetch(
      "http://localhost:" + server.address().port + "/api/" + route,
      {
        method: body ? "POST" : "GET",
        headers: { "Content-Type": "application/json", cookie },
        body: body ? JSON.stringify(body) : undefined,
      },
    );
    const data = await r.json();
    assert.equal(r.status, status, route + " " + data.error);
    return { data, cookie: r.headers.get("set-cookie")?.split(";")[0] };
  }
  const id = "cafe",
    password = "testing123";
  const { cookie, data } = await request("restaurants", 200, {
    id,
    password,
    name: "Cafe",
  });
  assert.ok(!data.hash);
  const other = (
    await request("login", 200, { id: "royalspice", password: "owner123" })
  ).cookie;
  const item = { id: "s1", qty: 2, price: 299 };
  const payload = {
    restaurant: id,
    table: "4",
    items: [item],
    requestId: "test-123456789101112",
    total: 1,
  };
  await t.test("accounts and kitchen data are separated", async () => {
    await request("login", 401, { id, password: "wrong" });
    await request("login", 200, { id, password });
    await request("restaurants", 401, { id, name: "Overwrite" });
    await request("orders", 401);
    await request("orders?restaurant=cafe", 403, null, other);
    assert.deepEqual((await request("orders", 200, null, cookie)).data, []);
  });
  await t.test(
    "rejects stale prices, bad quantities and unavailable dishes",
    async () => {
      for (const patch of [
        { qty: 0 },
        { qty: 1.5 },
        { price: 1 },
        { id: "unknown" },
      ])
        await request("orders", patch.qty !== undefined ? 400 : 409, {
          ...payload,
          items: [{ ...item, ...patch }],
        });
      await request("stock", 200, { id: "s1", outOfStock: true }, cookie);
      await request("orders", 409, payload);
      await request("stock", 200, { id: "s1", outOfStock: false }, cookie);
    },
  );
  await t.test("retries, pricing and kitchen transitions", async () => {
    const { data: order } = await request("orders", 200, payload);
    assert.equal(order.total, 627.9);
    assert.equal((await request("orders", 200, payload)).data.id, order.id);
    assert.equal((await request("orders", 200, null, cookie)).data.length, 1);
    const update = (status, code, key = cookie) =>
      request("orders/update-status", code, { id: order.id, status }, key);
    await update("ready", 409);
    await update("preparing", 404, other);
    for (const state of ["preparing", "ready", "served"])
      await update(state, 200);
    assert.equal(
      (await request("orders/" + order.id + "?restaurant=cafe", 200)).data
        .status,
      "served",
    );
  });
  await t.test("service calls are scoped and deduplicated", async () => {
    const call = { restaurant: id, table: 4, type: "water" };
    const a = await request("service-call", 200, call);
    await request("service-call", 200, call);
    await request("service-call/resolve", 200, { id: a.data.id }, other);
    assert.equal(
      (await request("service-calls", 200, null, cookie)).data.length,
      1,
    );
    await request("service-call/resolve", 200, { id: a.data.id }, cookie);
    assert.deepEqual(
      (await request("service-calls", 200, null, cookie)).data,
      [],
    );
  });
  await t.test(
    "kitchen staff have a separate login, cannot edit owner data and can be revoked",
    async () => {
      const account = { username: "sam", password: "unique-password" };
      await request("staff", 200, account, cookie);
      await request("login", 401, {
        id,
        role: "kitchen",
        username: "sam",
        password,
      });
      const kitchen = (
        await request("login", 200, { id, role: "kitchen", ...account })
      ).cookie;
      await request("orders?role=kitchen", 200, null, kitchen);
      await request("manage", 401, null, kitchen);
      await request("staff", 401, account, kitchen);
      await request("restaurants", 401, { id, name: "Changed" }, kitchen);
      await request("staff", 200, { username: "sam", remove: true }, cookie);
      await request("orders?role=kitchen", 401, null, kitchen);
    },
  );
  await t.test(
    "guest event stream follows changes from another connection",
    async () => {
      const order = (
        await request("orders", 200, {
          ...payload,
          requestId: "another-ticket-1234",
        })
      ).data;
      const response = await fetch(
        "http://localhost:" +
          server.address().port +
          "/api/live?restaurant=cafe&order=" +
          order.id,
        { signal: AbortSignal.timeout(5000) },
      );
      const reader = response.body.getReader();
      try {
        assert.match(
          new TextDecoder().decode((await reader.read()).value),
          /"status":"pending"/,
        );
        await request(
          "orders/update-status",
          200,
          { id: order.id, status: "preparing" },
          cookie,
        );
        assert.match(
          new TextDecoder().decode((await reader.read()).value),
          /"status":"preparing"/,
        );
      } finally {
        await reader.cancel();
      }
    },
  );
  await t.test(
    "online tickets wait for captured payment, including callback and webhook retries",
    async () => {
      const payments = require("./payments");
      const sign = (key, value) =>
        require("node:crypto")
          .createHmac("sha256", key)
          .update(value)
          .digest("hex");
      const keys = {
        keyId: "rzp_test_sample",
        secret: "dummy-secret",
        webhook: "test-webhook-secret",
      };
      const payment = {
        order_id: "order_sample",
        id: "pay_sample",
        status: "captured",
        amount: 62790,
        currency: "INR",
      };
      t.mock.method(payments, "razorpay", async (_, route, body) => {
        if (route === "orders") return { ...body, id: payment.order_id };
        if (route === "orders?count=1") return {};
        if (route === "orders/order_sample/payments")
          return { items: [payment] };
        return payment;
      });
      await request("payments/config", 403, keys, other);
      await request("payments/config", 200, keys, cookie);
      const order = (
        await request("orders", 200, {
          ...payload,
          online: true,
          requestId: "payment-attempt-0001",
        })
      ).data;
      assert.equal(order.status, "awaiting_payment");
      const target = { restaurant: id, id: order.id };
      const checkout = await request("payments/start", 200, target);
      assert.equal(checkout.data.amount, 62790);
      assert.ok(!JSON.stringify(checkout.data).includes(keys.secret));
      const confirm = {
        ...target,
        razorpay_order_id: payment.order_id,
        razorpay_payment_id: payment.id,
        razorpay_signature: sign(keys.secret, "order_sample|pay_sample"),
      };
      await request("payments/confirm", 400, {
        ...confirm,
        razorpay_signature: "invalid",
      });
      payment.amount = 100;
      await request("payments/confirm", 409, confirm);
      await request("payments/recheck", 409, target);
      payment.amount = 62790;
      const visible = async () =>
        (await request("orders", 200, null, cookie)).data.filter(
          (o) => o.id === order.id,
        );
      assert.equal((await visible()).length, 0);
      const raw = JSON.stringify({
        event: "payment.captured",
        payload: { payment: { entity: payment } },
      });
      const webhook = (signature) =>
        fetch(
          "http://localhost:" + server.address().port + "/api/webhook/cafe",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-Razorpay-Signature": signature,
            },
            body: raw,
          },
        );
      assert.equal((await webhook("invalid")).status, 400);
      assert.equal((await webhook(sign(keys.webhook, raw))).status, 200);
      assert.equal((await visible())[0].status, "pending");
      await request(
        "orders/update-status",
        200,
        { id: order.id, status: "preparing" },
        cookie,
      );
      await request("payments/confirm", 200, confirm);
      assert.equal((await visible())[0].status, "preparing");
      assert.equal((await visible()).length, 1);
    },
  );
  await t.test(
    "Google sign-in verifies the challenge and enforces restaurant roles",
    async (t) => {
      const old = process.env.GOOGLE_CLIENT_ID;
      t.after(() => {
        if (old === undefined) delete process.env.GOOGLE_CLIENT_ID;
        else process.env.GOOGLE_CLIENT_ID = old;
      });
      delete process.env.GOOGLE_CLIENT_ID;
      assert.equal((await request("google/config", 200)).data.enabled, false);
      await request("google/login", 503, {
        id,
        role: "owner",
        credential: "missing",
      });
      process.env.GOOGLE_CLIENT_ID = "1234-example.apps.googleusercontent.com";
      const { OAuth2Client } = require("google-auth-library");
      let nonce,
        subject = "test-owner";
      t.mock.method(
        OAuth2Client.prototype,
        "verifyIdToken",
        async ({ audience, idToken }) => {
          assert.equal(audience, process.env.GOOGLE_CLIENT_ID);
          if (idToken !== "test-token") throw Error("invalid");
          return {
            getPayload: () => ({
              sub: subject,
              email: "shared@example.com",
              email_verified: true,
              nonce,
              exp: Date.now() / 1000 + 60,
            }),
          };
        },
      );
      const challenge = async (role) => {
        const result = await request("google/config?role=" + role, 200);
        nonce = result.data.nonce;
        return result.cookie;
      };
      const body = { id, role: "owner", credential: "test-token" };
      const ownerChallenge = await challenge("owner");
      await request("google/login", 401, body);
      await request(
        "google/login",
        401,
        { ...body, credential: "invalid" },
        ownerChallenge,
      );
      nonce = "not-the-right-nonce";
      await request("google/login", 401, body, ownerChallenge);
      const token = await challenge("owner");
      const prompt = await request("google/login", 200, body, token);
      assert.equal(prompt.data.needsLink, true);
      assert.ok(!prompt.cookie);
      await request(
        "google/login",
        401,
        { ...body, password: "incorrect", link: true },
        token,
      );
      assert.equal(
        (
          await request(
            "google/login",
            200,
            { ...body, password, link: true },
            token,
          )
        ).data.role,
        "owner",
      );
      assert.equal(
        (await request("google/login", 200, body, await challenge("owner")))
          .data.role,
        "owner",
      );
      await request("google/login", 403, { ...body, id: "royalspice" }, token);
      const employee = { role: "kitchen", credential: body.credential, id };
      await request("google/login", 403, employee, await challenge("kitchen"));
      subject = "new-staff";
      const kitchenChallenge = await challenge("kitchen");
      const staffCredentials = { username: "rita", password: "staff-testing" };
      await request(
        "google/login",
        401,
        { ...employee, ...staffCredentials, link: true },
        kitchenChallenge,
      );
      await request("staff", 200, staffCredentials, cookie);
      await request(
        "google/login",
        200,
        { ...employee, ...staffCredentials, link: true },
        kitchenChallenge,
      );
      const signed = await request(
        "google/login",
        200,
        employee,
        await challenge("kitchen"),
      );
      assert.equal(signed.data.username, "rita");
      assert.equal(signed.data.role, "kitchen");
      await request("google/login", 403, body, await challenge("owner"));
      await request("staff", 200, { username: "rita", remove: true }, cookie);
      assert.equal(
        (
          await request(
            "google/login",
            200,
            employee,
            await challenge("kitchen"),
          )
        ).data.needsLink,
        true,
      );
      const registration = {
        id: "newplace",
        name: "New Place",
        credential: body.credential,
      };
      await request("restaurants", 200, registration, await challenge("owner"));
      await request("restaurants", 409, registration, await challenge("owner"));
      assert.equal(
        (
          await request(
            "google/login",
            200,
            { ...body, id: registration.id },
            await challenge("owner"),
          )
        ).data.role,
        "owner",
      );
      assert.ok(
        !JSON.stringify(
          (await request("restaurants/newplace", 200)).data,
        ).includes(subject),
      );
    },
  );
});

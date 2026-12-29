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
});

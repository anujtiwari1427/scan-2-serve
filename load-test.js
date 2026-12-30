// Synthetic local service only. Never accepts a remote target.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const dir = fs.mkdtempSync(
  require("node:path").join(require("node:os").tmpdir(), "peak-"),
);
if (
  process.env.VERCEL ||
  process.env.SCAN_BLOB ||
  (process.env.DATABASE_URL &&
    (!process.env.SCAN_TEST_PG ||
      new URL(process.env.DATABASE_URL).hostname !== "127.0.0.1"))
)
  throw Error("Use isolated local storage");
process.env.SCAN_DATA_DIR = dir;
process.env.DOTENV_CONFIG_PATH = dir + "/.env";
const server = require("./server").listen(0, "127.0.0.1", async () => {
  try {
    const restaurant = "load_" + Date.now();
    const request = async (path, body, cookie = "") => {
      const res = await fetch(
        "http://127.0.0.1:" + server.address().port + "/api/" + path,
        {
          headers: { cookie, "Content-Type": "application/json" },
          method: body ? "POST" : "GET",
          body: body && JSON.stringify(body),
        },
      );
      assert.equal(res.status, 200, path);
      return {
        data: await res.json(),
        cookie: res.headers.get("set-cookie")?.split(";")[0],
      };
    };
    const { cookie } = await request("restaurants", {
      id: restaurant,
      name: "Test",
      password: "testpassword",
    });
    const {
      data: { code },
    } = await request("tables", { table: 2 }, cookie);
    const times = [],
      start = performance.now();
    let index = 0;
    await Promise.all(
      Array.from({ length: 20 }, async () => {
        while (index < 120) {
          const i = index++,
            then = performance.now();
          const payload = {
            restaurant,
            code,
            table: 2,
            requestId: "test-order-load-" + i,
            items: [{ id: "s1", price: 299, qty: 1 }],
          };
          const { data } = await request("orders", payload);
          times.push(performance.now() - then);
          if (i % 6 === 0)
            assert.equal((await request("orders", payload)).data.id, data.id);
          assert.equal(
            (await request("orders/" + data.id + "?restaurant=" + restaurant))
              .data.status,
            "pending",
          );
        }
      }),
    );
    const orders = (await request("orders", undefined, cookie)).data;
    assert.equal(orders.length, 120);
    assert.equal(new Set(orders.map((o) => o.invoice)).size, 120);
    times.sort((a, b) => a - b);
    console.log({
      orders: orders.length,
      retries: 20,
      reads: 120,
      clients: 20,
      elapsedSeconds: (performance.now() - start) / 1000,
      orderP95ms: times[113],
    });
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

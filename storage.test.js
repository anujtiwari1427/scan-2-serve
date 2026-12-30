const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
test("private Blob persistence, backup, offline restore and optional PostgreSQL cutover", async (t) => {
  const dir = fs.mkdtempSync(
    path.join(require("node:os").tmpdir(), "restore-"),
  );
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const pg = process.env.DATABASE_URL;
  if (pg && (!process.env.SCAN_TEST_PG || new URL(pg).hostname !== "127.0.0.1"))
    throw Error("Isolated database required");
  delete process.env.DATABASE_URL;
  process.env.SCAN_BLOB = "1";
  process.env.BLOB_READ_WRITE_TOKEN = "mock";
  process.env.SCAN_DATABASE_KEY = require("node:crypto")
    .randomBytes(32)
    .toString("hex");
  const blob = require("@vercel/blob"),
    store = new Map();
  t.mock.method(blob, "get", async (name) =>
    store.has(name)
      ? { stream: store.get(name), blob: { etag: '"example"' } }
      : null,
  );
  t.mock.method(blob, "head", async () => ({ etag: "example" }));
  t.mock.method(blob, "put", async (name, data, options) => {
    assert.equal(options.access, "private");
    if (store.has(name) && options.ifMatch !== "example")
      throw new blob.BlobPreconditionFailedError();
    if (store.has(name)) assert.equal(options.ifMatch, "example");
    store.set(name, data);
    return { etag: "example" };
  });
  const { transaction } = require("./database");
  const read = (db) =>
    db.prepare("SELECT value FROM settings WHERE key=?").get("demo").value;
  await transaction("sample", (db) =>
    db.exec(
      "INSERT INTO settings VALUES('demo','example'); INSERT INTO sessions VALUES('token',NULL,1)",
    ),
  );
  await transaction("sample", (db) =>
    db.exec("UPDATE settings SET value='updated' WHERE key='demo'"),
  );
  assert.equal(store.size, 2);
  assert.equal((await transaction("sample", read)).result, "updated");
  const file = path.join(dir, "out.sqlite");
  await require("./restore")(
    "sample",
    new Date().toISOString().slice(0, 10),
    file,
  );
  const db = new DatabaseSync(file);
  assert.equal(read(db), "example");
  assert.equal(db.prepare("SELECT COUNT(*) n FROM sessions").get().n, 0);
  db.close();
  if (pg) {
    process.env.DATABASE_URL = pg;
    assert.equal((await transaction("sample", read)).result, "updated");
    store.clear();
    assert.equal((await transaction("sample", read)).result, "updated");
  }
});

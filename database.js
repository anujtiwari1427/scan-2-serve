const { DatabaseSync } = require("node:sqlite");
const {
  createCipheriv,
  createDecipheriv,
  randomBytes,
} = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { gzipSync, gunzipSync } = require("node:zlib");
const { setTimeout: delay } = require("node:timers/promises");
const blob = require("@vercel/blob");
const cloud = !!process.env.VERCEL || !!process.env.SCAN_BLOB;
const prefix = process.env.VERCEL_ENV === "preview" ? "preview" : "production";
const local = process.env.SCAN_DATA_DIR || path.join(__dirname, "data");
const key = Buffer.from(process.env.SCAN_DATABASE_KEY || "", "hex");
const valid = (id) =>
  typeof id === "string" &&
  /^[a-z0-9_-]{1,64}$/.test(id) &&
  !(id in Object.prototype);
const filename = (id) => prefix + "/shops/" + id + ".sqlite.enc";
function seal(name, data) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(name));
  const encrypted = Buffer.concat([
    cipher.update(gzipSync(data)),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]);
}
function open(name, data) {
  const decipher = createDecipheriv("aes-256-gcm", key, data.subarray(0, 12));
  decipher.setAAD(Buffer.from(name));
  decipher.setAuthTag(data.subarray(12, 28));
  return gunzipSync(
    Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]),
  );
}
function init(db, id, empty = false) {
  db.exec(`
 CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS staff (username TEXT PRIMARY KEY, hash TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, username TEXT, expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, request TEXT UNIQUE, gateway TEXT UNIQUE, detail TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS calls (id TEXT PRIMARY KEY, seat TEXT, kind TEXT, detail TEXT NOT NULL, UNIQUE(seat,kind));
 `);
  if (!cloud && !empty) {
    const read = (name, fallback) => {
      const file = path.join(local, name + ".json");
      return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : fallback;
    };
    const profile = read("restaurants", {})[id];
    if (profile) {
      if (profile.password)
        throw Error("Legacy plaintext password requires migration");
      db.prepare("INSERT INTO settings VALUES('profile',?)").run(
        JSON.stringify(profile),
      );
      for (const o of read("orders", []).filter((o) => o.restaurant === id))
        db.prepare(
          "INSERT OR IGNORE INTO orders(id,request,detail) VALUES(?,?,?)",
        ).run(o.id, o.requestId || null, JSON.stringify(o));
      for (const c of read("service_calls", []).filter(
        (c) => c.restaurant === id,
      ))
        db.prepare("INSERT OR IGNORE INTO calls VALUES(?,?,?,?)").run(
          c.id,
          c.table,
          c.type,
          JSON.stringify(c),
        );
    }
  }
}
// No asynchronous work or external side effects inside a transaction. A
// competing writer can invalidate the snapshot and cause a complete replay.
function execute(file, id, fn) {
  const fresh = !fs.existsSync(file);
  const db = new DatabaseSync(file);
  try {
    db.exec("PRAGMA busy_timeout=3000; BEGIN IMMEDIATE");
    if (fresh) init(db, id);
    const before = db.prepare("SELECT total_changes() n").get().n;
    const result = fn(db);
    if (result?.then) throw Error("Async transaction");
    const changed = db.prepare("SELECT total_changes() n").get().n !== before;
    db.exec("COMMIT");
    return { result, changed };
  } finally {
    db.close();
  }
}
const backedUp = new Set();
async function dailyBackup(id, file) {
  const path =
    prefix +
    "/backups/" +
    id +
    "/" +
    new Date().toISOString().slice(0, 10) +
    ".sqlite.enc";
  if (backedUp.has(path)) return;
  try {
    await blob.put(path, seal(path, fs.readFileSync(file)), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: false,
    });
  } catch (e) {
    if (!/already exists/i.test(e.message)) {
      console.error("Backup failed", e.name);
      return;
    }
  }
  if (backedUp.size > 500) backedUp.clear();
  backedUp.add(path);
}
async function transaction(id, fn, etag) {
  if (!valid(id))
    throw Object.assign(Error("Invalid restaurant"), { status: 400 });
  if (process.env.DATABASE_URL) {
    if (key.length !== 32) throw Error("Missing encryption key");
    const pg = require("./postgres"),
      name = filename(id);
    return pg.transact({
      name,
      id,
      fn,
      etag,
      init,
      open,
      seal,
      legacy: async () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), "scan-import-"));
        try {
          let file = path.join(local, id + ".sqlite");
          if (cloud) {
            const source = await blob.get(name, {
              access: "private",
              useCache: false,
            });
            if (!source) return null;
            file = path.join(dir, "legacy.sqlite");
            fs.writeFileSync(
              file,
              open(
                name,
                Buffer.from(await new Response(source.stream).arrayBuffer()),
              ),
              { mode: 0o600 },
            );
          }
          if (!fs.existsSync(file)) return null;
          const db = new DatabaseSync(file, { readOnly: true });
          try {
            return pg.collect(db);
          } finally {
            db.close();
          }
        } finally {
          fs.rmSync(dir, { recursive: true, force: true });
        }
      },
    });
  }
  if (!cloud) {
    fs.mkdirSync(local, { recursive: true, mode: 0o700 });
    const file = path.join(local, id + ".sqlite");
    const version = () => String(fs.statSync(file, { bigint: true }).mtimeNs);
    if (etag && fs.existsSync(file) && etag === version())
      return { unchanged: true, etag };
    return { ...execute(file, id, fn), etag: version() };
  }
  if (key.length !== 32 || !process.env.BLOB_READ_WRITE_TOKEN)
    throw Error("Missing database configuration");
  const name = filename(id);
  for (let attempt = 0; attempt < 5; attempt++) {
    // On a conflict, get the storage API's native version before the
    // uncached read. Never pair an older body with a later metadata tag.
    let meta;
    if (attempt) {
      try {
        meta = await blob.head(name);
      } catch (e) {
        if (!(e instanceof blob.BlobNotFoundError)) throw e;
      }
    }
    const source = await blob.get(meta?.url || name, {
      access: "private",
      useCache: false,
      ifNoneMatch: etag,
    });
    if (source?.statusCode === 304) return { unchanged: true, etag };
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "s2s-"));
    const file = path.join(dir, "shop.db");
    try {
      if (source)
        fs.writeFileSync(
          file,
          open(
            name,
            Buffer.from(await new Response(source.stream).arrayBuffer()),
          ),
          { mode: 0o600 },
        );
      const out = execute(file, id, fn);
      if (!out.changed) return { ...out, etag: source?.blob.etag };
      try {
        const version = meta?.etag || source?.blob.etag;
        if ((source && !version) || (meta && !source))
          throw Error("Missing storage version");
        const saved = await blob.put(name, seal(name, fs.readFileSync(file)), {
          access: "private",
          contentType: "application/octet-stream",
          addRandomSuffix: false,
          allowOverwrite: !!source,
          ifMatch: version,
        });
        await dailyBackup(id, file);
        return { ...out, etag: saved.etag };
      } catch (error) {
        if (attempt === 1)
          console.warn(
            "Snapshot conflict",
            error.name,
            !!source,
            !!meta,
            source?.blob.etag?.length,
            meta?.etag?.length,
            source?.blob.etag === meta?.etag,
          );
        if (!(
          error instanceof blob.BlobPreconditionFailedError ||
          (!source && /already exists/i.test(error.message))
        ))
          throw error;
      }
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
    await delay(25 * 2 ** attempt + Math.random() * 65);
  }
  throw Object.assign(Error("Busy. Please retry."), { status: 503 });
}
module.exports = { transaction, valid, cloud, open, filename, init };

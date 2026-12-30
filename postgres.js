// PostgreSQL owns each row. A transaction-local SQLite view keeps the same
// synchronous business rules for development, migration and production.
const { Pool } = require("pg");
const { DatabaseSync } = require("node:sqlite");
const { createHash } = require("node:crypto");
const url = new URL(process.env.DATABASE_URL);
if (!["localhost", "127.0.0.1"].includes(url.hostname)) {
  for (const k of ["sslmode", "ssl", "sslrootcert", "sslcert", "sslkey"])
    url.searchParams.delete(k);
  url.searchParams.set("sslmode", "verify-full");
}
const pool = new Pool({
  connectionString: url.toString(),
  max: 4,
  allowExitOnIdle: true,
  connectionTimeoutMillis: 8000,
});
pool.on("error", (e) => console.error("Database connection closed", e.code));
let schema;
// Retain one warm view. Check the committed revision under the tenant lock
// before taking ownership. Discard on failure or any competing write.
let warm;
const kinds = ["settings", "staff", "sessions", "orders", "calls"];
function collect(db) {
  const map = new Map();
  for (const kind of kinds)
    for (const row of db
      .prepare("SELECT * FROM " + kind + " ORDER BY rowid")
      .all()) {
      const values = Object.values(row);
      const id =
        kind + "-" + createHash("sha256").update(values[0]).digest("hex");
      map.set(id, JSON.stringify(values));
    }
  return map;
}
function fill(db, map) {
  for (const [id, raw] of map) {
    const kind = id.split("-")[0];
    if (!kinds.includes(kind)) throw Error("Invalid backup");
    const values = JSON.parse(raw);
    db.prepare(
      "INSERT INTO " +
        kind +
        " VALUES(" +
        values.map(() => "?").join(",") +
        ")",
    ).run(...values);
  }
}
async function transact({ name, id, fn, etag, init, open, seal, legacy }) {
  schema ??= pool
    .query(
      `SELECT pg_advisory_xact_lock(572837910); CREATE TABLE IF NOT EXISTS scan_sites(site text PRIMARY KEY,rev bigint NOT NULL);
 CREATE TABLE IF NOT EXISTS scan_records(site text REFERENCES scan_sites(site), rid text, seq bigserial, body bytea NOT NULL, PRIMARY KEY(site,rid));
 CREATE TABLE IF NOT EXISTS scan_backups(site text, day date, body bytea NOT NULL, PRIMARY KEY(site,day));`,
    )
    .catch((e) => {
      schema = null;
      throw e;
    });
  await schema;
  const c = await pool.connect();
  let db;
  try {
    await c.query("BEGIN");
    await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
      name,
    ]);
    const rev = (
      await c.query("SELECT rev FROM scan_sites WHERE site=$1", [name])
    ).rows[0]?.rev;
    if (rev && etag === "pg" + rev) {
      await c.query("COMMIT");
      return { unchanged: true, etag };
    }
    let before;
    if (rev && warm?.name === name && warm.version === rev) {
      db = warm.db;
      before = warm.rows;
      warm = undefined;
    } else {
      db = new DatabaseSync(":memory:");
      init(db, id, true);
      before = new Map();
      if (rev) {
        for (const row of (
          await c.query(
            "SELECT rid,body FROM scan_records WHERE site=$1 ORDER BY seq",
            [name],
          )
        ).rows)
          before.set(row.rid, open(name + row.rid, row.body).toString());
        fill(db, before);
      } else {
        const old = await legacy();
        if (old) fill(db, old);
      }
    }
    const changes = () => db.prepare("SELECT total_changes() n").get().n;
    const start = changes(),
      result = fn(db);
    if (result?.then) throw Error("Async transaction");
    const changed = start !== changes() || (!rev && start > 0);
    let version = rev;
    if (changed) {
      const after = collect(db),
        keys = [],
        values = [];
      for (const [rid, raw] of after)
        if (before.get(rid) !== raw) {
          keys.push(rid);
          values.push(seal(name + rid, Buffer.from(raw)));
        }
      version = (
        await c.query(
          "INSERT INTO scan_sites VALUES($1,1) ON CONFLICT(site) DO UPDATE SET rev=scan_sites.rev+1 RETURNING rev",
          [name],
        )
      ).rows[0].rev;
      const deleted = [...before.keys()].filter((k) => !after.has(k));
      if (deleted.length)
        await c.query(
          "DELETE FROM scan_records WHERE site=$1 AND rid=ANY($2::text[])",
          [name, deleted],
        );
      if (keys.length)
        await c.query(
          "INSERT INTO scan_records(site,rid,body) SELECT $1,* FROM unnest($2::text[],$3::bytea[]) ON CONFLICT(site,rid) DO UPDATE SET body=excluded.body",
          [name, keys, values],
        );
      before = after;
      const day = new Date().toISOString().slice(0, 10);
      if (
        !(
          await c.query("SELECT 1 FROM scan_backups WHERE site=$1 AND day=$2", [
            name,
            day,
          ])
        ).rowCount
      ) {
        const data = seal(
          name + "/backup/" + day,
          Buffer.from(JSON.stringify([...after])),
        );
        await c.query("INSERT INTO scan_backups VALUES($1,$2,$3)", [
          name,
          day,
          data,
        ]);
        await c.query(
          "DELETE FROM scan_backups WHERE site=$1 AND day < $2::date - 30",
          [name, day],
        );
      }
    }
    await c.query("COMMIT");
    if (version && before.size < 5000) {
      warm?.db.close();
      warm = { db, rows: before, name, version };
      db = undefined;
    }
    return { result, changed, etag: version ? "pg" + version : undefined };
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    db?.close();
    c.release();
  }
}
module.exports = { transact, collect, fill, pool };

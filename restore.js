// Offline recovery drill. Never overwrite a live database.
const { open, filename, init, valid } = require("./database");
const { DatabaseSync } = require("node:sqlite");
const fs = require("node:fs");
async function restore(id, day, file) {
  if (!valid(id) || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !file)
    throw Error("Expected restaurant, UTC date and unused destination path");
  const name = filename(id);
  let rows;
  if (process.env.DATABASE_URL) {
    const { pool } = require("./postgres");
    const data = (
      await pool.query(
        "SELECT body FROM scan_backups WHERE site=$1 AND day=$2",
        [name, day],
      )
    ).rows[0];
    if (!data) throw Error("No snapshot");
    rows = JSON.parse(open(name + "/backup/" + day, data.body));
    fs.writeFileSync(file, "", { flag: "wx", mode: 0o600 });
  } else {
    const path =
      name.split("/")[0] + "/backups/" + id + "/" + day + ".sqlite.enc";
    const source = await require("@vercel/blob").get(path, {
      access: "private",
      useCache: false,
    });
    if (!source) throw Error("No snapshot");
    fs.writeFileSync(
      file,
      open(path, Buffer.from(await new Response(source.stream).arrayBuffer())),
      { flag: "wx", mode: 0o600 },
    );
  }
  const db = new DatabaseSync(file);
  try {
    if (rows) {
      init(db, id, true);
      require("./postgres").fill(db, rows);
    }
    if (db.prepare("PRAGMA integrity_check").get().integrity_check !== "ok")
      throw Error("Integrity failure");
    db.exec(
      "DELETE FROM sessions; DELETE FROM settings WHERE key LIKE 'seat:%' OR key='recovery'",
    );
  } finally {
    db.close();
  }
}
if (require.main === module)
  restore(...process.argv.slice(2)).catch((e) => {
    console.error("Restore failed", e.code || e.name);
    process.exitCode = 1;
  });
module.exports = restore;

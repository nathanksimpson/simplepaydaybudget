// A small stand-in for Cloudflare's database, including the limits that have caught us out before.
import { DatabaseSync } from "node:sqlite";
export const newDb = () => { const db = new DatabaseSync(":memory:"); db.exec("PRAGMA foreign_keys = ON"); return db; };
export function fakeD1(db, hooks = {}) {
  const run = (sql, args, how) => {
    hooks.count = (hooks.count || 0) + 1;
    if (hooks.fail?.(sql)) throw new Error("D1_ERROR: Network connection lost.");
    if (sql.split(/\bUNION\b/i).length > 5) throw new Error("D1_ERROR: too many terms in compound SELECT");
    const s = db.prepare(sql);
    const values = /\?\d/.test(sql) ? [Object.fromEntries(args.map((v, i) => [`?${i + 1}`, v]))] : args;
    if (how === "first") return s.get(...values) ?? null;
    if (how === "all" || /\bRETURNING\b|^\s*SELECT/i.test(sql)) return { results: s.all(...values), meta: { changes: 0 } };
    return { results: [], meta: { changes: Number(s.run(...values).changes) } };
  };
  const statement = (sql, args = []) => ({
    bind: (...next) => statement(sql, next),
    first: async () => run(sql, args, "first"),
    all: async () => run(sql, args, "all"),
    run: async () => run(sql, args, "run"),
    now: () => run(sql, args, "run"),
  });
  return {
    prepare: (sql) => statement(sql),
    batch: async (list) => {
      hooks.count = (hooks.count || 0) - list.length + 1; // a batch is one trip
      db.exec("BEGIN");
      try { const out = list.map((s) => s.now()); db.exec("COMMIT"); return out; } catch (e) { db.exec("ROLLBACK"); throw e; }
    },
  };
}

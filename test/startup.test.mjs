// Runs the real server against a small stand-in for Cloudflare's database.
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";

function fakeD1(db, hooks = {}) {
  const run = (sql, args, how) => {
    hooks.count = (hooks.count || 0) + 1;
    if (hooks.fail?.(sql)) throw new Error("D1_ERROR: Network connection lost.");
    const s = db.prepare(sql);
    if (how === "first") return s.get(...args) ?? null;
    if (how === "all") return { results: s.all(...args) };
    return { meta: { changes: Number(s.run(...args).changes) } };
  };
  const statement = (sql, args = []) => ({
    bind: (...next) => statement(sql, next),
    first: async () => run(sql, args, "first"),
    all: async () => run(sql, args, "all"),
    run: async () => run(sql, args, "run"),
  });
  return { prepare: (sql) => statement(sql), batch: async (list) => Promise.all(list.map((s) => s.run())) };
}
// A fresh import is a fresh copy of the Worker, like a cold start.
let copy = 0;
const freshWorker = async () => (await import(`../server/index.js?copy=${(copy += 1)}`)).default;
const post = (path, body) => new Request(`https://payday.test${path}`, { method: "POST", body: JSON.stringify(body) });
const who = { email: "a@example.com", password: "password123" };
const env = (db, hooks) => ({ DB: fakeD1(db, hooks), SESSION_SECRET: "x", SEED_DEMO_USER: "true" });

test("a cold start logs in with only a few database trips", async () => {
  const db = new DatabaseSync(":memory:");
  assert.equal((await (await freshWorker()).fetch(post("/api/register", who), env(db))).status, 201);
  const hooks = {};
  assert.equal((await (await freshWorker()).fetch(post("/api/login", who), env(db, hooks))).status, 200);
  assert.ok(hooks.count <= 4, `used ${hooks.count}`);
});
test("a hiccup in a setup step can't break logging in once setup is done", async () => {
  const db = new DatabaseSync(":memory:");
  await (await freshWorker()).fetch(post("/api/register", who), env(db));
  const hooks = { fail: (sql) => /ALTER|CREATE/.test(sql) };
  assert.equal((await (await freshWorker()).fetch(post("/api/login", who), env(db, hooks))).status, 200);
});
test("setup that stops halfway finishes on the next try", async () => {
  const db = new DatabaseSync(":memory:");
  const worker = await freshWorker();
  assert.equal((await worker.fetch(post("/api/register", who), env(db, { fail: (sql) => sql.includes("card_closing_day") }))).status, 500);
  assert.equal((await worker.fetch(post("/api/register", who), env(db))).status, 201);
});
test("changing the password checks the old one and logs out other devices", async () => {
  const db = new DatabaseSync(":memory:");
  const worker = await freshWorker();
  const cookie = (r) => r.headers.get("set-cookie").split(";")[0];
  const phone = cookie(await worker.fetch(post("/api/register", who), env(db)));
  const laptop = cookie(await worker.fetch(post("/api/login", who), env(db)));
  const call = (path, session, body) => worker.fetch(new Request(`https://payday.test${path}`, { method: body ? "POST" : "GET", headers: { Cookie: session }, body: body && JSON.stringify(body) }), env(db));
  assert.equal((await call("/api/password", phone, { current: "wrong-one", next: "newpassword1" })).status, 400);
  assert.equal((await call("/api/password", phone, { current: who.password, next: "short" })).status, 400);
  assert.equal((await call("/api/password", "", { current: who.password, next: "newpassword1" })).status, 401);
  assert.equal((await call("/api/password", phone, { current: who.password, next: "newpassword1" })).status, 200);
  assert.equal((await call("/api/me", phone)).status, 200);
  assert.equal((await call("/api/me", laptop)).status, 401);
  assert.equal((await worker.fetch(post("/api/login", who), env(db))).status, 401);
  assert.equal((await worker.fetch(post("/api/login", { ...who, password: "newpassword1" }), env(db))).status, 200);
});

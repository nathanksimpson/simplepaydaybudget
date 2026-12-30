// Runs the real server against a small stand-in for Cloudflare's database.
import test from "node:test";
import assert from "node:assert/strict";
import { fakeD1, newDb } from "./fake-d1.mjs";
globalThis.fetch = async () => new Response(""); // no internet in tests

// A fresh import is a fresh copy of the Worker, like a cold start.
let copy = 0;
const freshWorker = async () => (await import(`../server/index.js?copy=${(copy += 1)}`)).default;
const post = (path, body) => new Request(`https://payday.test${path}`, { method: "POST", body: JSON.stringify(body) });
const who = { email: "a@example.com", password: "password123" };
const env = (db, hooks) => ({ DB: fakeD1(db, hooks), SESSION_SECRET: "x", OPEN_SIGNUPS: "true" });

test("a cold start logs in with only a few database trips", async () => {
  const db = newDb();
  assert.equal((await (await freshWorker()).fetch(post("/api/register", who), env(db))).status, 201);
  const hooks = {};
  assert.equal((await (await freshWorker()).fetch(post("/api/login", who), env(db, hooks))).status, 200);
  assert.ok(hooks.count <= 6, `used ${hooks.count}`);
});
test("a hiccup in a setup step can't break logging in once setup is done", async () => {
  const db = newDb();
  await (await freshWorker()).fetch(post("/api/register", who), env(db));
  const hooks = { fail: (sql) => /ALTER|CREATE/.test(sql) };
  assert.equal((await (await freshWorker()).fetch(post("/api/login", who), env(db, hooks))).status, 200);
});
test("setup that stops halfway finishes on the next try", async () => {
  const db = newDb();
  const worker = await freshWorker();
  assert.equal((await worker.fetch(post("/api/register", who), env(db, { fail: (sql) => sql.includes("card_closing_day") }))).status, 500);
  assert.equal((await worker.fetch(post("/api/register", who), env(db))).status, 201);
});
test("changing the password checks the old one and logs out other devices", async () => {
  const db = newDb();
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
test("extra budgets are separate, private, and leave the first one alone", async () => {
  const db = newDb();
  const worker = await freshWorker();
  const join = async (email) => (await worker.fetch(post("/api/register", { ...who, email }), env(db))).headers.get("set-cookie").split(";")[0];
  const me = await join("me@example.com");
  const other = await join("other@example.com");
  const call = async (method, path, body, session = me, headers = {}) => {
    const r = await worker.fetch(new Request(`https://payday.test${path}`, { method, headers: { Cookie: session, ...headers }, body: body && (typeof body === "string" ? body : JSON.stringify(body)) }), env(db));
    return { status: r.status, ...(await r.json()) };
  };
  const spend = (amount) => ({ name: "x", amount, currency: "KRW", spentAt: "2026-12-30T12:00:00", method: "account", now: "2026-12-30T12:00:00" });
  await call("PUT", "/api/budget", { currentBalance: 1000, displayCurrency: "KRW" });
  const { budget } = await call("POST", "/api/budgets", { name: "Trip" });
  const q = `?budget=${budget.id}`;
  await call("PUT", `/api/budget${q}`, { currentBalance: 50, displayCurrency: "JPY", cardPaymentDay: 14, expenses: [{ id: "b", name: "Hotel", amount: 5 }] });
  assert.equal((await call("GET", "/api/budget")).currentBalance, 1000);
  const trip = await call("GET", `/api/budget${q}`);
  assert.deepEqual([trip.currentBalance, trip.displayCurrency, trip.expenses[0].name, trip.cardPaymentDay], [50, "JPY", "Hotel", 14]);
  const made = await call("POST", `/api/spending${q}`, spend(7));
  assert.equal(made.balanceSetAt, "2026-12-30T11:59:59");
  assert.equal((await call("GET", "/api/spending")).spending.length, 0);
  assert.equal((await call("GET", `/api/spending${q}`)).spending.length, 1);
  // another account can't see, change, or move things into it
  for (const [m, p, b] of [["GET", `/api/budget${q}`], ["PUT", `/api/budget${q}`, {}], ["GET", `/api/spending${q}`], ["DELETE", `/api/budgets/${budget.id}`], ["PUT", `/api/budgets/${budget.id}`, { name: "hi" }]]) {
    assert.equal((await call(m, p, b, other)).status, 404, `${m} ${p}`);
  }
  const theirs = await call("POST", "/api/spending", spend(3), other);
  assert.equal((await call("PUT", `/api/spending/${theirs.item.id}`, { ...spend(3), moveTo: budget.id }, other)).status, 404);
  // moving, and pointing phone alerts at a budget
  await call("PUT", `/api/spending/${made.item.id}${q}`, { ...spend(7), moveTo: "main" });
  assert.equal((await call("GET", "/api/spending")).spending.length, 1);
  const { key } = await call("POST", `/api/alert-key${q}`);
  await call("POST", "/api/alerts", "하나카드 승인 9,000원 12/30 23:58 GS25", "", { authorization: `Bearer ${key}` });
  assert.equal((await call("GET", `/api/spending${q}`)).spending[0].name, "GS25");
  await call("PUT", "/api/budgets/main", { name: "Home" });
  assert.deepEqual((await call("GET", "/api/budgets")).budgets.map((b) => b.name), ["Home", "Trip"]);
  assert.equal((await call("GET", "/api/budget")).currentBalance, 1000);
  assert.equal((await call("DELETE", "/api/budgets/main")).status, 400);
  assert.equal((await call("DELETE", `/api/budgets/${budget.id}`)).status, 200);
  const after = await call("GET", "/api/spending");
  assert.deepEqual([after.spending.length, after.budgets.length, after.alertKey.budgetId], [1, 1, "main"]);
});

test("one-tap buttons are saved, cleaned up, and survive a page that doesn't know about them", async () => {
  const db = newDb();
  const worker = await freshWorker();
  const cookie = (await worker.fetch(post("/api/register", who), env(db))).headers.get("set-cookie").split(";")[0];
  const call = async (method, path, body) => (await worker.fetch(new Request(`https://payday.test${path}`, { method, headers: { Cookie: cookie }, body: body && JSON.stringify(body) }), env(db))).json();
  const { budget } = await call("POST", "/api/budgets", { name: "Two" });
  for (const path of ["/api/budget", `/api/budget?budget=${budget.id}`]) {
    await call("PUT", path, { displayCurrency: "KRW", quickButtons: [{ name: "Bus", amount: 1500, currency: "KRW" }, { name: "" }, { name: "Odd", amount: -5, currency: "???", method: "gold" }], hideRepeats: true, cardStatements: { "2027-01-14": { amount: 512000, currency: "KRW", at: "2027-01-02T09:00:00" }, junk: { amount: 1 } } });
    await call("PUT", path, { displayCurrency: "KRW" });
    const b = await call("GET", path);
    assert.deepEqual(b.cardStatements, { "2027-01-14": { amount: 512000, currency: "KRW", at: "2027-01-02T09:00:00" } });
    assert.deepEqual(b.quickButtons.map(({ id, ...x }) => x), [{ name: "Bus", amount: 1500, currency: "KRW", method: "account" }, { name: "Odd", amount: 0, currency: "KRW", method: "account" }]);
    assert.equal(b.hideRepeats, true);
  }
});

// What real use turned up: money moved between your own budgets, cluttered shop names, notes, skipped alerts
// and trusted devices.
import test from "node:test";
import assert from "node:assert/strict";
import { codeAt } from "../server/auth.js";
import { parseAlert, cleanShop } from "../public/alerts.js";
import { calculate } from "../public/calc.js";
import { monthSummary } from "../public/sorting.js";
import { matchBills } from "../public/matching.js";
import { fakeD1, newDb } from "./fake-d1.mjs";

globalThis.fetch = async () => new Response("");
const SITE = "https://payday.test";
const PASS = "correct horse 9";
let copy = 0;
async function setup(db = newDb()) {
  const { default: worker } = await import(`../server/index.js?real=${(copy += 1)}`);
  const env = { DB: fakeD1(db), SESSION_SECRET: "server-secret", OPEN_SIGNUPS: "true" };
  const browser = () => {
    const jar = new Map();
    const call = async (method, path, body) => {
      const r = await worker.fetch(new Request(SITE + path, { method, body: body && JSON.stringify(body), headers: { origin: SITE, "cf-connecting-ip": "1.1.1.1", "user-agent": "iPhone Safari/", cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") } }), env);
      for (const c of r.headers.getSetCookie()) { const [, k, v] = c.match(/^([^=]+)=([^;]*)/); if (v) jar.set(k, v); else jar.delete(k); }
      return { status: r.status, cookies: r.headers.getSetCookie(), ...(await r.json()) };
    };
    return { jar, get: (p) => call("GET", p), post: (p, b) => call("POST", p, b ?? {}), put: (p, b) => call("PUT", p, b), del: (p) => call("DELETE", p) };
  };
  const phone = async (key, title, text) => (await worker.fetch(new Request(`${SITE}/api/alerts`, { method: "POST", headers: { authorization: `Bearer ${key}` }, body: JSON.stringify({ title, text }) }), env)).json();
  return { db, env, browser, phone };
}
async function twoBudgets() {
  const s = await setup();
  const me = s.browser();
  await me.post("/api/register", { email: "me@example.com", password: PASS });
  const { budget } = await me.post("/api/budgets", { name: "Dating" });
  const q = `?budget=${budget.id}`;
  const main = (await me.post("/api/alert-key")).key;
  const dating = (await me.post(`/api/alert-key${q}`)).key;
  return { ...s, me, q, id: budget.id, main, dating };
}

// ---------- transfers between budgets ----------
const OUT = ["출금 20,000원", "입출금통장(1111) → 카카오뱅크"];
const IN = ["입금 20,000원", "SIMPSONNAT → 입출금통장(7393)"];
for (const first of ["out", "in"]) {
  test(`money moved between your budgets is linked, and counts as spending (${first} arrives first)`, async () => {
    const s = await twoBudgets();
    const steps = [() => s.phone(s.main, ...OUT), () => s.phone(s.dating, ...IN)];
    for (const step of first === "out" ? steps : steps.reverse()) assert.equal((await step()).result, "added");
    const a = (await s.me.get("/api/spending")).spending[0];
    const b = (await s.me.get(`/api/spending${s.q}`)).spending[0];
    assert.deepEqual([a.method, a.otherBudget, b.method, b.otherBudget], ["account", s.id, "deposit", "main"]);
  });
}
test("both halves arriving at the same moment still pair up", async () => {
  const s = await twoBudgets();
  await Promise.all([s.phone(s.main, ...OUT), s.phone(s.dating, ...IN)]);
  assert.equal((await s.me.get("/api/spending")).spending[0].otherBudget, s.id);
});
test("a card purchase, another amount or the same budget is never taken for a transfer", async () => {
  const s = await twoBudgets();
  await s.phone(s.main, "카드 결제 20,000원", "체크카드(1300) | 이마트");
  await s.phone(s.main, "출금 19,000원", "입출금통장(1111) → 홍길동");
  await s.phone(s.dating, ...IN);
  await s.phone(s.main, "입금 19,000원", "홍길동 → 입출금통장(1111)");
  assert.deepEqual((await s.me.get("/api/spending")).spending.map((x) => x.method).sort(), ["account", "account", "deposit"]);
});
test("one deposit only pairs with one transfer", async () => {
  const s = await twoBudgets();
  await s.phone(s.main, ...OUT); await s.phone(s.main, "출금 20,000원", "입출금통장(1111) → 김철수"); await s.phone(s.dating, ...IN);
  assert.deepEqual((await s.me.get("/api/spending")).spending.map((x) => x.otherBudget).sort(), ["", s.id]);
});
const plan = { currentBalance: 100000, displayCurrency: "KRW", savingsGoalEnabled: false, savingsGoal: 0, scheduleMode: "manual", manualDate: "2026-07-11", incomes: [], expenses: [], balanceSetAt: "2026-07-01T09:00:00", balancePaidIds: [], cardPaymentDay: 0, cardClosingDay: 31 };
const moved = { id: "m", name: "Dating", amount: 20000, currency: "KRW", spentAt: "2026-07-01T12:00:00", method: "moved", installments: 1, billId: "", source: "alert" };
test("a transfer counts as spending by default", () => {
  const spent = { ...moved, method: "account", otherBudget: "x" };
  const r = calculate(plan, [spent], null, new Date(2026, 6, 1));
  assert.deepEqual([r.balanceNow, r.spentToday], [80000, 20000]);
  assert.equal(monthSummary([spent], "2026-07", () => "", (x) => x).total, 20000);
});
test("one you mark as not spending leaves the balance, but isn't today's spending or in the month's total", () => {
  const r = calculate(plan, [moved], null, new Date(2026, 6, 1));
  assert.deepEqual([r.balanceNow, r.spentToday, r.leftToday], [80000, 0, 8000]);
  assert.equal(monthSummary([moved], "2026-07", () => "", (x) => x).total, 0);
});
test("a transfer you've listed as a bill is still only counted once", () => {
  const bill = { id: "b", name: "Dating", amount: 20000, currency: "KRW", dueDate: "2026-07-02", recurring: "monthly", category: "other" };
  const { list } = matchBills([moved], [bill], new Date(2026, 6, 11));
  assert.equal(calculate({ ...plan, expenses: [bill] }, list, null, new Date(2026, 6, 3)).balanceNow, 80000);
});

// ---------- names and notes ----------
test("shop names lose the bank's clutter, and only that", () => {
  for (const [from, to] of [["씨유방이엘퍼스 구 620", "씨유방이엘퍼스"], ["주 한산디엠씨 구 620", "한산디엠씨"], ["(주)우아한형제들", "우아한형제들"], ["㈜카카오", "카카오"], ["주식회사 컬리", "컬리"], ["주유소 강남", "주유소 강남"], ["대구 620 카페", "대구 620 카페"], ["송파구 맛집", "송파구 맛집"], ["주", "주"]]) assert.equal(cleanShop(from), to);
  assert.equal(parseAlert("하나카드(1234)승인 15,000원 일시불 01/01 20:21 (주)한산디엠씨", "2027-01-01T20:21:30", "").name, "한산디엠씨");
});
test("notes are kept apart from the name, and an old page can't wipe them", async () => {
  const s = await setup(); const me = s.browser();
  await me.post("/api/register", { email: "me@example.com", password: PASS });
  const buy = { name: "쿠팡", amount: 29120, currency: "KRW", spentAt: "2026-12-30T19:32:00", method: "account" };
  const { item } = await me.post("/api/spending", { ...buy, note: " Eggs and orange juice " });
  const note = async () => (await me.get("/api/spending")).spending[0].note;
  assert.equal(await note(), "Eggs and orange juice");
  await me.put(`/api/spending/${item.id}`, buy); // no note field at all
  assert.equal(await note(), "Eggs and orange juice");
  await me.put(`/api/spending/${item.id}`, { ...buy, note: "" });
  assert.equal(await note(), "");
});

// ---------- skipped alerts ----------
test("skipped alerts are listed with a reason, but never codes or private messages", async () => {
  const s = await twoBudgets();
  await s.phone(s.main, "[하나카드] 이벤트", "결제하면 5,000원 혜택! (광고)");
  await s.phone(s.main, "하나카드", "인증번호 482913 결제 9,000원");
  await s.phone(s.main, "엄마", "저녁 먹었니?");
  await s.phone(s.main, "하나카드", "승인거절 9,000원 한도초과");
  const got = await s.me.get("/api/spending");
  assert.deepEqual(got.skipped.map((x) => x.reason).sort(), ["declined", "notice"]);
  assert.equal(got.unread.length, 0);
  assert.ok(!s.db.prepare("SELECT group_concat(body) AS b FROM unread_alerts").get().b.match(/482913|저녁/));
  await s.me.del(`/api/unread/${got.skipped[0].id}`);
  assert.equal((await s.me.get("/api/spending")).skipped.length, 1);
});
test("skipped alerts can't push out the ones that need you, and the list stays short", async () => {
  const s = await twoBudgets();
  await s.phone(s.main, "하나카드", "승인 스타벅스");
  for (let i = 0; i < 25; i += 1) await s.phone(s.main, "하나카드", `승인거절 ${i + 1},000원`);
  const got = await s.me.get("/api/spending");
  assert.deepEqual([got.unread.length, got.skipped.length], [1, 20]);
});
test("another budget's waiting alerts are counted, without their contents", async () => {
  const s = await twoBudgets();
  await s.phone(s.dating, "하나카드", "승인 스타벅스"); await s.phone(s.dating, "하나카드", "승인거절 1,000원");
  const got = await s.me.get("/api/spending");
  assert.deepEqual(got.elsewhere, [{ budgetId: s.id, count: 1 }]);
});

// ---------- trusted devices ----------
const step = () => Math.floor(Date.now() / 30000);
async function withTwoStep() {
  const s = await setup(); const me = s.browser();
  await me.post("/api/register", { email: "me@example.com", password: PASS });
  const { secret } = await me.post("/api/two-step/start", { password: PASS });
  const { recoveryCode } = await me.post("/api/two-step/confirm", { code: await codeAt(secret, step() - 1) });
  const login = (b, more) => b.post("/api/login", { email: "me@example.com", password: PASS, ...more });
  const trusted = s.browser();
  const first = await login(trusted, { code: await codeAt(secret, step()), trust: true });
  assert.equal(first.status, 200);
  await trusted.post("/api/logout");
  return { ...s, me, secret, recoveryCode, login, trusted, first };
}
test("a trusted device skips the code, and nothing else does", async () => {
  const s = await withTwoStep();
  const cookie = s.first.cookies.find((c) => c.includes("trusted"));
  for (const part of ["__Host-", "HttpOnly", "SameSite=Strict", "Secure", "Max-Age=2592000"]) assert.ok(cookie.includes(part), part);
  assert.equal((await s.login(s.trusted)).status, 200);
  assert.equal((await s.login(s.browser())).needsCode, true);
  assert.equal((await s.trusted.post("/api/login", { email: "me@example.com", password: "wrong password" })).status, 401);
  assert.ok(!s.db.prepare("SELECT token_hash AS t FROM trusted_devices").get().t.includes(s.trusted.jar.get("__Host-payday_trusted")), "only a hash is stored");
});
test("it isn't trusted unless you tick the box", async () => {
  const s = await setup(); const me = s.browser();
  await me.post("/api/register", { email: "me@example.com", password: PASS });
  const { secret } = await me.post("/api/two-step/start", { password: PASS });
  await me.post("/api/two-step/confirm", { code: await codeAt(secret, step() - 1) });
  const b = s.browser();
  await b.post("/api/login", { email: "me@example.com", password: PASS, code: await codeAt(secret, step()) });
  await b.post("/api/logout");
  assert.equal((await b.post("/api/login", { email: "me@example.com", password: PASS })).needsCode, true);
});
test("someone else's trusted device is no use on your account, nor is a made-up one", async () => {
  const s = await withTwoStep();
  const thief = s.browser();
  thief.jar.set("__Host-payday_trusted", "a".repeat(64));
  assert.equal((await s.login(thief)).needsCode, true);
  const other = s.browser();
  await other.post("/api/register", { email: "other@example.com", password: PASS });
  const o = await other.post("/api/two-step/start", { password: PASS });
  await other.post("/api/two-step/confirm", { code: await codeAt(o.secret, step() - 1) });
  const mix = s.browser();
  mix.jar.set("__Host-payday_trusted", s.trusted.jar.get("__Host-payday_trusted"));
  assert.equal((await mix.post("/api/login", { email: "other@example.com", password: PASS })).needsCode, true);
});
for (const [what, act] of [
  ["30 days pass", (s) => s.db.prepare("UPDATE trusted_devices SET expires_at = '2020-01-01T00:00:00.000Z'").run()],
  ["you log out everywhere else", (s) => s.me.del("/api/devices")],
  ["you change your password", (s) => s.me.post("/api/password", { current: PASS, next: PASS + "!" })],
  ["you turn two-step off and on again", async (s) => {
    await s.me.post("/api/two-step/off", { password: PASS });
    const { secret } = await s.me.post("/api/two-step/start", { password: PASS });
    await s.me.post("/api/two-step/confirm", { code: await codeAt(secret, step() + 1) });
  }],
]) {
  test(`trust ends when ${what}`, async () => {
    const s = await withTwoStep();
    await act(s);
    const now = await s.trusted.post("/api/login", { email: "me@example.com", password: what.includes("password") ? PASS + "!" : PASS });
    assert.equal(now.needsCode, true);
  });
}
test("logging one device out from Settings also ends its trust", async () => {
  const s = await withTwoStep();
  await s.login(s.trusted);
  const { devices } = await s.me.get("/api/security");
  for (const d of devices.filter((x) => !x.current)) await s.me.del(`/api/devices/${d.id}`);
  assert.equal((await s.login(s.trusted)).needsCode, true);
});

// ---------- putting right what's already saved ----------
test("the upgrade fixes past transfers and names once, and leaves everything else alone", async () => {
  const s = await twoBudgets();
  const [{ id: user }] = s.db.prepare("SELECT id FROM users").all();
  const put = (id, name, amount, method, budget, hash, at, source = "alert") => s.db.prepare("INSERT INTO spending (id, user_id, name, amount, currency, spent_at, method, installments, budget_id, source, has_time, text_hash, created_at) VALUES (?, ?, ?, ?, 'KRW', '2026-12-31T01:43:00', ?, 1, ?, ?, 1, ?, ?)").run(id, user, name, amount, method, budget, source, hash, at);
  put("out", "Dinner", 20000, "account", "main", "t:1", "2026-12-30T16:43:37.819Z");
  put("in", "SIMPSONNAT", 20000, "deposit", s.id, "t:2", "2026-12-30T16:43:37.532Z");
  put("later", "홍길동", 20000, "account", "main", "t:3", "2026-12-30T18:43:37.819Z");
  put("shop", "주 한산디엠씨 구 620", 11000, "account", "main", "x4", "2027-01-01T14:33:30.564Z");
  put("typed", "주 메모 구 620", 1000, "account", "main", null, "2027-01-01T14:33:30.564Z", "typed");
  s.db.prepare("UPDATE app_info SET value = '11'").run();
  const again = await setup(s.db);
  await again.browser().get("/api/me"); // the first visit runs the upgrade
  const rows = Object.fromEntries(s.db.prepare("SELECT id, name, method, other_budget AS o FROM spending").all().map((r) => [r.id, [r.name, r.method, r.o]]));
  assert.deepEqual(rows, { out: ["Dinner", "account", s.id], in: ["SIMPSONNAT", "deposit", "main"], later: ["홍길동", "account", ""], shop: ["한산디엠씨", "account", ""], typed: ["주 메모 구 620", "account", ""] });
});

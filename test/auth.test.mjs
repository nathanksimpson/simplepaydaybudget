// Tries to break in. Every test here is something a real attacker might do.
import test from "node:test";
import assert from "node:assert/strict";
import { codeAt } from "../server/auth.js";
import { fakeD1, newDb } from "./fake-d1.mjs";

let leaked = "";
const asked = [];
globalThis.fetch = async (url) => { asked.push(String(url)); return new Response(leaked); };
const SITE = "https://payday.test";
const PASS = "correct horse 9";

let copy = 0;
async function setup(more = {}) {
  const { default: worker } = await import(`../server/index.js?auth=${(copy += 1)}`); // a fresh server each time
  const db = newDb();
  const env = { DB: fakeD1(db), SESSION_SECRET: "server-secret", ...more };
  // A pretend browser: keeps cookies, has an address, and says which page it's on.
  const browser = (ip = "1.1.1.1", agent = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) Version/26.0 Mobile Safari/604.1") => {
    const jar = new Map();
    const call = async (method, path, body, headers = {}) => {
      const r = await worker.fetch(new Request(SITE + path, { method, body: body && JSON.stringify(body), headers: { origin: SITE, "cf-connecting-ip": ip, "user-agent": agent, cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "), ...headers } }), env);
      for (const c of r.headers.getSetCookie()) { const [, k, v] = c.match(/^([^=]+)=([^;]*)/); if (v) jar.set(k, v); else jar.delete(k); }
      return { status: r.status, headers: r.headers, ...(await r.json()) };
    };
    return { jar, call, post: (path, body, headers) => call("POST", path, body, headers) };
  };
  return { db, env, browser };
}
async function owner(s, email = "me@example.com") {
  const b = s.browser();
  assert.equal((await b.post("/api/register", { email, password: PASS })).status, 201);
  return b;
}
const minutesLater = async (n, run) => { const real = Date.now; Date.now = () => real() + n * 60000; try { return await run(); } finally { Date.now = real; } };
const step = () => Math.floor(Date.now() / 30000);

test("authenticator codes match the published standard", async () => {
  // RFC 6238 test values, last six digits
  const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
  for (const [time, code] of [[59, "287082"], [1111111109, "081804"], [2000000000, "279037"], [20000000000, "353130"]]) assert.equal(await codeAt(secret, Math.floor(time / 30)), code);
});
test("guessing a password locks out, for longer each round", async () => {
  const s = await setup(); await owner(s);
  const thief = s.browser("6.6.6.6");
  const guess = (password = "wrong guess") => thief.post("/api/login", { email: "me@example.com", password });
  for (let i = 0; i < 5; i += 1) assert.equal((await guess()).status, 401);
  const locked = await guess(PASS);
  assert.equal(locked.status, 429); assert.match(locked.error, /Wait 1 minute,/);
  await minutesLater(2, async () => { for (let i = 0; i < 5; i += 1) assert.equal((await guess()).status, 401); assert.match((await guess()).error, /Wait 5 minutes/); });
  assert.equal((await s.browser().post("/api/login", { email: "me@example.com", password: PASS })).status, 200, "the owner, elsewhere, isn't locked out");
  assert.equal((await minutesLater(10, () => guess(PASS))).status, 200);
});
test("fifty guesses at the same moment can't beat the counter", async () => {
  const s = await setup(); await owner(s);
  const thief = s.browser("6.6.6.6");
  const all = await Promise.all(Array.from({ length: 50 }, () => thief.post("/api/login", { email: "me@example.com", password: "nope nope" })));
  assert.equal(all.filter((r) => r.status === 401).length, 5);
});
test("one network can't work through many accounts", async () => {
  const s = await setup(); await owner(s);
  const thief = s.browser("6.6.6.6");
  const seen = [];
  for (let i = 0; i < 22; i += 1) seen.push((await thief.post("/api/login", { email: `a${i}@example.com`, password: "password123" })).status);
  assert.deepEqual(seen.slice(19), [401, 429, 429]);
});
test("wrong email and wrong password look the same", async () => {
  const s = await setup(); await owner(s);
  const a = await s.browser("2.2.2.2").post("/api/login", { email: "me@example.com", password: "nope nope" });
  const b = await s.browser("3.3.3.3").post("/api/login", { email: "nobody@example.com", password: "nope nope" });
  assert.deepEqual([a.status, a.error], [b.status, b.error]);
});
test("the old demo login is off", async () => {
  const s = await setup({ SEED_DEMO_USER: "true" }); await owner(s);
  s.db.prepare("INSERT INTO users (id,email,password_hash,created_at) SELECT 'demo','demo@local.test',password_hash,'x' FROM users").run();
  assert.equal((await s.browser("2.2.2.2").post("/api/login", { email: "demo@local.test", password: PASS })).status, 401);
});
test("other sites, including sibling apps, can't act as you", async () => {
  const s = await setup(); const me = await owner(s);
  for (const origin of ["https://evil.example", "https://taboo.payday.test", "null"]) assert.equal((await me.call("PUT", "/api/budget", {}, { origin })).status, 403, origin);
  assert.equal((await me.call("PUT", "/api/budget", {}, { origin: "", "sec-fetch-site": "same-site" })).status, 403);
  assert.equal((await me.call("PUT", "/api/budget", {})).status, 200);
});
test("the login cookie is locked down, and old logins move over without logging out", async () => {
  const s = await setup(); const me = await owner(s);
  const r = await s.browser("2.2.2.2").post("/api/login", { email: "me@example.com", password: PASS });
  const cookie = r.headers.getSetCookie()[0];
  for (const part of ["__Host-", "HttpOnly", "Secure", "SameSite=Strict", "Path=/"]) assert.ok(cookie.includes(part), part);
  assert.ok(!cookie.includes("Domain"));
  const token = me.jar.get("__Host-payday_session");
  me.jar.clear(); me.jar.set("payday_session", token);
  assert.equal((await me.call("GET", "/api/me")).status, 200);
  assert.deepEqual([...me.jar.keys()], ["__Host-payday_session"]);
});
test("invites: needed, work once, expire, and only the owner makes them", async () => {
  const s = await setup(); const me = await owner(s);
  const join = (email, invite, ip = "5.5.5.5") => { const b = s.browser(ip); return b.post("/api/register", { email, password: PASS, invite }).then((r) => ({ ...r, b })); };
  assert.equal((await join("a@example.com")).status, 403);
  assert.equal((await join("a@example.com", "AAAA-BBBB-CCCC-DDDD")).status, 403);
  const { code } = await me.post("/api/invites");
  const both = await Promise.all([join("a@example.com", code.toLowerCase().replaceAll("-", " ")), join("b@example.com", code, "7.7.7.7")]);
  assert.deepEqual(both.map((r) => r.status).sort(), [201, 403]);
  const friend = both.find((r) => r.status === 201).b;
  assert.equal((await friend.post("/api/invites")).status, 404);
  assert.equal((await friend.call("GET", "/api/security")).invites, null);
  const late = await me.post("/api/invites");
  assert.equal((await minutesLater(15 * 1440, () => join("c@example.com", late.code, "8.8.8.8"))).status, 403);
});
test("two-step: needs a code, each works once, and guesses lock", async () => {
  const s = await setup(); const me = await owner(s);
  assert.equal((await me.post("/api/two-step/start", { password: "nope nope" })).status, 400);
  const { secret } = await me.post("/api/two-step/start", { password: PASS });
  assert.equal((await me.post("/api/two-step/confirm", { code: "000000" })).status, 400);
  const on = await me.post("/api/two-step/confirm", { code: await codeAt(secret, step() - 1) });
  assert.equal(on.status, 200); assert.match(on.recoveryCode, /^(\w{4}-){5}\w{4}$/);
  const stored = s.db.prepare("SELECT totp_secret, recovery_hash FROM users").get();
  assert.ok(!stored.totp_secret.includes(secret) && !stored.recovery_hash.includes(on.recoveryCode));
  const other = s.browser("2.2.2.2");
  const login = (code, b = other) => b.post("/api/login", { email: "me@example.com", password: PASS, code });
  assert.deepEqual([(await login()).needsCode, (await login()).status], [true, 401]);
  assert.equal((await other.call("GET", "/api/me")).status, 401);
  const code = await codeAt(secret, step());
  assert.equal((await login(code)).status, 200);
  assert.equal((await login(code, s.browser("3.3.3.3"))).status, 401, "same code again");
  // Knowing the password mustn't give unlimited tries at the code.
  const thief = s.browser("6.6.6.6");
  const seen = []; for (let i = 0; i < 9; i += 1) { await login(undefined, thief); seen.push((await login("000000", thief)).status); }
  assert.deepEqual(seen, [401, 401, 401, 401, 429, 429, 429, 429, 429], "the reused code above was the first miss");
});
test("recovery code: resets once, turns two-step off, logs everyone out", async () => {
  const s = await setup(); const me = await owner(s);
  const { secret } = await me.post("/api/two-step/start", { password: PASS });
  const { recoveryCode } = await me.post("/api/two-step/confirm", { code: await codeAt(secret, step()) });
  const b = s.browser("4.4.4.4");
  const reset = (recovery, next = "a brand new one", who = b) => who.post("/api/recover", { email: "me@example.com", recovery, next });
  assert.equal((await reset("AAAA-AAAA-AAAA-AAAA-AAAA-AAAA")).status, 401);
  const r = await reset(recoveryCode.toLowerCase());
  assert.equal(r.status, 200); assert.notEqual(r.recoveryCode, recoveryCode); assert.equal(r.user.twoStep, false);
  assert.equal((await me.call("GET", "/api/me")).status, 401);
  assert.equal((await reset(recoveryCode, "another new one")).status, 401);
  assert.equal((await s.browser("9.9.9.9").post("/api/login", { email: "me@example.com", password: "a brand new one" })).status, 200);
});
test("devices: listed, and can be logged out, but never someone else's", async () => {
  const s = await setup({ OPEN_SIGNUPS: "true" }); const me = await owner(s);
  const laptop = s.browser("2.2.2.2", "Mozilla/5.0 (Windows NT 10.0) Chrome/140 Safari/537.36");
  await laptop.post("/api/login", { email: "me@example.com", password: PASS });
  const other = s.browser("3.3.3.3"); await other.post("/api/register", { email: "x@example.com", password: PASS });
  const list = (await me.call("GET", "/api/security")).devices;
  assert.deepEqual(list.map((d) => d.name).sort(), ["Windows, Chrome", "iPhone, Safari"]);
  const target = list.find((d) => !d.current).id;
  await other.call("DELETE", `/api/devices/${target}`);
  assert.equal((await laptop.call("GET", "/api/me")).status, 200);
  await me.call("DELETE", `/api/devices/${target}`);
  assert.equal((await laptop.call("GET", "/api/me")).status, 401);
  assert.equal((await me.call("GET", "/api/me")).status, 200);
  await me.call("DELETE", "/api/devices");
  assert.equal((await other.call("GET", "/api/me")).status, 200, "other people stay logged in");
});
test("leaked passwords are refused, and the password itself is never sent", async () => {
  const s = await setup();
  // SHA-1 of "password123" is CBFDAC6008F9CAB4083784CBD1874F76618D2A97
  leaked = "C6008F9CAB4083784CBD1874F76618D2A97:251682\r\n00000000000000000000000000000000000:0";
  asked.length = 0;
  const r = await s.browser().post("/api/register", { email: "me@example.com", password: "password123" });
  leaked = "";
  assert.equal(r.status, 400); assert.match(r.error, /known leak/);
  assert.deepEqual(asked, ["https://api.pwnedpasswords.com/range/CBFDA"]);
});
test("every answer carries protection headers, and huge requests are refused", async () => {
  const s = await setup(); const me = await owner(s);
  const r = await me.call("GET", "/api/me");
  assert.equal(r.headers.get("x-content-type-options"), "nosniff");
  assert.match(r.headers.get("content-security-policy"), /frame-ancestors 'none'/);
  assert.equal((await me.call("PUT", "/api/budget", {}, { "content-length": "9999999" })).status, 413);
});

async function withFriend(more) {
  const s = await setup(more); const me = await owner(s);
  const { code } = await me.post("/api/invites");
  const friend = s.browser("5.5.5.5");
  await friend.post("/api/register", { email: "friend@example.com", password: PASS, invite: code });
  const id = (await me.call("GET", "/api/people")).people.find((p) => p.email === "friend@example.com").id;
  return { s, me, friend, id };
}
test("people: only the owner, only with their password, never on themselves", async () => {
  const { me, friend, id } = await withFriend();
  const list = await me.call("GET", "/api/people");
  assert.ok(list.release.number >= 13);
  assert.deepEqual(Object.keys(list.people[0]).sort(), ["admin", "email", "id", "joinedAt", "seenAt", "twoStep"], "nothing about money");
  const myId = list.people.find((p) => p.admin).id;
  for (const [m, p] of [["GET", "/api/people"], ["POST", `/api/people/${myId}/reset-link`], ["DELETE", `/api/people/${myId}`]]) {
    assert.equal((await friend.call(m, p, m === "GET" ? undefined : { password: PASS })).status, 404, `${m} ${p}`);
  }
  assert.equal((await me.post(`/api/people/${id}/reset-link`, { password: "nope nope" })).status, 400);
  assert.equal((await me.call("DELETE", `/api/people/${myId}`, { password: PASS })).status, 400);
});
test("reset link: works once, for an hour, and keeps two-step on", async () => {
  const { s, me, friend, id } = await withFriend();
  const { secret } = await friend.post("/api/two-step/start", { password: PASS });
  await friend.post("/api/two-step/confirm", { code: await codeAt(secret, step() - 1) });
  const link = async () => (await me.post(`/api/people/${id}/reset-link`, { password: PASS })).code;
  const visitor = s.browser("7.7.7.7");
  const use = (code, next = "chosen by friend") => visitor.post("/api/reset", { code, next });
  const old = await link();
  const code = await link();
  assert.equal((await use(old)).status, 403, "an older link stops working");
  assert.equal((await use(code, "short")).status, 400);
  const both = await Promise.all([use(code), use(code)]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 403]);
  assert.equal((await friend.call("GET", "/api/me")).status, 401);
  const login = await visitor.post("/api/login", { email: "friend@example.com", password: "chosen by friend" });
  assert.equal(login.needsCode, true);
  const inside = await visitor.post("/api/login", { email: "friend@example.com", password: "chosen by friend", code: await codeAt(secret, step()) });
  assert.equal(inside.user.notice.kind, "password");
  await visitor.call("DELETE", "/api/notice");
  assert.equal((await visitor.call("GET", "/api/me")).user.notice, null);
  const late = await link();
  assert.equal((await minutesLater(61, () => use(late))).status, 403);
});
test("removing someone deletes all of their data and nobody else's", async () => {
  const { s, me, friend, id } = await withFriend();
  for (const b of [me, friend]) {
    await b.call("PUT", "/api/budget", { currentBalance: 5, expenses: [{ name: "x", amount: 1 }], incomes: [{ name: "x", amount: 1 }], previewExpenses: [{ name: "x", amount: 1 }], previewIncomes: [{ name: "x", amount: 1 }] });
    await b.post("/api/budgets", { name: "Two" });
    await b.post("/api/alert-key");
    await b.post("/api/spending", { name: "x", amount: 1, currency: "KRW", spentAt: "2026-12-30T12:00:00", method: "account" });
  }
  assert.equal((await me.call("DELETE", `/api/people/${id}`, { password: PASS })).status, 200);
  const tables = s.db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((t) => t.name);
  for (const t of tables) {
    const columns = s.db.prepare(`PRAGMA table_info(${t})`).all().map((c) => c.name);
    if (!columns.includes("user_id")) continue;
    assert.equal(s.db.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE user_id = ?`).get(id).n, 0, t);
  }
  assert.ok(!JSON.stringify(s.db.prepare("SELECT * FROM invites").all()).includes("friend@"));
  assert.equal((await friend.call("GET", "/api/me")).status, 401);
  assert.equal((await me.call("GET", "/api/budget")).expenses.length, 1);
  assert.equal((await me.call("GET", "/api/spending")).spending.length, 1);
});

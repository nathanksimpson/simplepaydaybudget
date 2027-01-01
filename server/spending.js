// Spending log, phone key, and the address phones send card payment alerts to.
import { parseAlert } from "../public/alerts.js";
import { CARD_LATE_DAYS, addDays, cardIsSet, daysBetween, nextCardDue, parseYMD, ymd } from "../public/calc.js";
import { balanceSetAt, cardDates, checkCardDigits, listBudgets, ownsBudget, startClock } from "./budgets.js";

export const SPENDING_SCHEMA = `
CREATE TABLE IF NOT EXISTS spending (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  amount REAL NOT NULL,
  currency TEXT NOT NULL,
  spent_at TEXT NOT NULL,
  method TEXT NOT NULL DEFAULT 'account',
  installments INTEGER NOT NULL DEFAULT 1,
  source TEXT NOT NULL DEFAULT 'typed',
  has_time INTEGER NOT NULL DEFAULT 1,
  text_hash TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_spending_user_date ON spending(user_id, spent_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_spending_hash ON spending(user_id, text_hash);
CREATE TABLE IF NOT EXISTS alert_keys (
  user_id TEXT PRIMARY KEY,
  key_hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  last_used_at TEXT,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS budget_keys (
  key_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  budget_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_used_at TEXT,
  UNIQUE (user_id, budget_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS unread_alerts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  body TEXT NOT NULL,
  received_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
)
`;

// There used to be one key per account (alert_keys). Now each budget has its own (budget_keys).
// This copies the old ones over, so phones that are already set up keep working.
// It must only run once: running it again would bring back keys people have since replaced.
export const COPY_OLD_KEYS = [
  `INSERT OR IGNORE INTO budget_keys (key_hash, user_id, budget_id, created_at, last_used_at)
   SELECT key_hash, user_id, budget_id, created_at, last_used_at FROM alert_keys`,
  `UPDATE unread_alerts SET budget_id = COALESCE((SELECT k.budget_id FROM alert_keys AS k WHERE k.user_id = unread_alerts.user_id), 'main')`,
];

// Fixes what came in before this version: transfers between someone's own budgets, and clutter in shop names.
// "t:" marks an alert about money moving in or out of an account.
const TWIN = (me, other, method) => `FROM spending AS ${other} WHERE ${other}.user_id = ${me}.user_id AND ${other}.budget_id <> ${me}.budget_id AND ${other}.source = 'alert'
  AND ${other}.method = '${method}' AND ${other}.text_hash LIKE 't:%' AND ${other}.amount = ${me}.amount AND ${other}.currency = ${me}.currency
  AND ABS(julianday(${other}.created_at) - julianday(${me}.created_at)) < 300.0 / 86400`;
export const TIDY_OLD_ALERTS = [
  `UPDATE spending AS a SET other_budget = COALESCE((SELECT b.budget_id ${TWIN("a", "b", "account")} LIMIT 1), '') WHERE a.source = 'alert' AND a.method = 'deposit' AND a.text_hash LIKE 't:%'`,
  `UPDATE spending AS a SET other_budget = (SELECT b.budget_id ${TWIN("a", "b", "deposit")} LIMIT 1), method = 'moved' WHERE a.source = 'alert' AND a.method = 'account' AND a.text_hash LIKE 't:%' AND EXISTS (SELECT 1 ${TWIN("a", "b", "deposit")})`,
  `UPDATE spending SET name = TRIM(SUBSTR(name, 1, LENGTH(name) - 5)) WHERE source = 'alert' AND name GLOB '* 구 [0-9][0-9][0-9]'`,
  `UPDATE spending SET name = TRIM(SUBSTR(name, 3)) WHERE source = 'alert' AND name GLOB '주 ?*'`,
];

const METHODS = ["account", "credit", "bill", "deposit", "cardpay", "moved"];
const LOCAL_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;
const MAX_ALERTS_PER_DAY = 300;

function reply(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

async function hash(value) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Card alerts are always in Korean time, and Workers run in UTC.
function koreaNow() {
  return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 19);
}

function shiftSeconds(local, seconds) {
  return new Date(new Date(`${local}Z`).getTime() + seconds * 1000).toISOString().slice(0, 19);
}

const toRow = (row) => ({
  id: row.id,
  name: row.name,
  amount: row.amount,
  currency: row.currency,
  spentAt: row.spent_at,
  method: row.method,
  installments: row.installments,
  source: row.source,
  category: row.category || "",
  billId: row.bill_id || "",
  covers: JSON.parse(row.covers || "[]"),
  note: row.note || "",
  otherBudget: row.other_budget || "",
});

function cleanSpend(raw, currencies) {
  const amount = Math.round(Number(raw?.amount) * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1e12) return { error: "Enter an amount above 0." };
  if (!LOCAL_TIME.test(String(raw.spentAt))) return { error: "That date doesn't look right." };
  return {
    data: {
      name: String(raw.name ?? "").trim().slice(0, 80),
      amount,
      currency: currencies.includes(raw.currency) ? raw.currency : "KRW",
      spentAt: raw.spentAt,
      method: METHODS.includes(raw.method) ? raw.method : "account",
      installments: Math.min(36, Math.max(1, Math.round(Number(raw.installments)) || 1)),
      category: String(raw.category ?? "").trim().slice(0, 64),
      billId: String(raw.billId ?? "").trim().slice(0, 64),
      covers: Array.isArray(raw.covers) ? raw.covers.filter((id) => typeof id === "string" && id.length <= 64).slice(0, 500) : [],
      note: raw.note == null ? null : String(raw.note).trim().slice(0, 200), // null: sent by a page that doesn't know about notes
    },
  };
}

// The first time someone logs spending, remember "the balance was right just before this".
// COALESCE keeps the time that is already there, if there is one.
async function startBalanceClock(env, userId, budgetId, spentAt, nowLocal) {
  const start = spentAt.slice(0, 10) >= nowLocal.slice(0, 10) ? shiftSeconds(spentAt, -1) : nowLocal;
  await startClock(env, userId, budgetId, start);
}

export async function handleSpending(request, env, user, currencies, budgetId) {
  const url = new URL(request.url);
  const id = url.pathname.slice("/api/spending/".length);

  if (request.method === "GET") {
    // Long enough to cover a 12-month installment.
    const since = shiftSeconds(koreaNow(), -400 * 86400);
    const [rows, setAt, unread, keys, budgets, elsewhere] = await Promise.all([
      env.DB.prepare("SELECT * FROM spending WHERE user_id = ? AND budget_id = ? AND spent_at >= ? ORDER BY spent_at DESC LIMIT 4000").bind(user.id, budgetId, since).all(),
      balanceSetAt(env, user.id, budgetId),
      env.DB.prepare("SELECT id, body, received_at, reason FROM unread_alerts WHERE user_id = ? AND budget_id = ? ORDER BY received_at DESC").bind(user.id, budgetId).all(),
      env.DB.prepare("SELECT created_at, last_used_at, budget_id FROM budget_keys WHERE user_id = ?").bind(user.id).all(),
      listBudgets(env, user.id),
      env.DB.prepare("SELECT budget_id, COUNT(*) AS n FROM unread_alerts WHERE user_id = ? AND budget_id <> ? AND reason = '' GROUP BY budget_id").bind(user.id, budgetId).all(),
    ]);
    const kept = (unread.results ?? []).map((r) => ({ id: r.id, body: r.body, receivedAt: r.received_at, reason: r.reason }));
    return reply({
      spending: (rows.results ?? []).map(toRow),
      balanceSetAt: setAt,
      budgets,
      unread: kept.filter((r) => !r.reason),
      skipped: kept.filter((r) => r.reason),
      elsewhere: (elsewhere.results ?? []).map((r) => ({ budgetId: r.budget_id, count: r.n })), // alerts waiting in your other budgets
      // One per connected budget. The keys themselves are never sent back.
      alertKeys: (keys.results ?? []).map((k) => ({ budgetId: k.budget_id, createdAt: k.created_at, lastUsedAt: k.last_used_at })),
    });
  }

  if (request.method === "DELETE" && id) {
    await env.DB.prepare("DELETE FROM spending WHERE id = ? AND user_id = ?").bind(id, user.id).run();
    return reply({ ok: true });
  }

  const raw = await request.json().catch(() => null);
  const { data, error } = cleanSpend(raw, currencies);
  if (error) return reply({ error }, 400);

  if (request.method === "POST" && !id) {
    const newId = crypto.randomUUID();
    await env.DB.prepare(
      `INSERT INTO spending (id, user_id, name, amount, currency, spent_at, method, installments, category, bill_id, covers, note, budget_id, source, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'typed', ?)`,
    ).bind(newId, user.id, data.name, data.amount, data.currency, data.spentAt, data.method, data.installments, data.category, data.billId, JSON.stringify(data.covers), data.note ?? "", budgetId, new Date().toISOString()).run();
    const now = LOCAL_TIME.test(String(raw.now)) ? raw.now : koreaNow();
    await startBalanceClock(env, user.id, budgetId, data.spentAt, now);
    const setAt = await balanceSetAt(env, user.id, budgetId);
    return reply({ item: { id: newId, source: "typed", ...data }, balanceSetAt: setAt }, 201);
  }
  if (request.method === "PUT" && id) {
    // Sending a different budget moves the purchase there.
    const moveTo = typeof raw.moveTo === "string" && raw.moveTo ? raw.moveTo : budgetId;
    if (!(await ownsBudget(env, user.id, moveTo))) return reply({ error: "That budget was deleted." }, 404);
    const result = await env.DB.prepare(
      "UPDATE spending SET name = ?, amount = ?, currency = ?, spent_at = ?, method = ?, installments = ?, category = ?, bill_id = ?, covers = ?, note = COALESCE(?, note), budget_id = ? WHERE id = ? AND user_id = ?",
    ).bind(data.name, data.amount, data.currency, data.spentAt, data.method, data.installments, data.category, data.billId, JSON.stringify(data.covers), data.note, moveTo, id, user.id).run();
    if (!result.meta.changes) return reply({ error: "That spending was already deleted." }, 404);
    return reply({ ok: true });
  }
  return reply({ error: "Not found." }, 404);
}

export async function handleDismissUnread(env, user, id) {
  await env.DB.prepare("DELETE FROM unread_alerts WHERE id = ? AND user_id = ?").bind(id, user.id).run();
  return reply({ ok: true });
}

// Makes a new phone key for one budget, and leaves the other budgets' keys alone. Only a hash is stored, so the key itself can be shown once and never again.
export async function handleAlertKey(request, env, user, budgetId) {
  if (request.method === "DELETE") {
    await env.DB.prepare("DELETE FROM budget_keys WHERE user_id = ? AND budget_id = ?").bind(user.id, budgetId).run();
    return reply({ ok: true });
  }
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const key = `pay_${[...bytes].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
  await env.DB.prepare(
    `INSERT INTO budget_keys (user_id, key_hash, created_at, budget_id) VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id, budget_id) DO UPDATE SET key_hash = excluded.key_hash, created_at = excluded.created_at, last_used_at = NULL`,
  ).bind(user.id, await hash(key), new Date().toISOString(), budgetId).run();
  return reply({ key }, 201);
}

// Phones post here. They have no login, so the key in the Authorization header says whose alert it is
// and which budget it goes to.
// The key can only add alerts. It can't read or change anything else.
export async function handleAlert(request, env) {
  const key = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!key) return reply({ error: "Missing key." }, 401);
  const keyHash = await hash(key);
  const owner = await env.DB.prepare("SELECT user_id, budget_id FROM budget_keys WHERE key_hash = ?").bind(keyHash).first();
  if (!owner) return reply({ error: "That key isn't valid. Make a new one in Settings." }, 401);
  const userId = owner.user_id;
  const budgetId = (await ownsBudget(env, userId, owner.budget_id)) ? owner.budget_id : "main";

  const body = (await request.text()).slice(0, 8000);
  let text = body;
  try {
    const parsed = JSON.parse(body);
    if (parsed && typeof parsed === "object") text = [parsed.title, parsed.subtitle, parsed.text].filter(Boolean).join("\n");
  } catch {
    // Plain text is fine too.
  }

  const now = koreaNow();
  await env.DB.prepare("UPDATE budget_keys SET last_used_at = ? WHERE key_hash = ?").bind(new Date().toISOString(), keyHash).run();
  const alert = parseAlert(text, now, await checkCardDigits(env, userId, budgetId));
  // Pressing play in Shortcuts sends nothing to read. Say what that proves, and what it doesn't.
  if (alert.reason === "empty") return reply({ result: "connected", message: "Your phone and key work. If this was a real payment, the title and text boxes came through empty." });
  if (alert.type === "ignore") return skip(env, userId, budgetId, text, now, alert.reason);

  if (alert.type === "cardpay") {
    // Only means something once the card's dates are set. Before that, card spending comes off straight away.
    const card = await cardDates(env, userId, budgetId);
    if (!cardIsSet(card)) return skip(env, userId, budgetId, text, now, "card bill");
    const day = parseYMD(alert.spentAt);
    const due = nextCardDue(card, addDays(day, -CARD_LATE_DAYS));
    if (!alert.sure && daysBetween(day, due) > 1) return skip(env, userId, budgetId, text, now, "card bill");
    // You may have marked this payment yourself before the bank's alert arrived.
    const typed = await env.DB.prepare(
      "SELECT id FROM spending WHERE user_id = ? AND budget_id = ? AND source = 'typed' AND method = 'cardpay' AND amount = ? AND currency = ? AND substr(spent_at, 1, 10) BETWEEN ? AND ? LIMIT 1",
    ).bind(userId, budgetId, alert.amount, alert.currency, ymd(addDays(day, -1)), ymd(addDays(day, 1))).first();
    if (typed) return reply({ result: "duplicate" });
  }

  const dayAgo = new Date(Date.now() - 86400 * 1000).toISOString();
  const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM spending WHERE user_id = ? AND source = 'alert' AND created_at > ?").bind(userId, dayAgo).first();
  if (recent.n >= MAX_ALERTS_PER_DAY) return reply({ error: "Too many alerts today." }, 429);

  if (alert.type === "unread") return keepUnread(env, userId, budgetId, text, now);

  if (alert.type === "cancel") {
    // Take off the newest matching purchase from the last 90 days. Only look in another budget if the shop
    // matches too: that's a purchase you moved, not a different bank's payment for the same amount.
    const match = await env.DB.prepare(
      `SELECT id FROM spending WHERE user_id = ? AND source = 'alert' AND method NOT IN ('deposit', 'cardpay') AND text_hash NOT LIKE 't:%' AND amount = ? AND currency = ? AND spent_at >= ?
       AND (budget_id = ? OR (name = ? AND name <> ''))
       ORDER BY (name = ?) DESC, (budget_id = ?) DESC, (method = ?) DESC, spent_at DESC LIMIT 1`,
    ).bind(userId, alert.amount, alert.currency, shiftSeconds(now, -90 * 86400), budgetId, alert.name, alert.name, budgetId, alert.method).first();
    if (!match) return keepUnread(env, userId, budgetId, text, now);
    await env.DB.prepare("DELETE FROM spending WHERE id = ?").bind(match.id).run();
    return reply({ result: "cancelled", amount: alert.amount, name: alert.name });
  }

  // Two phones may report the same purchase with different wording, so compare the facts as well.
  // Only within one budget: another budget's key is usually a different bank.
  if (alert.hasTime) {
    const twin = await env.DB.prepare(
      "SELECT id FROM spending WHERE user_id = ? AND budget_id = ? AND source = 'alert' AND has_time = 1 AND amount = ? AND currency = ? AND spent_at = ? AND (method = 'deposit') = ?",
    ).bind(userId, budgetId, alert.amount, alert.currency, alert.spentAt, alert.type === "deposit" ? 1 : 0).first();
    if (twin) return reply({ result: "duplicate" });
  }
  // A check card payment can also send an account alert (출금). Same amount within three minutes, one of each kind,
  // is one payment. Transfers are marked by a "t:" in front of their text hash.
  if (alert.method === "account" || alert.type === "cardpay") {
    const pair = await env.DB.prepare(
      `SELECT id FROM spending WHERE user_id = ? AND budget_id = ? AND source = 'alert' AND method = 'account' AND amount = ? AND currency = ?
       AND created_at > ? AND (text_hash LIKE 't:%') = ? LIMIT 1`,
    ).bind(userId, budgetId, alert.amount, alert.currency, new Date(Date.now() - 180000).toISOString(), alert.transfer ? 0 : 1).first();
    if (pair) {
      // Keep the card's shop name. It's clearer than the account's.
      if (!alert.transfer) await env.DB.prepare("UPDATE spending SET name = ? WHERE id = ?").bind(alert.name, pair.id).run();
      return reply({ result: "duplicate" });
    }
  }
  // With no time in the message, the same text within the same two minutes counts as a repeat.
  const bucket = alert.hasTime ? "" : Math.floor(Date.now() / 120000);
  const textHash = (alert.transfer ? "t:" : "") + await hash(`${budgetId}|${bucket}|${text.replace(/\s+/g, "")}`);
  const added = await env.DB.prepare(
    `INSERT OR IGNORE INTO spending (id, user_id, name, amount, currency, spent_at, method, installments, budget_id, source, has_time, text_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'alert', ?, ?, ?)`,
  ).bind(crypto.randomUUID(), userId, alert.name, alert.amount, alert.currency, alert.spentAt, alert.method, alert.installments, budgetId, alert.hasTime ? 1 : 0, textHash, new Date().toISOString()).run();
  if (!added.meta.changes) return reply({ result: "duplicate" });
  await startBalanceClock(env, userId, budgetId, alert.spentAt, now);
  if (await pairTransfer(env, userId, budgetId, alert)) return reply({ result: "added", name: alert.name, amount: alert.amount, currency: alert.currency, method: alert.type === "deposit" ? "deposit" : "moved" }, 201);
  return reply({ result: "added", name: alert.name, amount: alert.amount, currency: alert.currency, method: alert.method }, 201);
}

// Money that leaves one of your budgets and lands in another within five minutes is a transfer, not spending.
// Each alert looks after it's been saved, so whichever comes second finds the first, even a split second apart.
async function pairTransfer(env, userId, budgetId, alert) {
  if (!alert.transfer || (alert.type !== "deposit" && alert.method !== "account")) return false;
  const since = new Date(Date.now() - 300000).toISOString();
  const find = (where, method) => env.DB.prepare(
    `SELECT id, budget_id FROM spending WHERE user_id = ? AND budget_id ${where} ? AND source = 'alert' AND method = ? AND text_hash LIKE 't:%'
     AND other_budget = '' AND amount = ? AND currency = ? AND created_at > ? ORDER BY created_at DESC LIMIT 1`,
  ).bind(userId, budgetId, method, alert.amount, alert.currency, since).first();
  const goesIn = alert.type === "deposit";
  const [mine, other] = [await find("=", alert.method), await find("<>", goesIn ? "account" : "deposit")];
  if (!mine || !other) return false;
  const [out, into] = goesIn ? [other, mine] : [mine, other];
  await env.DB.batch([
    env.DB.prepare("UPDATE spending SET method = 'moved', other_budget = ? WHERE id = ?").bind(into.budget_id, out.id),
    env.DB.prepare("UPDATE spending SET other_budget = ? WHERE id = ?").bind(out.budget_id, into.id),
  ]);
  return true;
}

// Keeps a short list of what was skipped, so you can see it and add anything that was wrong.
// Security codes are never kept. Nor is a message with nothing about money in it: it could be private.
async function skip(env, userId, budgetId, text, now, reason) {
  const aboutMoney = /\d\s*원|입금|출금|이체|결제|승인|카드|KRW|USD/.test(text);
  if (reason !== "security" && aboutMoney) await keepUnread(env, userId, budgetId, text, now, reason);
  return reply({ result: "ignored", reason });
}

async function keepUnread(env, userId, budgetId, text, now, reason = "") {
  await env.DB.batch([
    env.DB.prepare("INSERT INTO unread_alerts (id, user_id, budget_id, body, received_at, reason) VALUES (?, ?, ?, ?, ?, ?)").bind(crypto.randomUUID(), userId, budgetId, text.slice(0, 500), now, reason),
    env.DB.prepare(
      `DELETE FROM unread_alerts WHERE user_id = ?1 AND budget_id = ?2 AND (reason = '') = ?3 AND id NOT IN
       (SELECT id FROM unread_alerts WHERE user_id = ?1 AND budget_id = ?2 AND (reason = '') = ?3 ORDER BY received_at DESC LIMIT 20)`,
    ).bind(userId, budgetId, reason === "" ? 1 : 0),
    env.DB.prepare("DELETE FROM unread_alerts WHERE user_id = ? AND reason <> '' AND received_at < ?").bind(userId, shiftSeconds(now, -30 * 86400)),
  ]);
  return reply({ result: "needs a look" }, 202);
}

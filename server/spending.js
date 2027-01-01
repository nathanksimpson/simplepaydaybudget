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

const METHODS = ["account", "credit", "bill", "deposit", "cardpay"];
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
    const [rows, setAt, unread, keys, budgets] = await Promise.all([
      env.DB.prepare("SELECT * FROM spending WHERE user_id = ? AND budget_id = ? AND spent_at >= ? ORDER BY spent_at DESC LIMIT 4000").bind(user.id, budgetId, since).all(),
      balanceSetAt(env, user.id, budgetId),
      env.DB.prepare("SELECT id, body, received_at FROM unread_alerts WHERE user_id = ? AND budget_id = ? ORDER BY received_at DESC").bind(user.id, budgetId).all(),
      env.DB.prepare("SELECT created_at, last_used_at, budget_id FROM budget_keys WHERE user_id = ?").bind(user.id).all(),
      listBudgets(env, user.id),
    ]);
    return reply({
      spending: (rows.results ?? []).map(toRow),
      balanceSetAt: setAt,
      budgets,
      unread: (unread.results ?? []).map((r) => ({ id: r.id, body: r.body, receivedAt: r.received_at })),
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
      `INSERT INTO spending (id, user_id, name, amount, currency, spent_at, method, installments, category, bill_id, covers, budget_id, source, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'typed', ?)`,
    ).bind(newId, user.id, data.name, data.amount, data.currency, data.spentAt, data.method, data.installments, data.category, data.billId, JSON.stringify(data.covers), budgetId, new Date().toISOString()).run();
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
      "UPDATE spending SET name = ?, amount = ?, currency = ?, spent_at = ?, method = ?, installments = ?, category = ?, bill_id = ?, covers = ?, budget_id = ? WHERE id = ? AND user_id = ?",
    ).bind(data.name, data.amount, data.currency, data.spentAt, data.method, data.installments, data.category, data.billId, JSON.stringify(data.covers), moveTo, id, user.id).run();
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
  if (alert.type === "ignore") return reply({ result: "ignored", reason: alert.reason });

  if (alert.type === "cardpay") {
    // Only means something once the card's dates are set. Before that, card spending comes off straight away.
    const card = await cardDates(env, userId, budgetId);
    if (!cardIsSet(card)) return reply({ result: "ignored", reason: "bank" });
    const day = parseYMD(alert.spentAt);
    const due = nextCardDue(card, addDays(day, -CARD_LATE_DAYS));
    if (!alert.sure && daysBetween(day, due) > 1) return reply({ result: "ignored", reason: "bank" });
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
  return reply({ result: "added", name: alert.name, amount: alert.amount, currency: alert.currency, method: alert.method }, 201);
}

async function keepUnread(env, userId, budgetId, text, now) {
  await env.DB.batch([
    env.DB.prepare("INSERT INTO unread_alerts (id, user_id, budget_id, body, received_at) VALUES (?, ?, ?, ?, ?)").bind(crypto.randomUUID(), userId, budgetId, text.slice(0, 500), now),
    env.DB.prepare(
      `DELETE FROM unread_alerts WHERE user_id = ?1 AND budget_id = ?2 AND id NOT IN
       (SELECT id FROM unread_alerts WHERE user_id = ?1 AND budget_id = ?2 ORDER BY received_at DESC LIMIT 20)`,
    ).bind(userId, budgetId),
  ]);
  return reply({ result: "needs a look" }, 202);
}

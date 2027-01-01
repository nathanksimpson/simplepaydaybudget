// More than one budget per account.
// Your first budget ("main") stays in the original tables, untouched. Extra ones are stored whole,
// one row each, in extra_budgets. Everything else in the app only sees a budget id.
export const MAIN = "main";
const MAX_BUDGETS = 10;

export const BUDGETS_SCHEMA = `
CREATE TABLE IF NOT EXISTS extra_budgets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  data TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_extra_budgets_user ON extra_budgets(user_id)
`;

const reply = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
});
const cleanName = (value) => String(value ?? "").trim().slice(0, 40);

export async function listBudgets(env, userId) {
  const [main, extra] = await Promise.all([
    env.DB.prepare("SELECT name FROM budgets WHERE user_id = ?").bind(userId).first(),
    env.DB.prepare("SELECT id, name FROM extra_budgets WHERE user_id = ? ORDER BY created_at").bind(userId).all(),
  ]);
  return [{ id: MAIN, name: main?.name || "My budget" }, ...(extra.results ?? [])];
}

// Every request that names a budget comes through here, so nobody can reach someone else's by guessing an id.
export async function findBudget(request, env, userId) {
  const id = new URL(request.url).searchParams.get("budget") || MAIN;
  return (await ownsBudget(env, userId, id)) ? id : null;
}
export async function ownsBudget(env, userId, id) {
  if (id === MAIN) return true;
  return Boolean(await env.DB.prepare("SELECT 1 AS yes FROM extra_budgets WHERE id = ? AND user_id = ?").bind(id, userId).first());
}

export async function readExtra(env, userId, id) {
  const row = await env.DB.prepare("SELECT data FROM extra_budgets WHERE id = ? AND user_id = ?").bind(id, userId).first();
  return row ? JSON.parse(row.data) : null;
}
// An older copy of the page doesn't say how a bill is paid, so keep what was saved.
export function keepPaidWith(bills, saved) {
  const before = new Map((saved || []).map((b) => [b.id, b.paidWith]));
  for (const bill of bills || []) bill.paidWith ??= before.get(bill.id) || "account";
}
export async function writeExtra(env, userId, id, data) {
  const { balancePaidIds, cardClosingSameMonth, quickButtons, hideRepeats, previewLeftover, cardStatements, ...rest } = data;
  const next = { ...rest };
  if (balancePaidIds != null) next.balancePaidIds = JSON.parse(balancePaidIds);
  if (cardClosingSameMonth != null) next.cardClosingSameMonth = Boolean(cardClosingSameMonth);
  if (cardStatements != null) next.cardStatements = JSON.parse(cardStatements);
  if (quickButtons != null) next.quickButtons = JSON.parse(quickButtons);
  if (hideRepeats != null) next.hideRepeats = Boolean(hideRepeats);
  if (previewLeftover != null) next.previewLeftover = Boolean(previewLeftover);
  // json_patch drops keys set to null, so leave those out to keep whatever was saved before.
  for (const key of Object.keys(next)) if (next[key] === null) delete next[key];
  const saved = (await readExtra(env, userId, id)) || {};
  keepPaidWith(next.expenses, saved.expenses);
  await env.DB.prepare("UPDATE extra_budgets SET data = ?, updated_at = ? WHERE id = ? AND user_id = ?")
    .bind(JSON.stringify({ ...saved, ...next }), new Date().toISOString(), id, userId).run();
}

export async function balanceSetAt(env, userId, id) {
  if (id === MAIN) return (await env.DB.prepare("SELECT balance_set_at AS t FROM budgets WHERE user_id = ?").bind(userId).first())?.t ?? "";
  return (await env.DB.prepare("SELECT json_extract(data, '$.balanceSetAt') AS t FROM extra_budgets WHERE id = ? AND user_id = ?").bind(id, userId).first())?.t ?? "";
}
export async function startClock(env, userId, id, start) {
  if (id === MAIN) {
    await env.DB.prepare("UPDATE budgets SET balance_set_at = COALESCE(balance_set_at, ?) WHERE user_id = ?").bind(start, userId).run();
  } else {
    await env.DB.prepare(
      "UPDATE extra_budgets SET data = json_set(data, '$.balanceSetAt', ?) WHERE id = ? AND user_id = ? AND COALESCE(json_extract(data, '$.balanceSetAt'), '') = ''",
    ).bind(start, id, userId).run();
  }
}
export async function cardDates(env, userId, id) {
  if (id !== MAIN) return (await readExtra(env, userId, id)) || {};
  const row = await env.DB.prepare("SELECT card_payment_day AS d FROM budgets WHERE user_id = ?").bind(userId).first();
  return { cardPaymentDay: row?.d ?? 0 };
}
export async function checkCardDigits(env, userId, id) {
  if (id === MAIN) return (await env.DB.prepare("SELECT check_card_digits AS d FROM budgets WHERE user_id = ?").bind(userId).first())?.d ?? "";
  return String((await readExtra(env, userId, id))?.checkCardDigits ?? "");
}

export async function handleBudgets(request, env, user) {
  const id = new URL(request.url).pathname.slice("/api/budgets/".length);
  if (request.method === "GET") return reply({ budgets: await listBudgets(env, user.id) });

  if (request.method === "DELETE" && id) {
    if (id === MAIN) return reply({ error: "Your first budget can't be deleted. You can clear it in Settings." }, 400);
    if (!(await ownsBudget(env, user.id, id))) return reply({ error: "That budget was already deleted." }, 404);
    await env.DB.batch([
      env.DB.prepare("DELETE FROM spending WHERE user_id = ? AND budget_id = ?").bind(user.id, id),
      // Its phone key goes too, so that bank's alerts don't start landing in another budget.
      env.DB.prepare("DELETE FROM budget_keys WHERE user_id = ? AND budget_id = ?").bind(user.id, id),
      env.DB.prepare("DELETE FROM unread_alerts WHERE user_id = ? AND budget_id = ?").bind(user.id, id),
      env.DB.prepare("DELETE FROM extra_budgets WHERE id = ? AND user_id = ?").bind(id, user.id),
    ]);
    return reply({ ok: true });
  }

  const name = cleanName((await request.json().catch(() => null))?.name);
  if (!name) return reply({ error: "Give the budget a name." }, 400);
  const now = new Date().toISOString();
  if (request.method === "POST" && !id) {
    const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM extra_budgets WHERE user_id = ?").bind(user.id).first();
    if (n + 1 >= MAX_BUDGETS) return reply({ error: `You can have up to ${MAX_BUDGETS} budgets.` }, 400);
    const budget = { id: crypto.randomUUID(), name };
    await env.DB.prepare("INSERT INTO extra_budgets (id, user_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)").bind(budget.id, user.id, name, now, now).run();
    return reply({ budget }, 201);
  }
  if (request.method === "PUT" && id === MAIN) {
    await env.DB.prepare("INSERT INTO budgets (user_id, name, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET name = excluded.name").bind(user.id, name, now).run();
    return reply({ ok: true });
  }
  if (request.method === "PUT" && id) {
    const done = await env.DB.prepare("UPDATE extra_budgets SET name = ?, updated_at = ? WHERE id = ? AND user_id = ?").bind(name, now, id, user.id).run();
    return done.meta.changes ? reply({ ok: true }) : reply({ error: "That budget was deleted." }, 404);
  }
  return reply({ error: "Not found." }, 404);
}

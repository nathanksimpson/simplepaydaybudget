// What the owner of the app can do for other people. Never shows or touches anyone's money.
import { RETIRED_EMAIL, confirmPassword, easyCode, reply, resetHash } from "./auth.js";
import { releaseInfo } from "./release.js";

const HOUR = 3600000;
const now = () => new Date(Date.now()).toISOString();

export async function handlePeople(request, env, user) {
  const url = new URL(request.url);
  if (url.pathname !== "/api/people" && !url.pathname.startsWith("/api/people/")) return null;
  // Everyone else gets the same answer as for an address that doesn't exist.
  if (!user.admin) return reply({ error: "Not found." }, 404);

  if (request.method === "GET" && url.pathname === "/api/people") {
    const { results } = await env.DB.prepare(
      `SELECT u.id, u.email, u.created_at, u.is_admin, u.totp_secret IS NOT NULL AS two_step,
              MAX(COALESCE(s.last_seen_at, s.created_at)) AS seen_at
       FROM users u LEFT JOIN sessions s ON s.user_id = u.id
       WHERE u.email <> ? GROUP BY u.id ORDER BY u.created_at LIMIT 200`,
    ).bind(RETIRED_EMAIL).all();
    return reply({ release: releaseInfo(env), people: results.map((p) => ({ id: p.id, email: p.email, joinedAt: p.created_at, seenAt: p.seen_at, twoStep: Boolean(p.two_step), admin: Boolean(p.is_admin) })) });
  }

  const [id, action = ""] = url.pathname.slice("/api/people/".length).split("/");
  const person = await env.DB.prepare("SELECT id, email, is_admin FROM users WHERE id = ?").bind(id).first();
  if (!person) return reply({ error: "That account no longer exists." }, 404);
  if (person.id === user.id || person.is_admin) return reply({ error: "Use Settings to change your own account." }, 400);
  const body = (await request.json().catch(() => null)) ?? {};
  const wrong = await confirmPassword(env, url, user, body.password);
  if (wrong) return wrong;

  if (request.method === "POST" && action === "reset-link") {
    const code = easyCode(6);
    await env.DB.batch([
      env.DB.prepare("DELETE FROM reset_links WHERE user_id = ? OR expires_at < ?").bind(person.id, now()), // only the newest works
      env.DB.prepare("INSERT INTO reset_links (code_hash, user_id, expires_at) VALUES (?, ?, ?)").bind(await resetHash(env, url, code), person.id, new Date(Date.now() + HOUR).toISOString()),
    ]);
    return reply({ code }, 201);
  }
  if (request.method === "POST" && action === "two-step-off") {
    await env.DB.prepare("UPDATE users SET totp_secret = NULL, totp_pending = NULL, notice = ? WHERE id = ?")
      .bind(JSON.stringify({ kind: "two-step", at: now() }), person.id).run();
    return reply({ ok: true });
  }
  if (request.method === "DELETE" && !action) {
    const mine = ["spending", "unread_alerts", "alert_keys", "budget_keys", "extra_budgets", "incomes", "expenses", "preview_incomes", "preview_expenses", "budgets", "sessions", "trusted_devices", "reset_links"];
    await env.DB.batch([
      ...mine.map((table) => env.DB.prepare(`DELETE FROM ${table} WHERE user_id = ?`).bind(person.id)),
      env.DB.prepare("DELETE FROM invites WHERE used_by = ?").bind(person.email), // don't keep their email around
      env.DB.prepare("DELETE FROM users WHERE id = ? AND is_admin = 0").bind(person.id),
    ]);
    return reply({ ok: true });
  }
  return reply({ error: "Not found." }, 404);
}

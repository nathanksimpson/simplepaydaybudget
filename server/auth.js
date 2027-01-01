// Everything about who you are: passwords, lockouts, two-step codes, recovery codes, devices, invites.

export const AUTH_SCHEMA = `
CREATE TABLE IF NOT EXISTS trusted_devices (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  session_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS login_limits (
  key TEXT PRIMARY KEY,
  fails INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  stamp TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS invites (
  id TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL UNIQUE,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_by TEXT,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS reset_links (
  code_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
)
`;
export const AUTH_COLUMNS = [
  ["users", "is_admin", "INTEGER NOT NULL DEFAULT 0"],
  ["users", "totp_secret", "TEXT"],
  ["users", "totp_pending", "TEXT"],
  ["users", "totp_last_step", "INTEGER NOT NULL DEFAULT 0"],
  ["users", "recovery_hash", "TEXT"],
  ["users", "notice", "TEXT"],
  ["sessions", "device", "TEXT NOT NULL DEFAULT ''"],
  ["sessions", "last_seen_at", "TEXT"],
];

// The old shared demo login. Its password is public, so it can't be used or signed up for any more.
export const RETIRED_EMAIL = "demo@local.test";
const SESSION_DAYS = 30;
const INVITE_DAYS = 14;

const encoder = new TextEncoder();
const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
const unhex = (text) => Uint8Array.from(text.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));
const nowIso = () => new Date(Date.now()).toISOString();
const nowSeconds = () => Math.floor(Date.now() / 1000);

export function reply(data, status = 200, cookies = []) {
  const headers = new Headers({ "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  for (const cookie of cookies) headers.append("set-cookie", cookie);
  return new Response(JSON.stringify(data), { status, headers });
}
const fail = (error, status = 400, extra = {}) => reply({ error, ...extra }, status);

export function serverSecret(env, url) {
  const secret = env.SESSION_SECRET?.trim();
  if (secret) return secret;
  if (["127.0.0.1", "localhost", "0.0.0.0"].includes(url.hostname)) return "local-dev-session-secret-not-for-production";
  throw new Error("SESSION_SECRET is missing");
}
async function sha(value, kind = "SHA-256") {
  return hex(await crypto.subtle.digest(kind, encoder.encode(value)));
}
const secretHash = (env, url, label, value) => sha(`${serverSecret(env, url)}:${label}:${value}`);

// ---------- passwords ----------
async function stretch(password, salt, rounds) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: rounds }, key, 256));
}
export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2:100000:${hex(salt)}:${hex(await stretch(password, salt, 100000))}`;
}
async function passwordMatches(password, stored) {
  const [kind, rounds, salt, expected] = String(stored).split(":");
  if (kind !== "pbkdf2" || !(Number(rounds) > 0) || !expected) return false;
  return sameText(hex(await stretch(password, unhex(salt), Number(rounds))), expected);
}
// Compares every character even after a mismatch, so timing gives nothing away.
function sameText(a, b) {
  if (a.length !== b.length) return false;
  let different = 0;
  for (let i = 0; i < a.length; i += 1) different |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return different === 0;
}
// Asks a public list of leaked passwords. It's sent the first 5 characters of a scrambled copy and
// returns hundreds of possible matches, so it never learns the password.
async function isLeaked(password) {
  try {
    const digest = (await sha(password, "SHA-1")).toUpperCase();
    const response = await fetch(`https://api.pwnedpasswords.com/range/${digest.slice(0, 5)}`, {
      headers: { "Add-Padding": "true" },
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) return false;
    return (await response.text()).split("\n").some((line) => {
      const [rest, times] = line.trim().split(":");
      return rest === digest.slice(5) && Number(times) > 0;
    });
  } catch {
    return false; // the list being down shouldn't stop anyone changing their password
  }
}
async function passwordProblem(password) {
  if (password.length < 8 || password.length > 200) return "Use at least 8 characters for your password.";
  if (await isLeaked(password)) return "That password has appeared in a known leak, so it's easy to guess. Choose a different one.";
  return "";
}

// ---------- lockouts ----------
// Wrong guesses are counted three ways: this person from this network, this network, and this person
// from anywhere. Every full round of misses locks for longer: 1, 5, 15, then 60 minutes.
const RULES = { pair: 5, network: 20, person: 50, code: 5, member: 5 };
async function countTry(env, url, keys) {
  const now = nowSeconds();
  const stamp = crypto.randomUUID();
  const statements = await Promise.all(keys.map(async ([rule, value]) => {
    const each = RULES[rule];
    // One statement both checks and counts, so a burst of guesses at the same moment can't slip through.
    return env.DB.prepare(
      `INSERT INTO login_limits (key, fails, locked_until, updated_at, stamp) VALUES (?1, 1, 0, ?2, ?3)
       ON CONFLICT(key) DO UPDATE SET
         stamp = CASE WHEN locked_until > ?2 THEN stamp ELSE ?3 END,
         locked_until = CASE
           WHEN locked_until > ?2 THEN locked_until
           WHEN updated_at < ?2 - 86400 THEN 0
           WHEN (fails + 1) % ?4 = 0 THEN ?2 + CASE (fails + 1) / ?4 WHEN 1 THEN 60 WHEN 2 THEN 300 WHEN 3 THEN 900 ELSE 3600 END
           ELSE 0 END,
         fails = CASE WHEN locked_until > ?2 THEN fails WHEN updated_at < ?2 - 86400 THEN 1 ELSE fails + 1 END,
         updated_at = CASE WHEN locked_until > ?2 THEN updated_at ELSE ?2 END
       RETURNING locked_until, stamp`,
    ).bind(await secretHash(env, url, rule, value), now, stamp, each);
  }));
  const rows = (await env.DB.batch(statements)).map((r) => r.results[0]);
  const locked = rows.filter((row) => row.stamp !== stamp);
  if (!locked.length) return null;
  const minutes = Math.ceil((Math.max(...locked.map((row) => row.locked_until)) - now) / 60);
  return fail(`Too many tries. Wait ${minutes} minute${minutes === 1 ? "" : "s"}, then try again.`, 429);
}
async function forgetTries(env, url, keys) {
  await env.DB.batch(await Promise.all(keys.map(async ([rule, value]) =>
    env.DB.prepare("DELETE FROM login_limits WHERE key = ?").bind(await secretHash(env, url, rule, value)))));
}
const networkOf = (request) => request.headers.get("cf-connecting-ip") || "local";

// ---------- sessions and devices ----------
// The "__Host-" name is a promise browsers enforce: only this exact site can set or read the cookie,
// not the other apps on nathanksimpson.workers.dev. The old name still works until people log in again.
const cookieName = (url) => (url.protocol === "https:" ? "__Host-payday_session" : "payday_session");
const OLD_COOKIE = "payday_session";
function cookieFor(url, token, days = SESSION_DAYS) {
  return `${cookieName(url)}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${days * 86400}${url.protocol === "https:" ? "; Secure" : ""}`;
}
const dropOldCookie = (url) => (url.protocol === "https:" ? [`${OLD_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Secure`] : []);
const readCookies = (request) => new Map((request.headers.get("cookie") ?? "").split(";").map((part) => {
  const at = part.indexOf("=");
  return [part.slice(0, at).trim(), part.slice(at + 1).trim()];
}));
function readToken(request, url) {
  const jar = readCookies(request);
  return { token: jar.get(cookieName(url)) || jar.get(OLD_COOKIE) || "", old: !jar.get(cookieName(url)) };
}
function deviceName(request) {
  const agent = request.headers.get("user-agent") ?? "";
  const device = /iPhone/.test(agent) ? "iPhone" : /iPad/.test(agent) ? "iPad" : /Android/.test(agent) ? "Android" : /Mac OS X/.test(agent) ? "Mac" : /Windows/.test(agent) ? "Windows" : /Linux/.test(agent) ? "Linux" : "Unknown device";
  const browser = /Edg\//.test(agent) ? "Edge" : /SamsungBrowser/.test(agent) ? "Samsung Internet" : /CriOS|Chrome\//.test(agent) ? "Chrome" : /FxiOS|Firefox\//.test(agent) ? "Firefox" : /Safari\//.test(agent) ? "Safari" : "";
  return browser ? `${device}, ${browser}` : device;
}
// The same scrambling the first version used, so everyone who was logged in stays logged in.
const tokenHash = (env, url, token) => sha(`${serverSecret(env, url)}:${token}`);

// "Don't ask again on this device": a second cookie that stands in for the code, never for the password.
// It belongs to one person and one browser, and stops working after 30 days, or when that device is logged
// out from Settings, or when the password or two-step login changes.
const TRUST_DAYS = 30;
const trustName = (url) => `${url.protocol === "https:" ? "__Host-" : ""}payday_trusted`;
async function isTrusted(request, env, url, userId) {
  const token = readCookies(request).get(trustName(url));
  if (!token || token.length !== 64) return null;
  const tokenKey = await secretHash(env, url, `trust:${userId}`, token);
  return (await env.DB.prepare("SELECT token_hash FROM trusted_devices WHERE token_hash = ? AND user_id = ? AND expires_at > ?").bind(tokenKey, userId, nowIso()).first())?.token_hash ?? null;
}
async function trustDevice(env, url, userId, sessionId) {
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  await env.DB.batch([
    env.DB.prepare("DELETE FROM trusted_devices WHERE expires_at < ?").bind(nowIso()),
    env.DB.prepare("INSERT INTO trusted_devices (token_hash, user_id, session_id, expires_at) VALUES (?, ?, ?, ?)")
      .bind(await secretHash(env, url, `trust:${userId}`, token), userId, sessionId, new Date(Date.now() + TRUST_DAYS * 86400000).toISOString()),
  ]);
  return `${trustName(url)}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${TRUST_DAYS * 86400}${url.protocol === "https:" ? "; Secure" : ""}`;
}
export const forgetTrust = (env, userId) => env.DB.prepare("DELETE FROM trusted_devices WHERE user_id = ?").bind(userId);

async function startSession(request, env, userId, id = crypto.randomUUID()) {
  const url = new URL(request.url);
  const token = `${id}.${hex(crypto.getRandomValues(new Uint8Array(32)))}`;
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(nowIso()),
    env.DB.prepare("INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at, device, last_seen_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(id, userId, await tokenHash(env, url, token), expires, nowIso(), deviceName(request), nowIso()),
  ]);
  return [cookieFor(url, token), ...dropOldCookie(url)];
}
export async function getSessionUser(request, env) {
  const url = new URL(request.url);
  const { token, old } = readToken(request, url);
  if (!token.includes(".")) return null;
  const row = await env.DB.prepare(
    `SELECT s.id AS session_id, s.expires_at, s.last_seen_at, s.device, u.id, u.email, u.is_admin,
            u.totp_secret IS NOT NULL AS two_step, u.recovery_hash IS NOT NULL AS has_recovery, u.notice
     FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?`,
  ).bind(await tokenHash(env, url, token)).first();
  if (!row || row.expires_at <= nowIso() || row.email === RETIRED_EMAIL) return null;
  if (!row.last_seen_at || Date.now() - new Date(row.last_seen_at) > 3600000) {
    await env.DB.prepare("UPDATE sessions SET last_seen_at = ?, device = ? WHERE id = ?").bind(nowIso(), deviceName(request), row.session_id).run();
  }
  return {
    id: row.id, email: row.email, sessionId: row.session_id, admin: Boolean(row.is_admin),
    twoStep: Boolean(row.two_step), hasRecovery: Boolean(row.has_recovery), notice: row.notice ? JSON.parse(row.notice) : null,
    // Moves someone from the old cookie name to the protected one without logging them out.
    renew: old && url.protocol === "https:" ? [cookieFor(url, token), ...dropOldCookie(url)] : [],
  };
}

// ---------- two-step codes (Google Authenticator, Apple Passwords and others) ----------
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function base32(bytes) {
  let bits = "";
  for (const b of bytes) bits += b.toString(2).padStart(8, "0");
  return bits.match(/.{1,5}/g).map((five) => ALPHABET[Number.parseInt(five.padEnd(5, "0"), 2)]).join("");
}
function unbase32(text) {
  const bits = [...text].map((c) => ALPHABET.indexOf(c).toString(2).padStart(5, "0")).join("");
  return Uint8Array.from(bits.match(/.{8}/g) ?? [], (byte) => Number.parseInt(byte, 2));
}
export async function codeAt(secret, step) {
  const key = await crypto.subtle.importKey("raw", unbase32(secret), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const counter = new DataView(new ArrayBuffer(8));
  counter.setUint32(0, Math.floor(step / 2 ** 32));
  counter.setUint32(4, step >>> 0);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, counter.buffer));
  const at = mac[19] & 15;
  const number = ((mac[at] & 127) << 24) | (mac[at + 1] << 16) | (mac[at + 2] << 8) | mac[at + 3];
  return String(number % 1000000).padStart(6, "0");
}
// Allows the code before and after the current one, since phone clocks drift a little.
async function matchingStep(secret, code) {
  const now = Math.floor(Date.now() / 30000);
  for (const step of [now, now - 1, now + 1]) if (sameText(await codeAt(secret, step), code)) return step;
  return 0;
}
// The shared secret is locked with the server's key, so a copy of the database alone can't make codes.
async function vault(env, url) {
  const raw = await crypto.subtle.digest("SHA-256", encoder.encode(`${serverSecret(env, url)}:two-step-vault`));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function lock(env, url, userId, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const box = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: encoder.encode(userId) }, await vault(env, url), encoder.encode(text));
  return `${hex(iv)}.${hex(box)}`;
}
async function unlock(env, url, userId, stored) {
  const [iv, box] = stored.split(".");
  const text = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unhex(iv), additionalData: encoder.encode(userId) }, await vault(env, url), unhex(box));
  return new TextDecoder().decode(text);
}

// ---------- codes people write down ----------
// Leaves out 0, 1, 8, I, L, O and similar, so it can be read off paper.
const EASY = "ABCDEFGHJKMNPQRSTUVWXYZ2345679";
export function easyCode(groups) {
  const pick = () => { // skips values that would make some letters likelier than others
    for (;;) {
      const [n] = crypto.getRandomValues(new Uint8Array(1));
      if (n < Math.floor(256 / EASY.length) * EASY.length) return EASY[n % EASY.length];
    }
  };
  return Array.from({ length: groups }, () => Array.from({ length: 4 }, pick).join("")).join("-");
}
const tidyCode = (value) => String(value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 60);
async function newRecoveryCode(env, url, userId) {
  const code = easyCode(6);
  return { code, statement: env.DB.prepare("UPDATE users SET recovery_hash = ? WHERE id = ?").bind(await secretHash(env, url, `recovery:${userId}`, tidyCode(code)), userId) };
}

// ---------- requests that don't need a login ----------
const cleanEmail = (value) => String(value ?? "").trim().toLowerCase();
const looksLikeEmail = (email) => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const DUMMY = `pbkdf2:100000:${"00".repeat(16)}:${"00".repeat(32)}`;

async function login(request, env, url, body) {
  const email = cleanEmail(body.email);
  const password = String(body.password ?? "");
  if (!looksLikeEmail(email)) return fail("Enter a valid email address.");
  if (!password || password.length > 200) return fail("Email or password is incorrect.", 401);
  const keys = [["pair", `${email}|${networkOf(request)}`], ["network", networkOf(request)], ["person", email]];
  const locked = await countTry(env, url, keys);
  if (locked) return locked;
  const user = await env.DB.prepare("SELECT id, email, password_hash, totp_secret, totp_last_step, is_admin, recovery_hash, notice FROM users WHERE email = ?").bind(email).first();
  // Does the same slow work when the email doesn't exist, so response time can't reveal who has an account.
  const right = await passwordMatches(password, user?.password_hash ?? DUMMY);
  if (!user || !right || email === RETIRED_EMAIL) return fail("Email or password is incorrect.", 401);
  await forgetTries(env, url, keys);

  const sessionId = crypto.randomUUID();
  const extra = [];
  const trusted = user.totp_secret ? await isTrusted(request, env, url, user.id) : null;
  // Keep the link between the trust and the newest login, so logging that device out ends both.
  if (trusted) await env.DB.prepare("UPDATE trusted_devices SET session_id = ? WHERE token_hash = ?").bind(sessionId, trusted).run();
  if (user.totp_secret && !trusted) {
    const code = String(body.code ?? "").replace(/\s/g, "");
    if (!code) return fail("Enter the code from your authenticator app.", 401, { needsCode: true });
    const codeKey = [["code", user.id]];
    const codeLocked = await countTry(env, url, codeKey);
    if (codeLocked) return codeLocked;
    const step = await matchingStep(await unlock(env, url, user.id, user.totp_secret), code);
    // Each code works once, so one seen over your shoulder is already used up.
    const claimed = step ? await env.DB.prepare("UPDATE users SET totp_last_step = ? WHERE id = ? AND totp_last_step < ?").bind(step, user.id, step).run() : null;
    if (!claimed?.meta.changes) return fail("That code didn't work. Wait for the next one and try again.", 401, { needsCode: true });
    await forgetTries(env, url, codeKey);
    if (body.trust === true) extra.push(await trustDevice(env, url, user.id, sessionId));
  }
  return reply({ user: publicUser({ ...user, admin: user.is_admin, twoStep: user.totp_secret, hasRecovery: user.recovery_hash, notice: user.notice && JSON.parse(user.notice) }) }, 200, [...await startSession(request, env, user.id, sessionId), ...extra]);
}
const publicUser = (u) => ({ id: u.id, email: u.email, admin: Boolean(u.admin), twoStep: Boolean(u.twoStep), hasRecovery: Boolean(u.hasRecovery), notice: u.notice ?? null });

async function register(request, env, url, body) {
  const email = cleanEmail(body.email);
  const password = String(body.password ?? "");
  if (!looksLikeEmail(email)) return fail("Enter a valid email address.");
  const first = !(await env.DB.prepare("SELECT 1 AS yes FROM users LIMIT 1").first()); // a brand new, empty app
  const open = first || env.OPEN_SIGNUPS === "true";
  const codeHash = await secretHash(env, url, "invite", tidyCode(body.invite));
  if (!open) {
    const keys = [["network", networkOf(request)]];
    const locked = await countTry(env, url, keys);
    if (locked) return locked;
    const good = await env.DB.prepare("SELECT 1 AS yes FROM invites WHERE code_hash = ? AND used_by IS NULL AND expires_at > ?").bind(codeHash, nowIso()).first();
    if (!good) return fail("That invite code isn't right, or it's been used. Ask for a new one.", 403);
    await forgetTries(env, url, keys);
  }
  const problem = await passwordProblem(password);
  if (problem) return fail(problem);
  if (email === RETIRED_EMAIL || await env.DB.prepare("SELECT 1 AS yes FROM users WHERE email = ?").bind(email).first()) {
    return fail("An account with that email already exists.", 409);
  }
  const id = crypto.randomUUID();
  if (!open) {
    // Claim the invite before making the account, so two people can't both use one code.
    const claim = await env.DB.prepare("UPDATE invites SET used_by = ? WHERE code_hash = ? AND used_by IS NULL").bind(email, codeHash).run();
    if (!claim.meta.changes) return fail("That invite code has just been used. Ask for a new one.", 403);
  }
  await env.DB.prepare("INSERT INTO users (id, email, password_hash, created_at, is_admin) VALUES (?, ?, ?, ?, ?)").bind(id, email, await hashPassword(password), nowIso(), first ? 1 : 0).run();
  return reply({ user: publicUser({ id, email, admin: first }) }, 201, await startSession(request, env, id));
}

// Forgot your password: the recovery code sets a new one. It also turns off two-step login, because
// losing your phone is a common reason to need this.
async function recover(request, env, url, body) {
  const email = cleanEmail(body.email);
  const keys = [["pair", `${email}|${networkOf(request)}`], ["network", networkOf(request)], ["person", email]];
  const locked = await countTry(env, url, keys);
  if (locked) return locked;
  const user = await env.DB.prepare("SELECT id, email, recovery_hash, is_admin FROM users WHERE email = ?").bind(email).first();
  const given = await secretHash(env, url, `recovery:${user?.id}`, tidyCode(body.recovery));
  if (!user?.recovery_hash || email === RETIRED_EMAIL || !sameText(given, user.recovery_hash)) return fail("That email and recovery code don't match.", 401);
  const problem = await passwordProblem(String(body.next ?? ""));
  if (problem) return fail(problem);
  const fresh = await newRecoveryCode(env, url, user.id);
  // Only goes through while the old code is still the saved one, so it can't be used twice at once.
  const done = await env.DB.prepare("UPDATE users SET password_hash = ?, totp_secret = NULL, totp_pending = NULL, recovery_hash = NULL WHERE id = ? AND recovery_hash = ?")
    .bind(await hashPassword(String(body.next)), user.id, user.recovery_hash).run();
  if (!done.meta.changes) return fail("That recovery code has already been used.", 401);
  await env.DB.batch([fresh.statement, env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(user.id), forgetTrust(env, user.id)]);
  await forgetTries(env, url, [...keys, ["code", user.id]]);
  return reply({ user: publicUser({ ...user, admin: user.is_admin, hasRecovery: true }), recoveryCode: fresh.code }, 200, await startSession(request, env, user.id));
}

// A link from the owner of the app. It only sets a new password: two-step login stays on, so a link that
// falls into the wrong hands isn't enough by itself.
export const resetHash = (env, url, code) => secretHash(env, url, "reset", tidyCode(code));
async function useResetLink(request, env, url, body) {
  const keys = [["network", networkOf(request)]];
  const locked = await countTry(env, url, keys);
  if (locked) return locked;
  const codeHash = await resetHash(env, url, body.code);
  const good = await env.DB.prepare("SELECT 1 AS yes FROM reset_links WHERE code_hash = ? AND expires_at > ?").bind(codeHash, nowIso()).first();
  if (!good) return fail("This link has expired or been used. Ask for a new one.", 403);
  await forgetTries(env, url, keys);
  const problem = await passwordProblem(String(body.next ?? ""));
  if (problem) return fail(problem); // the link still works for another try
  const link = await env.DB.prepare("DELETE FROM reset_links WHERE code_hash = ? RETURNING user_id").bind(codeHash).first();
  if (!link) return fail("This link has expired or been used. Ask for a new one.", 403);
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET password_hash = ?, notice = ? WHERE id = ?").bind(await hashPassword(String(body.next)), JSON.stringify({ kind: "password", at: nowIso() }), link.user_id),
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(link.user_id),
    forgetTrust(env, link.user_id),
  ]);
  return reply({ ok: true });
}

async function logout(request, env, url) {
  const { token } = readToken(request, url);
  if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await tokenHash(env, url, token)).run();
  return reply({ ok: true }, 200, [cookieFor(url, "", 0), ...dropOldCookie(url)]);
}

const readBody = async (request) => { const b = await request.json().catch(() => null); return b && typeof b === "object" ? b : {}; };

export async function handlePublicAuth(request, env) {
  if (request.method !== "POST") return null;
  const url = new URL(request.url);
  if (url.pathname === "/api/logout") return logout(request, env, url);
  const action = { "/api/login": login, "/api/register": register, "/api/recover": recover, "/api/reset": useResetLink }[url.pathname];
  return action ? action(request, env, url, await readBody(request)) : null;
}

// ---------- requests from someone logged in ----------
// Anything that changes how you log in asks for the password again, in case someone picks up an unlocked phone.
export async function confirmPassword(env, url, user, password) {
  const keys = [["member", user.id]];
  const locked = await countTry(env, url, keys);
  if (locked) return locked;
  const row = await env.DB.prepare("SELECT password_hash FROM users WHERE id = ?").bind(user.id).first();
  if (!row || !(await passwordMatches(String(password ?? ""), row.password_hash))) return fail("That isn't your current password.");
  await forgetTries(env, url, keys);
  return null;
}

export async function handleAccount(request, env, user) {
  const url = new URL(request.url);
  const path = url.pathname;
  const is = (method, wanted) => request.method === method && path === wanted;

  if (is("GET", "/api/me")) return reply({ user: publicUser(user) }, 200, user.renew);

  if (is("DELETE", "/api/notice")) {
    await env.DB.prepare("UPDATE users SET notice = NULL WHERE id = ?").bind(user.id).run();
    return reply({ ok: true });
  }
  if (is("GET", "/api/security")) {
    const [sessions, invites] = await env.DB.batch([
      env.DB.prepare("SELECT id, device, created_at, last_seen_at FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY COALESCE(last_seen_at, created_at) DESC LIMIT 50").bind(user.id, nowIso()),
      env.DB.prepare("SELECT id, created_at, expires_at, used_by FROM invites WHERE created_by = ? AND (used_by IS NOT NULL OR expires_at > ?) ORDER BY created_at DESC LIMIT 30").bind(user.id, nowIso()),
    ]);
    return reply({
      user: publicUser(user),
      devices: sessions.results.map((s) => ({ id: s.id, name: s.device || "Unknown device", seenAt: s.last_seen_at || s.created_at, current: s.id === user.sessionId })),
      invites: user.admin ? invites.results.map((i) => ({ id: i.id, createdAt: i.created_at, expiresAt: i.expires_at, usedBy: i.used_by })) : null,
    });
  }
  if (request.method === "DELETE" && path.startsWith("/api/devices")) {
    const id = path.slice("/api/devices/".length);
    // A device you log out here has to give a code again, even if it was trusted.
    await env.DB.batch(id
      ? [env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND id = ?").bind(user.id, id), env.DB.prepare("DELETE FROM trusted_devices WHERE user_id = ? AND session_id = ?").bind(user.id, id)]
      : [env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND id <> ?").bind(user.id, user.sessionId), env.DB.prepare("DELETE FROM trusted_devices WHERE user_id = ? AND session_id <> ?").bind(user.id, user.sessionId)]);
    return reply({ ok: true });
  }

  if (is("POST", "/api/password")) {
    const body = await readBody(request);
    const wrong = await confirmPassword(env, url, user, body.current);
    if (wrong) return wrong;
    const problem = await passwordProblem(String(body.next ?? ""));
    if (problem) return fail(problem);
    await env.DB.batch([
      env.DB.prepare("UPDATE users SET password_hash = ? WHERE id = ?").bind(await hashPassword(String(body.next)), user.id),
      env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND id <> ?").bind(user.id, user.sessionId),
      forgetTrust(env, user.id),
    ]);
    return reply({ ok: true });
  }

  if (is("POST", "/api/recovery-code")) {
    const wrong = await confirmPassword(env, url, user, (await readBody(request)).password);
    if (wrong) return wrong;
    const fresh = await newRecoveryCode(env, url, user.id);
    await fresh.statement.run();
    return reply({ recoveryCode: fresh.code }, 201);
  }

  if (is("POST", "/api/two-step/start")) {
    const wrong = await confirmPassword(env, url, user, (await readBody(request)).password);
    if (wrong) return wrong;
    if (user.twoStep) return fail("Two-step login is already on.", 409);
    const secret = base32(crypto.getRandomValues(new Uint8Array(20)));
    await env.DB.prepare("UPDATE users SET totp_pending = ? WHERE id = ?").bind(await lock(env, url, user.id, secret), user.id).run();
    const link = `otpauth://totp/${encodeURIComponent(`Payday:${user.email}`)}?secret=${secret}&issuer=Payday&algorithm=SHA1&digits=6&period=30`;
    return reply({ secret, link });
  }
  if (is("POST", "/api/two-step/confirm")) {
    const row = await env.DB.prepare("SELECT totp_pending, recovery_hash FROM users WHERE id = ?").bind(user.id).first();
    if (!row?.totp_pending) return fail("Start again: this setup has expired.", 409);
    const keys = [["code", user.id]];
    const locked = await countTry(env, url, keys);
    if (locked) return locked;
    const step = await matchingStep(await unlock(env, url, user.id, row.totp_pending), String((await readBody(request)).code ?? "").replace(/\s/g, ""));
    if (!step) return fail("That code didn't work. Check that your phone's clock is set automatically, then try the next code.");
    await forgetTries(env, url, keys);
    const fresh = row.recovery_hash ? null : await newRecoveryCode(env, url, user.id);
    await env.DB.batch([
      env.DB.prepare("UPDATE users SET totp_secret = totp_pending, totp_pending = NULL, totp_last_step = ? WHERE id = ?").bind(step, user.id),
      ...(fresh ? [fresh.statement] : []),
      forgetTrust(env, user.id),
    ]);
    return reply({ ok: true, recoveryCode: fresh?.code ?? null });
  }
  if (is("POST", "/api/two-step/off")) {
    const wrong = await confirmPassword(env, url, user, (await readBody(request)).password);
    if (wrong) return wrong;
    await env.DB.batch([env.DB.prepare("UPDATE users SET totp_secret = NULL, totp_pending = NULL WHERE id = ?").bind(user.id), forgetTrust(env, user.id)]);
    return reply({ ok: true });
  }

  if (path === "/api/invites" || path.startsWith("/api/invites/")) {
    if (!user.admin) return fail("Not found.", 404);
    if (is("POST", "/api/invites")) {
      const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM invites WHERE created_by = ? AND used_by IS NULL AND expires_at > ?").bind(user.id, nowIso()).first();
      if (n >= 10) return fail("You have 10 unused invites. Cancel one first.");
      const code = easyCode(4);
      await env.DB.prepare("INSERT INTO invites (id, code_hash, created_by, created_at, expires_at) VALUES (?, ?, ?, ?, ?)")
        .bind(crypto.randomUUID(), await secretHash(env, url, "invite", tidyCode(code)), user.id, nowIso(), new Date(Date.now() + INVITE_DAYS * 86400000).toISOString()).run();
      return reply({ code }, 201);
    }
    if (request.method === "DELETE") {
      await env.DB.prepare("DELETE FROM invites WHERE id = ? AND created_by = ? AND used_by IS NULL").bind(path.slice("/api/invites/".length), user.id).run();
      return reply({ ok: true });
    }
  }
  return null;
}

// ---------- every request ----------
// Changes must come from Payday's own page. Browsers always say where a request came from, and a page can't fake it.
export function fromAnotherSite(request) {
  if (["GET", "HEAD"].includes(request.method)) return false;
  const origin = request.headers.get("origin");
  if (origin) return origin !== new URL(request.url).origin;
  const site = request.headers.get("sec-fetch-site");
  return Boolean(site && site !== "same-origin");
}
export function withProtection(response) {
  const safe = new Response(response.body, response);
  safe.headers.set("x-content-type-options", "nosniff");
  safe.headers.set("content-security-policy", "default-src 'none'; frame-ancestors 'none'");
  safe.headers.set("referrer-policy", "no-referrer");
  safe.headers.set("strict-transport-security", "max-age=31536000");
  return safe;
}

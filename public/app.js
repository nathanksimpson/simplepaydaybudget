// Screens and clicks. The maths lives in calc.js and the saved-data rules in data.js.
import * as calc from "./calc.js";
import { CURRENCIES, SWATCHES, categories, category, cleanBudget, customKey, freshColor, newId, payOf, syncPayday, orderKey, readBackup, sampleData } from "./data.js";
import { makeSortable } from "./sortable.js";
import { parseAlert } from "./alerts.js";
import { makeSorter, monthSummary, repeats } from "./sorting.js";
import { matchBills, matchIncomes } from "./matching.js";
import qrcode from "./qrcode.js";

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

let budgets = [{ id: "main", name: "My budget" }]; // every budget on the account
let budgetId = remembered("paydayBudget") || "main"; // the one on screen
let budget = cleanBudget({});
let spending = [];
let unread = [];
let skipped = []; // alerts Payday ignored, newest first
let elsewhere = []; // alerts waiting in your other budgets
let alertKeys = []; // one for each budget with a phone connected
let fresh = null; // a new key and its budget. Shown once, right after it's made
const keyFor = (id) => alertKeys.find((k) => k.budgetId === id);
let rates = null;
let ratesFailed = false;
let screen = "today";
let email = "";
let release = null; // the app's own release number and date. Only the owner is sent it
let me = {}; // what this account has switched on: twoStep, hasRecovery, admin
let security = null; // devices and invites, loaded when Settings opens
let people = null; // everyone with an account, only for the owner of the app
let demo = null;
let authMode = "login";
let method = remembered("paydayMethod") || "account";
let newest = "";
let month = ""; // the month shown on the Spending screen, like "2026-12"
const openCategories = new Set();

// ---------- small helpers ----------
function remembered(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function remember(key, value) {
  try { localStorage.setItem(key, value); } catch { /* private browsing: fine, it just won't stick */ }
}
// Anything a person typed must go through this before it's put in the page, or it could run as code.
const esc = (v) => String(v ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const today = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
const nowText = () => { const n = new Date(); return `${calc.ymd(n)}T${n.toTimeString().slice(0, 8)}`; };
const noCents = (currency) => ["KRW", "JPY", "CLP"].includes(currency);
function cash(value, currency = budget.displayCurrency) {
  const digits = noCents(currency) ? 0 : 2;
  const v = noCents(currency) ? Math.round(value) : value;
  return (v === 0 ? 0 : v).toLocaleString("en-US", { style: "currency", currency, currencyDisplay: "narrowSymbol", minimumFractionDigits: digits, maximumFractionDigits: digits });
}
const amountOf = (value) => Math.max(0, Number(String(value ?? "").replace(/[^\d.]/g, "")) || 0);
const grouped = (n) => (n ? Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 }) : "");
const dateLabel = (d) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
function dayLabel(d) {
  const gap = calc.daysBetween(today(), d);
  if (gap === 0) return "Today";
  if (gap === -1) return "Yesterday";
  if (gap === 1) return "Tomorrow";
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const REPEATS = [["monthly", "Every month"], ["biweekly", "Every 2 weeks"], ["weekly", "Every week"], ["none", "Just once"]];
const repeatLabel = (v) => REPEATS.find(([id]) => id === v)?.[1] || "Just once";
const options = (pairs, selected) => pairs.map(([v, label]) => `<option value="${esc(v)}"${String(v) === String(selected) ? " selected" : ""}>${esc(label)}</option>`).join("");
const catOptions = (type, selected) => options(categories(budget, type).map((c) => [c.id, c.name]), selected);
const HANDLE = `<button type="button" class="drag-handle" aria-label="Drag to reorder"><svg viewBox="0 0 16 20" aria-hidden="true"><circle cx="5" cy="4" r="1.7"/><circle cx="11" cy="4" r="1.7"/><circle cx="5" cy="10" r="1.7"/><circle cx="11" cy="10" r="1.7"/><circle cx="5" cy="16" r="1.7"/><circle cx="11" cy="16" r="1.7"/></svg></button>`;

function field(label, control, hint = "") {
  return `<label class="field"><span>${label}</span>${control}${hint ? `<small>${hint}</small>` : ""}</label>`;
}
const moneyInput = (name, value, extra = "") => `<input name="${name}" data-money inputmode="decimal" placeholder="0" value="${grouped(value)}" ${extra} />`;
const currencySelect = (name, value) => `<select name="${name}" aria-label="Currency">${options(CURRENCIES.map(([c]) => [c, c]), value)}</select>`;

// ---------- talking to the server ----------
// Budget and spending requests say which budget they're about.
const at = (path, id = budgetId) => (id === "main" ? path : `${path}?budget=${encodeURIComponent(id)}`);
async function api(path, method = "GET", body) {
  if (demo) return demoApi(path, method, body);
  const send = () => fetch(path, {
    method,
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  // Loading and logging in are safe to repeat, so a brief server or signal hiccup gets one more try.
  const repeatable = method === "GET" || path === "/api/login";
  let response = await send().catch((error) => { if (!repeatable) throw error; });
  if (repeatable && (!response || response.status >= 500)) {
    await new Promise((done) => setTimeout(done, 800));
    response = await send();
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || "Couldn't reach Payday. Check your connection."), { status: response.status, needsCode: data.needsCode });
  return data;
}
// The sample budget lives only in this tab, so visitors never see each other's changes.
function demoApi(fullPath, method, body) {
  const path = fullPath.split("?")[0];
  if (path === "/api/budgets" && method === "POST") {
    const made = { id: newId(), name: body.name };
    demo[made.id] = { budget: cleanBudget({}), spending: [] };
    budgets = [...budgets, made];
    return { budget: made };
  }
  if (path === "/api/budget" && method === "PUT") { demo[new URLSearchParams(fullPath.split("?")[1]).get("budget") || "main"].budget = cleanBudget(body); return { ok: true }; }
  if (body?.moveTo && body.moveTo !== budgetId) demo[body.moveTo].spending = [body, ...demo[body.moveTo].spending].sort((a, b) => b.spentAt.localeCompare(a.spentAt));
  if (path === "/api/spending" && method === "POST") return { item: { ...body, id: newId(), source: "typed" }, balanceSetAt: budget.balanceSetAt };
  if (path === "/api/security" || path === "/api/recovery-code" || path.startsWith("/api/two-step")) throw new Error("Create an account to use this.");
  if (path === "/api/alert-key") throw new Error("Create an account to connect a phone.");
  return { ok: true };
}

let saveTimer = 0;
let saving = false;
let dirty = false;
function save() {
  syncPayday(budget); // pay may have changed, and payday follows it
  render();
  if (demo) return;
  dirty = true;
  status("Saving…");
  clearTimeout(saveTimer);
  saveTimer = setTimeout(sendSave, 500);
}
async function sendSave() {
  // One save at a time, so an older one can't land last and undo a newer one.
  if (saving) return;
  saving = true;
  dirty = false;
  try {
    await api(at("/api/budget"), "PUT", budget);
    status(dirty ? "Saving…" : "Saved");
    showError("");
  } catch (error) {
    dirty = true;
    $("#save-status").innerHTML = `Not saved. <button class="link" data-act="retry-save">Try again</button>`;
    showError(error.message);
    saving = false;
    return;
  }
  saving = false;
  if (dirty) sendSave();
}
const status = (message) => { $("#save-status").textContent = message; };
function showError(message) {
  $("#app-error").hidden = !message;
  $("#app-error").textContent = message;
}
// Leaving the page mid-save: keepalive lets the request finish after the tab closes.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    if (!dirty || demo) return;
    clearTimeout(saveTimer);
    dirty = false;
    fetch(at("/api/budget"), { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(budget), keepalive: true }).catch(() => { dirty = true; });
  } else if (!$("#app").hidden && !demo && !dirty && !saving && !$("#sheet").open && !isTyping()) {
    load().catch(() => {}); // pick up card alerts and changes from other devices
  }
});
const isTyping = () => document.activeElement?.matches?.("input, textarea, select");

async function load() {
  const id = budgetId;
  let b, s;
  try {
    [b, s] = await Promise.all([api(at("/api/budget", id)), api(at("/api/spending", id))]);
  } catch (error) {
    if (error.status !== 404 || id === "main") throw error;
    budgetId = "main"; // deleted on another device: fall back to the first one
    remember("paydayBudget", budgetId);
    return load();
  }
  if (id !== budgetId) return; // switched while this was loading, so it's out of date
  budgets = s.budgets;
  budget = cleanBudget({ ...b, balanceSetAt: s.balanceSetAt || b.balanceSetAt });
  spending = s.spending;
  unread = s.unread;
  skipped = s.skipped;
  elsewhere = s.elsewhere;
  alertKeys = s.alertKeys;
  render();
}
// Opens another budget. Anything unsaved in this one is sent first.
async function openBudget(id) {
  if (id === budgetId) return true;
  const from = budgetId;
  if (demo) {
    demo[from] = { budget, spending };
    ({ budget, spending } = demo[id]);
  } else {
    clearTimeout(saveTimer);
    while (saving) await new Promise((done) => setTimeout(done, 50));
    if (dirty) await sendSave();
    if (dirty) { toast("Your last change hasn't saved yet. Check your connection and try again."); return false; }
  }
  budgetId = id;
  month = "";
  openCategories.clear();
  if (demo) { render(); return true; }
  try {
    await load();
    remember("paydayBudget", budgetId);
    status("");
    return true;
  } catch (error) {
    budgetId = from;
    showError(error.message);
    return false;
  }
}
async function loadRates() {
  try {
    rates = (await (await fetch("/api/rates")).json()).rates || null;
    ratesFailed = !rates;
  } catch {
    ratesFailed = true;
  }
  render();
}

// ---------- toast ----------
let toastTimer = 0;
function toast(message, undo) {
  const box = $("#toast");
  box.innerHTML = `<span>${esc(message)}</span>${undo ? `<button class="link">Undo</button>` : ""}`;
  box.hidden = false;
  if (undo) $("button", box).onclick = () => { box.hidden = true; undo(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { box.hidden = true; }, undo ? 7000 : 3500);
}

// Your purchases with the ones that pay a listed bill marked, so nothing is counted twice.
let counted = [];
let askBills = [];
let askIncomes = [];
function match() {
  ({ list: counted, ask: askBills } = matchBills(spending, budget.expenses, calc.paydays(budget, today()).next, false, calc.cardIsSet(budget) ? (amount, from, to) => calc.makeConvert(rates, to)(amount, from) : null));
  ({ list: counted, ask: askIncomes } = matchIncomes(counted, budget.incomes));
}

// ---------- drawing ----------
// Redrawing replaces the boxes on screen, so remember which one was in use and go back to it.
function focusKey() {
  const el = document.activeElement;
  if (!el || el.closest("#sheet")) return "";
  if (el.id) return `#${CSS.escape(el.id)}`;
  if (el.dataset.override) return `[data-override="${CSS.escape(el.dataset.override)}"]`;
  const form = el.closest("[data-form]");
  return form && el.name ? `[data-form="${form.dataset.form}"] [name="${el.name}"]` : "";
}
function render() {
  const key = focusKey();
  draw();
  if (key && document.activeElement === document.body) $(key)?.focus({ preventScroll: true });
}
function draw() {
  match();
  $$("[data-screen]").forEach((b) => (b.dataset.screen === (screen === "setup" ? "settings" : screen) ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current")));
  renderBell();
  for (const name of ["today", "spending", "bills", "next", "settings", "setup"]) $(`#screen-${name}`).hidden = name !== screen;
  $("#demo-note").hidden = !demo;
  $("#budget-switch span").textContent = budgets.find((b) => b.id === budgetId)?.name || "My budget";
  ({ today: renderToday, spending: renderSpending, bills: renderBills, next: renderNext, settings: renderSettings, setup: renderSetup })[screen]();
}
// ---------- the bell ----------
// Everything that could use your attention, worked out fresh from your budget. Each one opens the right place.
function notices() {
  if (!budget) return [];
  const list = [];
  const r = calc.calculate(budget, counted, rates, today());
  const day = calc.ymd(today());
  const soon = (d) => { const n = calc.daysBetween(today(), d); return n <= 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`; };
  const add = (id, title, about, run) => list.push({ id, title, about, run });
  const look = () => { go("today"); $("#unread").scrollIntoView({ block: "start" }); scrollBy(0, -90); };
  for (const { item, bill } of askIncomes) add(`ask:${item.id}`, `Is this your ${bill.name || "income"}?`, `${cash(item.amount, item.currency)} from ${item.name}`, look);
  for (const { item, bill } of askBills) add(`ask:${item.id}`, `Is this your ${bill.name || "listed"} bill?`, `${item.name || "A purchase"}, ${cash(item.amount, item.currency)}`, look);
  if (unread.length) add(`unread:${unread[0].id}`, `${plural(unread.length, "alert")} Payday couldn't read`, "Add it by hand, or dismiss it", look);
  for (const e of elsewhere) if (budgetName(e.budgetId)) add(`else:${e.budgetId}:${e.count}`, `${plural(e.count, "alert")} waiting in ${budgetName(e.budgetId)}`, "Opens that budget", async () => { if (await openBudget(e.budgetId)) look(); });
  if (skipped.length) add(`skip:${skipped[0].id}`, `${plural(skipped.length, "alert")} skipped`, "See if Payday got any of them wrong", showSkipped);
  if (r.payday && r.balanceIsOld) add(`payday:${calc.ymd(r.lastPayday)}`, "You've been paid", "Type in your balance to start the new pay period", () => go("today"));
  else if (r.newPay) add(`payday:${calc.ymd(r.newPay.day)}`, "Your pay is in", `${cash(r.newPay.amount)} counted. Check your balance`, () => go("today"));
  else if (r.payday) {
    if (r.days <= 1) add(`paysoon:${calc.ymd(r.payday)}`, `Payday is ${soon(r.payday)}`, "", () => go("today"));
    if (r.free < 0) add(`short:${day}`, "Not enough to reach payday", `${cash(-r.free)} short once your bills are paid`, () => go("today"));
    else if (r.leftToday < 0) add(`over:${day}`, `Over today's amount by ${cash(-r.leftToday)}`, "The days until payday are a little smaller", () => go("today"));
    else if (r.spentToday > 0 && r.leftToday < r.perDay * 0.2) add(`low:${day}`, `${cash(r.leftToday)} left for today`, `Out of ${cash(r.perDay)}`, () => go("today"));
  }
  for (const b of r.cardBills) {
    const n = calc.daysBetween(today(), b.due);
    if (n < 0 || b.settled || b.amount <= 0) continue;
    if (n <= 3) add(`carddue:${b.key}`, `Card bill due ${soon(b.due)}`, `${cash(b.remaining)} to pay`, () => openCardBill(b.key));
    else if (b.closes < today() && !cardFinal(b)) add(`cardclosed:${b.key}`, "Your card bill has closed", `Check ${cash(b.remaining)} against your statement`, () => openCardBill(b.key));
  }
  for (const e of r.upcoming) {
    if (e.kind === "bill" && calc.daysBetween(today(), e.day) <= 3) add(`bill:${e.id}:${calc.ymd(e.day)}`, `${e.name || "A bill"} is due ${soon(e.day)}`, cash(e.amount), () => editItem("expenses", e.id));
  }
  return list;
}
// What you've already seen is remembered on this device, so the number only counts new things.
const seenKey = () => `paydaySeen:${budgetId}`;
const seenNotices = () => { try { return new Set(JSON.parse(remembered(seenKey())) || []); } catch { return new Set(); } };
function renderBell() {
  const seen = seenNotices();
  const fresh = notices().filter((n) => !seen.has(n.id)).length;
  const bell = $("#bell");
  bell.setAttribute("aria-label", fresh ? `Notifications, ${fresh} new` : "Notifications");
  $("b", bell).textContent = fresh > 9 ? "9+" : fresh || "";
  $("b", bell).hidden = !fresh;
}
function bellMenu(open = $("#bell-menu").hidden, focus = false) {
  const menu = $("#bell-menu");
  const bell = $("#bell");
  if (!open) return closeMenu(bell, menu, focus);
  const list = notices();
  const seen = seenNotices();
  menu.innerHTML = `<h2>Notifications</h2>${list.length ? `<div class="menu-list">${list.map((n, i) => `<button type="button" role="menuitem" data-notice="${i}"><span><span class="menu-title">${esc(n.title)}${seen.has(n.id) ? "" : ` <span class="new-tag">New</span>`}</span>${n.about ? `<span class="soft">${esc(n.about)}</span>` : ""}</span>${GO}</button>`).join("")}</div>` : `<p class="empty">Nothing needs you right now.</p>`}`;
  menu.hidden = false;
  bell.setAttribute("aria-expanded", "true");
  $$("[data-notice]", menu).forEach((b) => { b.onclick = () => list[Number(b.dataset.notice)].run(); }); // the tap also closes the menu
  remember(seenKey(), JSON.stringify(list.map((n) => n.id)));
  renderBell();
  if (focus) $("button", menu)?.focus();
}
const GO = `<svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>`;

function go(next) {
  screen = next;
  if (next === "settings") loadSecurity();
  render();
  scrollTo(0, 0);
}

function strip(result) {
  const byDay = new Map();
  let tallest = 1;
  for (const e of result.upcoming) {
    const key = calc.ymd(e.day);
    byDay.set(key, [...(byDay.get(key) || []), e]);
  }
  for (const events of byDay.values()) tallest = Math.max(tallest, events.reduce((s, e) => s + e.amount, 0));
  let html = "";
  for (let i = 0; i <= result.days; i += 1) {
    const day = calc.addDays(today(), i);
    const events = i === result.days ? [] : byDay.get(calc.ymd(day)) || [];
    const bars = events.map((e) => `<i class="${e.kind}" style="height:${Math.max(6, Math.round((e.amount / tallest) * 66))}%"></i>`).join("");
    const note = events.map((e) => `${e.name} ${cash(e.amount)}`).join(", ");
    html += `<span class="stub${i === 0 ? " today" : ""}${i === result.days ? " payday" : ""}" title="${esc(dayLabel(day))}${note ? `: ${esc(note)}` : ""}">${bars}<b></b></span>`;
  }
  return `<div class="strip" aria-hidden="true">${html}</div><div class="strip-ends"><span>Today</span><span>Payday, ${dateLabel(result.payday)}</span></div>`;
}

const unreadHtml = () => (unread.length
    ? `<section class="section"><h2>Alerts Payday couldn't read</h2>${unread.map((u) => `<div class="row"><span class="text"><span>${esc(u.body)}</span></span><button class="secondary" data-act="unread-add" data-id="${esc(u.id)}">Add</button><button class="link" data-act="unread-drop" data-id="${esc(u.id)}">Dismiss</button></div>`).join("")}</section>`
    : "");
function renderToday() {
  const r = calc.calculate(budget, counted, rates, today());
  const started = Boolean(r.payday);
  $("#quick").hidden = $("#figures").hidden = !started || r.balanceIsOld;
  $("#screen-today .two").hidden = !started;
  $("#hero").innerHTML = heroHtml(r);
  if (!started) { $("#unread").innerHTML = unreadHtml(); return; } // alerts can arrive before a budget is set up

  $$("[data-method]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.method === method)));
  renderQuick();
  const billsLeft = r.upcoming.filter((e) => e.kind !== "income").reduce((s, e) => s + e.amount, 0);
  $("#figures").innerHTML = `
    <div><span class="label">Balance now</span><strong>${cash(r.balanceNow)}</strong><button class="link" data-act="balance">Update balance</button></div>
    <div><span class="label">Bills before payday</span><strong>${cash(billsLeft)}</strong></div>
    <div><span class="label">A day from tomorrow</span><strong>${cash(Math.max(0, r.fromTomorrow))}</strong></div>`;

  const undated = budget.expenses.filter((b) => !b.dueDate);
  const notes = [
    me.notice ? `<div class="ask"><p><strong>${me.notice.kind === "password" ? "Your password was reset" : "Two-step login was turned off"}</strong> by the owner of this app on ${dateLabel(new Date(me.notice.at))}. If you didn't ask for that, change your password and tell them.</p><div class="actions"><button class="secondary" data-act="notice-ok">OK, I know</button></div></div>` : "",
    !demo && !me.hasRecovery && remembered("paydayRecoveryLater") !== email ? `<div class="ask"><p><strong>Save a recovery code.</strong> It's the only way back in if you forget your password.</p><div class="actions"><button class="primary" data-act="recovery">Get my code</button><button class="secondary" data-act="recovery-later">Later</button></div></div>` : "",
    undated.length ? `<div class="ask"><p><strong>${undated.length === 1 ? `${esc(undated[0].name || "One bill")} has no date` : `${undated.length} bills have no date`}</strong>, so ${undated.length === 1 ? "it isn't" : "they aren't"} counted and today's number may be too high.</p><div class="actions"><button class="secondary" data-act="${undated.length === 1 ? "edit-bill" : "go-bills"}" data-id="${esc(undated[0].id)}">Add ${undated.length === 1 ? "a date" : "dates"}</button></div></div>` : "",
    // Once a card bill closes its total is final, so it's worth one check against the real statement.
    ...r.cardBills.filter((b) => b.closes < today() && b.due >= today() && b.amount > 0 && !cardFinal(b) && !b.settled).slice(0, 1).map((b) => `<div class="ask"><p>Your card bill due <strong>${dateLabel(b.due)}</strong> has closed. Payday makes it <strong>${cash(b.remaining)}</strong>${b.paid ? " after what you paid early" : ""}. Does your statement say the same?</p><div class="actions"><button class="primary" data-act="card-ok" data-id="${b.key}">Yes</button><button class="secondary" data-act="card-bill" data-id="${b.key}">No, change it</button></div></div>`),
    ...askIncomes.slice(0, 3).map(({ item, bill }) => `<div class="ask"><p>Was the ${cash(item.amount, item.currency)} from <strong>${esc(item.name)}</strong> your <strong>${esc(bill.name || "Unnamed")}</strong>? It's listed as ${cash(bill.amount, bill.currency)}, so it may be counted twice.</p><div class="actions"><button class="primary" data-act="is-income" data-id="${esc(item.id)}" data-bill="${esc(bill.id)}">Yes, count it once</button><button class="secondary" data-act="not-bill" data-id="${esc(item.id)}">No, it's extra</button></div></div>`),
    ...askBills.slice(0, 3).map(({ item, bill }) => {
      const same = item.amount === bill.amount || item.currency !== bill.currency; // a charge in another currency doesn't change what's listed
      return `<div class="ask"><p>Was <strong>${esc(item.name || "this")}</strong>, ${cash(item.amount, item.currency)}, your <strong>${esc(bill.name || "Unnamed")}</strong> bill?${item.amount === bill.amount ? "" : ` It's listed as ${cash(bill.amount, bill.currency)}.`}</p><div class="actions"><button class="primary" data-act="is-bill" data-id="${esc(item.id)}" data-bill="${esc(bill.id)}">${same ? "Yes" : `Yes, update it to ${cash(item.amount, item.currency)}`}</button><button class="secondary" data-act="not-bill" data-id="${esc(item.id)}">No</button></div></div>`;
    }),
  ].join("");
  $("#unread").innerHTML = notes + unreadHtml();
  $("#spending").innerHTML = spendingHtml(r);
  $("#upcoming").innerHTML = upcomingHtml(r);
}

// The "When" list and the one-tap buttons under the amount box.
function renderQuick() {
  const when = $("#quick [name=when]");
  if (when.dataset.today !== calc.ymd(today())) {
    when.dataset.today = calc.ymd(today());
    when.innerHTML = options(Array.from({ length: 7 }, (_, i) => { const d = calc.addDays(today(), -i); return [calc.ymd(d), dayLabel(d)]; }), calc.ymd(today()));
  }
  const mine = budget.quickButtons;
  const isMine = (u) => mine.some((m) => m.name.toLowerCase() === u.name.toLowerCase() && m.amount === u.amount);
  const usual = budget.hideRepeats ? [] : repeats(counted, calc.ymd(calc.addDays(today(), -90))).filter((u) => !isMine(u));
  const chip = (b, act) => `<button type="button" data-act="${act}" data-id="${esc(b.id)}">${esc(b.name)}${b.amount ? ` <strong class="num">${cash(b.amount, b.currency)}</strong>` : ""}</button>`;
  $("#repeats").innerHTML = mine.map((m) => chip(m, "quick-button")).join("") + usual.map((u) => chip(u, "repeat")).join("")
    + `<button type="button" class="edit-chip" data-act="quick-edit">${mine.length || usual.length ? "Edit buttons" : "Add a one-tap button"}</button>`;
}
// Purchases for an earlier day are stamped at noon, since the exact time isn't known.
function chosenTime() {
  const day = $("#quick [name=when]").value;
  return !day || day === calc.ymd(today()) ? nowText() : `${day}T12:00:00`;
}
function addedMessage(item) {
  const day = item.spentAt.slice(0, 10);
  if (day === calc.ymd(today())) return "";
  const inBalance = item.method === "account" && budget.balanceSetAt && item.spentAt < budget.balanceSetAt;
  return `Added to ${dayLabel(calc.parseYMD(day)).replace("Yesterday", "yesterday")}.${inBalance ? " Your balance was updated after that, so it stays the same." : ""}`;
}

// The week runs Sunday to Saturday, but a payday can cut it short.
function weekEnd(r) {
  const toSaturday = 6 - today().getDay();
  if (r.weekDays < toSaturday) return "until payday";
  return toSaturday ? "through Saturday" : "ends today";
}
function heroHtml(r) {
  if (!r.payday) {
    const passed = r.lastPayday && budget.scheduleMode === "manual";
    return `<h1>${passed ? "Payday came. When's the next one?" : "A few numbers and you're set up"}</h1>
      <form class="hero-form" data-form="setup">
        ${field("Next payday", `<input type="date" name="date" required min="${calc.ymd(calc.addDays(today(), 1))}" />`)}
        ${field("You're paid", `<select name="repeat">${options(REPEATS, budget.scheduleMode === "recurring" ? budget.recurrenceType : "monthly")}</select>`)}
        ${field(`In your account now (${budget.displayCurrency})`, moneyInput("balance", budget.currentBalance))}
        ${payOf(budget)?.amount ? "" : field("Your usual pay (optional)", moneyInput("pay", 0))}
        <button class="gold">Show what I can spend</button>
      </form>`;
  }
  // A new pay period: yesterday's number means nothing now, so ask for one thing only.
  if (r.balanceIsOld) {
    return `<h1>You were paid on ${dateLabel(r.lastPayday)}. What's in your account now?</h1>
      <form class="hero-form" data-form="new-period">${field(`Balance (${budget.displayCurrency})`, moneyInput("balance", 0, "required"))}<button class="gold">Start this pay period</button></form>
      ${payOf(budget) && !payOf(budget).amount ? `<p style="margin-top:14px"><button class="link" data-act="edit-income" data-id="${esc(payOf(budget).id)}">Add your pay amount</button> and this will happen by itself next time.</p>` : ""}`;
  }
  const over = r.leftToday < 0;
  const shown = cash(over ? -r.leftToday : r.leftToday);
  const parts = [];
  if (over && r.fromTomorrow > 0) parts.push(`From tomorrow you'd have <strong>${cash(r.fromTomorrow)}</strong> a day.`);
  else if (over) parts.push(`Your bills and savings add up to <strong>${cash(-r.free)}</strong> more than you have before payday.`);
  else if (r.spentToday) parts.push(`You've spent <strong>${cash(r.spentToday)}</strong> of today's ${cash(r.perDay)}.`);
  if (!over) parts.push(`<strong>${cash(r.free)}</strong> has to last ${plural(r.days, "day")}${r.savings ? `, after keeping ${cash(r.savings)} for savings` : ""}.`);
  if (r.laterToday) parts.push(`${cash(r.laterToday)} on your credit card today goes on a bill after payday.`);
  if (budget.dailyTargetEnabled && budget.dailyTarget && !over) {
    const weekly = budget.targetPeriod === "weekly";
    const have = weekly ? r.perDay * 7 : r.perDay; // a whole week, so it means the same on any day
    parts.push(have >= budget.dailyTarget ? `That meets your ${weekly ? "weekly" : "daily"} target of ${cash(budget.dailyTarget)}.` : `That's ${cash(budget.dailyTarget - have)} short of your ${weekly ? "weekly" : "daily"} target.`);
  }
  if (r.missing.length) parts.push(`${esc(r.missing.join(", "))} amounts aren't counted ${ratesFailed ? "because exchange rates didn't load" : "until exchange rates load"}.`);

  let ask = "";
  if (r.newPay) {
    ask = `<div class="hero-check"><span>Your pay of ${cash(r.newPay.amount)} on ${dateLabel(r.newPay.day)} is counted. Is ${cash(Math.max(0, r.newPay.balance))} in your account now?</span><button class="link" data-act="pay-ok">Yes, that's right</button><button class="link" data-act="balance">No, update it</button></div>`;
  } else if (!budget.balanceSetAt) {
    ask = `<div class="hero-check"><span>Is ${cash(budget.currentBalance)} still your account balance?</span><button class="link" data-act="balance-ok">Yes, that's right</button><button class="link" data-act="balance">No, update it</button></div>`;
  }
  return `<h1>${over ? "Over for today by" : "You can spend today"}</h1>
    <div class="hero-number${shown.length > 9 ? " long" : ""}${over ? " over" : ""}">${shown}</div>
    <div class="hero-week"><span>Left this week</span><strong>${cash(r.leftThisWeek)}</strong><span>${weekEnd(r)}</span></div>
    <p>${parts.join(" ")}</p>${strip(r)}${ask}`;
}

// ---------- spending by category ----------
const sorter = () => makeSorter(spending, new Set(categories(budget, "expense").map((c) => c.id)));
const monthOf = (date) => calc.ymd(date).slice(0, 7);
function renderSpending() {
  const thisMonth = monthOf(today());
  month ||= thisMonth;
  const first = calc.parseYMD(`${month}-01`);
  const before = new Date(first.getFullYear(), first.getMonth() - 1, 1);
  const convert = calc.makeConvert(rates, budget.displayCurrency);
  const sort = sorter();
  const now = monthSummary(counted, month, sort, convert);
  // Part-way through a month, compare with the same part of the month before.
  const last = monthSummary(counted, monthOf(before), sort, convert, month === thisMonth ? today().getDate() : 31);
  const gap = now.total - last.total;
  const beforeName = before.toLocaleDateString("en-GB", { month: "long" });
  const compare = !last.total ? "" : Math.abs(gap) < 1 ? `The same as ${beforeName}.` : `${cash(Math.abs(gap))} ${gap > 0 ? "more" : "less"} than ${beforeName}${month === thisMonth ? " by this day" : ""}.`;
  const oldest = spending.length ? spending[spending.length - 1].spentAt.slice(0, 7) : thisMonth;
  const unsorted = now.groups.find((g) => !g.id);
  const sorted = now.groups.filter((g) => g.id);
  const biggest = Math.max(...sorted.map((g) => g.amount), 1);
  const shops = new Map();
  for (const item of unsorted?.items || []) {
    const shop = shops.get(item.name) || { item, amount: 0 };
    shop.amount += convert(item.amount, item.currency) || 0;
    shops.set(item.name, shop);
  }
  $("#screen-spending").innerHTML = `
    <div class="month-bar"><button class="secondary" data-act="month" data-step="-1" aria-label="Month before"${month <= oldest ? " disabled" : ""}>${CHEVRON}</button><h1>${first.toLocaleDateString("en-GB", { month: "long", ...(first.getFullYear() === today().getFullYear() ? {} : { year: "numeric" }) })}</h1><button class="secondary next" data-act="month" data-step="1" aria-label="Month after"${month >= thisMonth ? " disabled" : ""}>${CHEVRON}</button></div>
    <p class="month-total num">${cash(now.total)}</p>
    <p class="soft">${compare || (now.total ? "Bills you've listed aren't included." : "")}</p>
    ${!now.total ? `<p class="empty">No spending in this month yet. What you add on Today shows up here.</p>` : ""}
    ${shops.size ? `<section class="sort-box"><h2>Sort ${shops.size === 1 ? "this one" : "these"}</h2><p class="soft">Choose once and Payday remembers it for that shop.</p>
      ${[...shops.values()].map(({ item, amount }) => `<div class="sort-row"><span class="text"><span>${esc(item.name || "No name")}</span><span class="soft num">${cash(amount)}</span></span><select data-sort="${esc(item.id)}" aria-label="Category for ${esc(item.name || "spending with no name")}"><option value="">Choose</option>${catOptions("expense", "")}</select></div>`).join("")}</section>` : ""}
    <div class="cats">${sorted.map((g) => {
      const c = category(budget, "expense", g.id);
      return `<details data-cat="${esc(g.id)}"${openCategories.has(g.id) ? " open" : ""}><summary style="--cat:${esc(c.color)}"><span class="cat-name">${esc(c.name)}</span><span class="num cat-amount">${cash(g.amount)}</span><i style="width:${Math.max(1, (g.amount / biggest) * 100)}%"></i></summary>
        ${g.items.map((s) => `<button class="row" data-act="edit-spend" data-id="${esc(s.id)}"><span class="when">${dateLabel(calc.parseYMD(s.spentAt))}</span><span class="text"><span>${esc(s.name || "Spending")}</span>${noteLine(s)}</span><span class="amount num">${cash(s.amount, s.currency)}</span></button>`).join("")}</details>`;
    }).join("")}</div>`;
}
const CHEVRON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>`;
document.addEventListener("toggle", (e) => {
  const id = e.target.dataset?.cat;
  if (id) openCategories[e.target.open ? "add" : "delete"](id);
}, true);
async function updateSpend(next) {
  await api(at(`/api/spending/${next.id}`), "PUT", next);
  spending = spending.map((s) => (s.id === next.id ? next : s)).sort((a, b) => b.spentAt.localeCompare(a.spentAt));
  render();
}

const budgetName = (id) => budgets.find((b) => b.id === id)?.name;
const METHOD_LABEL = { account: "Check card, transfer or cash", credit: "Credit card", bill: "Already in your bills" };
const noteLine = (item) => (item.note ? `<span class="note">${esc(item.note)}</span>` : "");
function spendingHtml(r) {
  const from = calc.ymd(r.lastPayday && calc.daysBetween(r.lastPayday, today()) < 45 ? r.lastPayday : calc.addDays(today(), -30));
  const list = counted.filter((s) => s.spentAt.slice(0, 10) >= from).slice(0, 8);
  if (!list.length) return `<p class="empty">Nothing yet this pay period. Add what you spend above${keyFor(budgetId) ? "" : `, or <button class="link" data-act="go-alerts">have your card alerts added for you</button>`}.</p>`;
  const convert = calc.makeConvert(rates, budget.displayCurrency);
  let html = "";
  let current = "";
  for (const s of list) {
    const key = s.spentAt.slice(0, 10);
    if (key !== current) {
      current = key;
      const total = counted.filter((x) => x.spentAt.startsWith(key) && !["bill", "deposit", "cardpay", "moved"].includes(x.method)).reduce((sum, x) => sum + (convert(x.amount, x.currency) || 0), 0);
      html += `<div class="day"><span>${dayLabel(calc.parseYMD(key))}</span><span class="num">${cash(total)}</span></div>`;
    }
    const moneyIn = s.method === "deposit" || s.paidWith === "deposit";
    const other = esc(budgetName(s.otherBudget) || "another budget");
    const about = [s.method === "cardpay" ? "Not counted as spending" : s.method === "moved" ? `Moved to ${other}, not spending` : moneyIn ? (s.bill ? `Your ${esc(s.bill.name)}, counted once` : s.otherBudget ? `Moved from ${other}` : "Money in") : s.bill ? `Paid your ${esc(s.bill.name)} bill` : s.method === "account" && s.otherBudget ? `Moved to ${other}` : METHOD_LABEL[s.method], s.installments > 1 ? `${s.installments} payments` : "", s.source === "alert" ? "from an alert" : ""].filter(Boolean).join(", ");
    html += `<button class="row${s.id === newest ? " is-new" : ""}" data-act="edit-spend" data-id="${esc(s.id)}"><span class="text"><span>${esc(s.name || "Spending")}</span>${noteLine(s)}<span class="soft">${about}</span></span><span class="amount num">${moneyIn ? "+" : ""}${cash(s.amount, s.currency)}</span></button>`;
  }
  if (list.length < spending.length) html += `<button class="link" style="margin-top:14px" data-act="go-spending">See all spending</button>`;
  return html;
}
function upcomingHtml(r) {
  if (!r.upcoming.length) return `<p class="empty">No bills before payday. ${budget.expenses.length ? "" : `<button class="link" data-act="add-bill">Add your first bill</button>`}</p>`;
  return r.upcoming.map((e) => {
    const cat = e.kind === "card" ? "var(--blue)" : category(budget, e.kind === "income" ? "income" : "expense", e.category).color;
    const tag = e.kind === "card" ? [`button`, ` data-act="card-bill" data-id="${calc.ymd(e.day)}"`] : ["div", ""];
    return `<${tag[0]} class="row"${tag[1]}><span class="dot" style="--cat:${esc(cat)}"></span><span class="when">${dateLabel(e.day)}</span><span class="text"><span>${esc(e.name || "Unnamed")}</span>${e.card ? `<span class="soft">${cardInside(e.card) || "From your statement"}</span>` : ""}</span><span class="amount num">${e.kind === "income" ? "+" : ""}${cash(e.amount)}</span></${tag[0]}>`;
  }).join("");
}

// ---------- bills ----------
function billRow(item, act) {
  const dateField = act === "income" ? "payDate" : "dueDate";
  const next = item.recurring === "none" ? calc.parseYMD(item[dateField]) : calc.nextOccurrence(item[dateField], item.recurring, today());
  const byCard = act === "bill" && item.paidWith === "credit";
  const card = !byCard || !next ? "" : calc.cardIsSet(budget) ? `, on the card bill due ${dateLabel(calc.cardDueDate(budget, calc.ymd(next)))}` : ", by credit card";
  const when = next ? `${repeatLabel(item.recurring)}, ${item.recurring === "none" ? "" : "next "}${dateLabel(next)}${card}` : "No date, so it isn't counted yet";
  return `<div class="bill-row" data-id="${esc(item.id)}">${HANDLE}<button class="row" data-act="edit-${act}" data-id="${esc(item.id)}"><span class="text"><span>${esc(item.name || "Unnamed")}</span><span class="soft${next ? "" : " bad-text"}">${when}</span></span><span class="amount num">${item.amount ? cash(item.amount, item.currency) : "No amount"}</span></button></div>`;
}
// Income and bills work the same way, so they share this: items under their category, with a total.
function groupsHtml(items, type) {
  const convert = calc.makeConvert(rates, budget.displayCurrency);
  const known = categories(budget, type);
  const home = (item) => (known.some((c) => c.id === item.category) ? item.category : "other");
  return known.map((c) => {
    const mine = items.filter((item) => home(item) === c.id);
    if (!mine.length) return "";
    const total = mine.reduce((sum, item) => sum + (convert(item.amount, item.currency) || 0), 0);
    return `<div class="group-name" style="--cat:${esc(c.color)}"><h3>${esc(c.name)}</h3><span class="soft num">${cash(total)}</span></div><div class="panel"><div class="bill-list" data-type="${type}" data-group="${esc(c.id)}">${mine.map((item) => billRow(item, type === "income" ? "income" : "bill")).join("")}</div></div>`;
  }).join("");
}
// Your card bills: what's coming, then what's been paid.
// A total typed after the bill closed is the final one. Before that, more could still be added.
const cardFinal = (b) => Boolean(b.statement && calc.parseYMD(b.statement.at) > b.closes);
const cardTotal = (b) => (b.settled ? b.paid : b.remaining);
const cardInside = (b) => [b.count ? plural(b.count, "purchase") : "", b.expected.length ? `${plural(b.expected.length, "bill")} expected` : ""].filter(Boolean).join(" and ");
function cardAbout(b) {
  const parts = [];
  if (b.settled) return b.payments.length ? `Paid ${dateLabel(calc.parseYMD(b.payments[b.payments.length - 1].spentAt))}` : "Paid";
  if (b.due < today()) return "Counted as paid on its due date";
  if (b.closes >= today()) parts.push(b.from > today() ? (b.count ? "Installments so far" : "Not started yet") : `Adding up until ${dateLabel(b.closes)}`);
  else parts.push(`Closed ${dateLabel(b.closes)}`);
  if (b.statement) parts.push(cardFinal(b) ? "from your statement" : "from your card app", ...(b.expected.length ? [`plus ${plural(b.expected.length, "bill")} expected`] : []));
  else if (cardInside(b)) parts.push(cardInside(b));
  if (b.paid) parts.push(`${cash(b.paid)} paid early`);
  return parts.join(", ");
}
const cardRow = (b) => `<button class="row" data-act="card-bill" data-id="${b.key}"><span class="dot" style="--cat:var(--blue)"></span><span class="text"><span>Due ${dateLabel(b.due)}</span><span class="soft">${cardAbout(b)}</span></span><span class="amount num">${cash(cardTotal(b))}</span></button>`;
function cardHtml(r) {
  const head = (label) => `<div class="head section" id="card"><h1>Credit card</h1><button class="${label === "Set up" ? "primary" : "secondary"}" data-act="card-dates">${label}</button></div>`;
  if (!calc.cardIsSet(budget)) return `${head("Set up")}<p class="empty">Add your card's dates, and what you buy on it adds up into the right bill. Until then, card spending comes off your balance straight away.</p>`;
  const coming = r.cardBills.filter((b) => b.due >= today());
  const past = r.cardBills.filter((b) => b.due < today() && (b.count || b.expected.length || b.statement || b.paid)).reverse().slice(0, 12);
  // Listing the card bill by hand as well would count it twice.
  const twice = budget.expenses.find((b) => /카드\s*(값|대금|결제|비)?$|(credit|hana|shinhan|samsung|hyundai|lotte|woori|kb|nh|bc)\s*card|card\s*(bill|payment)/i.test((b.name || "").trim()));
  const byCard = budget.expenses.filter((b) => b.paidWith === "credit").length;
  return `${head("Card dates")}
    ${budget.expenses.length && !byCard ? `<div class="ask"><p>Are any of your bills charged to this card? Payday can count them when the card bill is due, not on their own dates.</p><div class="actions"><button class="primary" data-act="card-picks">Choose bills</button></div></div>` : ""}
    ${twice ? `<div class="ask"><p>Is <strong>${esc(twice.name)}</strong> in your bills this same card? Payday adds your card bill for you, so it would be counted twice.</p><div class="actions"><button class="secondary" data-act="edit-bill" data-id="${esc(twice.id)}">Open that bill</button></div></div>` : ""}
    <div class="panel">${coming.map(cardRow).join("")}</div>
    ${byCard ? `<div class="actions" style="margin-top:12px"><button class="secondary" data-act="card-picks">Bills paid by card (${byCard})</button></div>` : ""}
    ${past.length ? `<details class="card-past"><summary>Past card bills</summary><div class="panel">${past.map(cardRow).join("")}</div></details>` : ""}`;
}

function renderBills() {
  const r = calc.calculate(budget, counted, rates, today());
  $("#screen-bills").innerHTML = `
    <div class="head"><h1>Income</h1><button class="secondary" data-act="cats" data-type="income">Categories</button><button class="primary" data-act="add-income">Add income</button></div>
    ${budget.incomes.length ? `<div id="income-groups">${groupsHtml(budget.incomes, "income")}</div>` : `<p class="empty">Add your pay and anything else that comes in. Payday counts the days to your next paycheck.</p>`}
    ${payOf(budget) && !payOf(budget).amount ? `<p class="soft" style="margin-top:10px">Add an amount to your pay, and each new pay period starts by itself.</p>` : ""}
    <div class="head section"><h1>Bills</h1><button class="secondary" data-act="cats" data-type="expense">Categories</button><button class="primary" data-act="add-bill">Add bill</button></div>
    ${budget.expenses.length ? `<div id="bill-groups">${groupsHtml(budget.expenses, "expense")}</div>` : `<p class="empty">Add rent, phone, insurance and anything else that comes out regularly. Payday sets the money aside so today's number is safe to spend.</p>`}
    ${cardHtml(r)}`;
}

// ---------- next month ----------
function renderNext() {
  const r = calc.calculateNextMonth(budget, counted, rates, today());
  const now = calc.calculate(budget, counted, rates, today());
  const month = r.start.toLocaleDateString("en-GB", { month: "long" });
  const biggest = Math.max(...r.byCategory.values(), 1);
  const bars = categories(budget, "expense").filter((c) => r.byCategory.has(c.id))
    .map((c) => `<span>${esc(c.name)}</span><i style="--cat:${esc(c.color)};width:${(r.byCategory.get(c.id) / biggest) * 100}%"></i><span class="num">${cash(r.byCategory.get(c.id))}</span>`).join("");
  const known = categories(budget, "expense");
  const checks = known.map((g) => {
    const mine = budget.expenses.filter((b) => calc.timesNextMonth(b, "dueDate", today(), budget) && (known.some((c) => c.id === b.category) ? b.category : "other") === g.id);
    if (!mine.length) return "";
    return `<div class="day"><span>${esc(g.name)}</span></div>${mine.map((b) => {
      const on = calc.isIncludedNextMonth(budget, b);
      return `<div class="check-row${on ? "" : " off"}"><label><input type="checkbox" data-check="${esc(b.id)}"${on ? " checked" : ""} /><span class="dot" style="--cat:${esc(category(budget, "expense", b.category).color)}"></span><span class="text"><span>${esc(b.name || "Unnamed")}</span>${b.dueDate && calc.isOnCard(budget, b) ? `<span class="soft">On your card bill</span>` : ""}</span></label><input class="amount-input" data-money data-override="${esc(b.id)}" inputmode="decimal" aria-label="${esc(b.name)} amount in ${month}" value="${grouped(calc.nextMonthAmount(budget, b))}" /></div>`;
    }).join("")}`;
  }).join("");
  const arriving = budget.incomes.map((i) => ({ ...i, times: calc.timesNextMonth(i, "payDate", today()) })).filter((i) => i.times && i.amount);
  $("#screen-next").innerHTML = `
    <div class="head"><h1>${month}</h1><button class="secondary" data-act="go-bills">Edit income and bills</button></div>
    <div class="two" style="padding-top:0">
      <section>
        <div class="panel"><div class="sum">
          <span>Coming in</span><span class="num">${cash(r.income)}</span>
          <span>Going out</span><span class="num">${cash(r.out)}</span>
          <span class="total">${r.left < 0 ? "Short by" : "Left over"}</span><span class="total num${r.left < 0 ? " bad-text" : ""}">${cash(Math.abs(r.left))}</span>
          ${r.left > 0 ? `<span class="soft">Each day for ${r.days} days</span><span class="soft num">${cash(r.perDay)}</span>` : ""}
        </div></div>
        ${r.missing.length ? `<p class="notice bad" style="margin:12px 0">${esc(r.missing.join(", "))} amounts aren't counted until exchange rates load.</p>` : ""}
        <div class="section"><div class="head"><h2>Income</h2></div>
          <div class="panel">${arriving.map((i) => `<button class="row" data-act="edit-income" data-id="${esc(i.id)}"><span class="dot" style="--cat:${esc(category(budget, "income", i.category).color)}"></span><span class="text"><span>${esc(i.name || "Unnamed")}</span>${i.times > 1 ? `<span class="soft">${i.times} times</span>` : ""}</span><span class="amount num">${cash(i.amount * i.times, i.currency)}</span></button>`).join("") || `<p class="empty">Nothing listed for ${month} yet.</p>`}
          <div class="check-row" style="border:0"><label><input type="checkbox" data-leftover${budget.previewLeftover ? " checked" : ""} /><span class="text"><span>Start with what you'll have on ${dateLabel(r.start)}</span><span class="soft">About ${cash(r.opening)}, before everyday spending</span></span></label></div></div></div>
        ${bars ? `<div class="section"><h2>Where it goes</h2><div class="bars">${bars}</div></div>` : ""}
      </section>
      <section>
        <div class="head"><h2>Bills to include</h2></div>
        <div class="panel" data-checklist>${checks ? `<div class="check-row"><label><input type="checkbox" data-check-all /> <span class="soft">All bills</span></label></div>${checks}` : `<p class="empty">Bills you add will show here.</p>`}
        ${Math.abs(r.card) >= 0.01 ? `<div class="row"><span class="dot" style="--cat:var(--blue)"></span><span class="text"><span>${r.card < 0 ? "Card bills already paid, or lower than listed" : budget.expenses.some((b) => calc.isOnCard(budget, b)) ? "Everything else on your card bill so far" : "Credit card bill so far"}</span></span><span class="amount num">${r.card < 0 ? "−" : ""}${cash(Math.abs(r.card))}</span></div>` : ""}</div>
        ${checks ? `<p class="soft" style="margin-top:8px">Unticking a bill or changing its amount here only affects ${month}.</p>` : ""}
      </section>
    </div>`;
  syncCheckAll();
}
function syncCheckAll() {
  $$("[data-checklist]").forEach((root) => {
    const all = $("[data-check-all]", root);
    if (!all) return;
    const boxes = $$("[data-check]", root);
    const on = boxes.filter((b) => b.checked).length;
    all.checked = on === boxes.length;
    all.indeterminate = on > 0 && on < boxes.length;
  });
}
// Shift-click ticks or unticks everything between the last box you clicked and this one.
let lastCheck = null;
let shiftHeld = false;
document.addEventListener("click", (e) => { shiftHeld = e.shiftKey; }, true);
document.addEventListener("mousedown", (e) => { if (e.shiftKey && e.target.closest("[data-checklist]")) e.preventDefault(); });
function applyChecks(target) {
  const root = target.closest("[data-checklist]");
  const boxes = $$("[data-check]", root);
  if (target.matches("[data-check-all]")) boxes.forEach((b) => { b.checked = target.checked; });
  else {
    const from = boxes.findIndex((b) => b.dataset.check === lastCheck);
    const to = boxes.indexOf(target);
    if (shiftHeld && from >= 0) for (let i = Math.min(from, to); i <= Math.max(from, to); i += 1) boxes[i].checked = target.checked;
    lastCheck = target.dataset.check;
  }
  syncCheckAll();
  if (root.closest("#screen-next")) {
    const excluded = new Set(budget.previewExcludedExpenseIds);
    for (const box of boxes) excluded[box.checked ? "delete" : "add"](box.dataset.check);
    budget.previewExcludedExpenseIds = [...excluded];
    const focus = target.dataset.check;
    save();
    (focus ? $(`[data-check="${CSS.escape(focus)}"]`) : $("[data-check-all]"))?.focus();
  }
}

// ---------- settings ----------
function renderSettings() {
  const theme = remembered("paydayTheme") || "system";
  const alertKey = keyFor(budgetId);
  const others = budgets.filter((b) => b.id !== budgetId && keyFor(b.id)).map((b) => b.name);
  $("#screen-settings").innerHTML = `
    <div class="head"><h1>Settings</h1></div>${releaseHtml()}
    <form class="settings-block" data-form="currency"><h2>Currency</h2>
      ${field("Main currency", `<select name="currency">${options(CURRENCIES, budget.displayCurrency)}</select>`, "Changing this doesn't convert your balance, so check it afterwards.")}
    </form>
    <form class="settings-block" data-form="goals"><h2>Goals</h2>
      <label class="check"><input type="checkbox" name="savingsOn"${budget.savingsGoalEnabled ? " checked" : ""} /> Keep some money back for savings</label>
      ${budget.savingsGoalEnabled ? field("Amount to have left on payday", moneyInput("savings", budget.savingsGoal)) : ""}
      <label class="check"><input type="checkbox" name="targetOn"${budget.dailyTargetEnabled ? " checked" : ""} /> Compare with a spending target</label>
      ${budget.dailyTargetEnabled ? `<div class="grid2">${field("Target", moneyInput("target", budget.dailyTarget))}${field("For each", `<select name="period">${options([["daily", "Day"], ["weekly", "Week"]], budget.targetPeriod)}</select>`)}</div>` : ""}
    </form>
    <section class="settings-block" id="alerts"><h2>Card alerts</h2>
      <p>Your phone can send each card payment alert here, so spending is added without typing. Deposits and transfers count too. A payment to your card company marks that bill as paid. Security codes, declined payments and moves to your own savings are skipped. Alerts must be in Korean. Banks word them differently, so check one of yours below first.</p>
      <p class="soft">${alertKey ? phoneStatus() : "No phone connected yet."}${others.length ? ` Also connected: ${esc(others.join(", "))}.` : ""}</p>
      <div class="actions"><button class="${alertKey ? "secondary" : "primary"}" data-screen="setup">${alertKey ? "Phone setup" : "Connect your phone"}</button>${alertKey ? `<button class="link danger" data-act="drop-key">Disconnect phones</button>` : ""}</div>
      ${skipped.length ? `<div class="actions"><button class="secondary" data-act="skipped">Skipped alerts (${skipped.length})</button></div>` : ""}
      <form data-form="try-alert" style="display:grid;gap:10px">${field("Check an alert", `<textarea name="text" placeholder="Paste a payment alert"></textarea>`, "See how Payday reads it before you set up your phone.")}<div class="actions"><button class="secondary">Read this alert</button></div><div id="alert-result" role="status"></div></form>
      ${field("Last 4 digits of your check card (optional)", `<input id="digits" inputmode="numeric" maxlength="4" value="${esc(budget.checkCardDigits)}" style="max-width:140px" />`, "Helps when an alert doesn't say 체크.")}
    </section>
    <section class="settings-block"><h2>Appearance</h2><div class="segment" role="group" aria-label="Appearance">${[["system", "Match device"], ["light", "Light"], ["dark", "Dark"]].map(([v, l]) => `<button type="button" data-theme-pick="${v}" aria-pressed="${v === theme}">${l}</button>`).join("")}</div></section>
    <section class="settings-block"><h2>Backup</h2><div class="actions"><button class="secondary" data-act="export">Download backup</button><button class="secondary" data-act="import">Restore a backup</button><button class="link danger" data-act="reset">Clear my budget</button></div></section>
    ${demo ? "" : securityHtml()}
    <section class="settings-block"><h2>Account</h2><div class="actions"><span>${demo ? "Sample budget" : esc(email)}</span><button class="secondary" data-act="${demo ? "leave-demo" : "logout"}">${demo ? "Leave sample" : "Log out"}</button></div></section>`;
}

// ---------- connecting a phone ----------
// A screen of its own, in the order people do it. The prompts let Shortcuts or MacroDroid build most of it.
const KEY_SPOT = "PASTE-KEY-HERE"; // the key is added by hand afterwards, so it never goes through an AI
let setupApp = "";
function iphonePrompt(app, address) {
  return `When I get a notification from the ${app} app, run automatically without asking me.

Use Get Contents of URL to send the notification to this address:
${address}

Method: POST
Header: name "Authorization", value "${KEY_SPOT}"
Request body: JSON, with exactly two text fields, each holding only one variable:
- "title" = only the Title of the notification that started this shortcut
- "text" = only the Body of that same notification

Do not use Shortcut Input anywhere. Do not filter the notifications. Do not show a result or an alert. Do nothing else. Name the shortcut "Send ${app} to Payday".`;
}
function androidPrompt(app, address) {
  return `Create a macro called "Send ${app} to Payday".

Trigger: Notification Received, from the ${app} app only. Any content, no text filter.

Action: HTTP Request
- Method: POST
- URL: ${address}
- Header: name "Authorization", value "${KEY_SPOT}"
- Content type: text/plain
- Content body: {not_title} {notification}
- Do not block the next actions, and do not save the response.

No constraints. No other actions.`;
}
const fromAlerts = () => spending.find((x) => x.source === "alert");
function phoneStatus() {
  const key = keyFor(budgetId);
  if (!key) return "Make your key in step 2 first.";
  const when = (t) => new Date(t).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
  if (!key.lastUsedAt) return "Nothing has arrived from your phone yet.";
  return fromAlerts() ? `Working. Last message received ${when(key.lastUsedAt)}.` : `Your phone got through at ${when(key.lastUsedAt)}, but nothing has been added yet.`;
}
// Looks for new alerts while this screen is open, without redrawing what you're typing.
let phoneTimer = 0;
async function checkPhone(asked) {
  clearTimeout(phoneTimer);
  if (demo) return asked && toast("Create an account to connect a phone.");
  const id = budgetId;
  try {
    const s = await api(at("/api/spending"));
    if (id !== budgetId) return;
    ({ spending, unread, skipped, elsewhere, alertKeys } = s);
    if (s.balanceSetAt) budget.balanceSetAt = s.balanceSetAt;
  } catch (error) { if (asked) toast(error.message); }
  const status = $("#phone-status");
  if (status && screen === "setup") status.textContent = phoneStatus();
  if (asked) toast("Checked just now");
  watchPhone();
}
function watchPhone() {
  clearTimeout(phoneTimer);
  if (!demo && screen === "setup" && keyFor(budgetId)) phoneTimer = setTimeout(() => (document.hidden ? watchPhone() : checkPhone()), 8000);
}
function renderSetup() {
  const phone = remembered("paydayPhone") || (/Android/i.test(navigator.userAgent) ? "android" : "iphone");
  const iphone = phone === "iphone";
  const address = `${location.origin}/api/alerts`;
  const alertKey = keyFor(budgetId);
  const freshKey = fresh?.budgetId === budgetId ? fresh.key : "";
  const here = budgets.find((b) => b.id === budgetId)?.name || "this budget";
  const step = (n, title, body) => `<section class="settings-block setup-step"><h2><span class="step-number">${n}</span>${title}</h2>${body}</section>`;
  const list = (items) => `<ul class="steps ticks">${items.map((x) => `<li>${x}</li>`).join("")}</ul>`;
  const steps = (items) => `<ol class="steps">${items.map((x) => `<li>${x}</li>`).join("")}</ol>`;
  const make = iphone ? iphonePrompt : androidPrompt;
  const kakaoTalk = `<p class="ask" id="talk-warning" hidden>KakaoTalk would send Payday your private chats too. Choose the bank's own app instead.</p>`;
  const key = `<span class="key inline">Bearer pay_…</span>`;
  $("#screen-setup").innerHTML = `
    <p><button class="link" data-screen="settings">Back to Settings</button></p>
    <div class="head"><h1>Connect your phone</h1></div>
    <p>Your phone passes each bank alert to Payday, so spending is added without typing. You only set it up once for each bank.</p>
    ${budgets.length > 1 ? `<p class="soft">This connects to <strong>${esc(here)}</strong>. Each budget has its own key, so open a different budget first if this bank belongs there.</p>` : ""}
    <div class="segment" role="group" aria-label="Your phone">${[["iphone", "iPhone"], ["android", "Android"]].map(([v, l]) => `<button type="button" data-act="setup-phone" data-id="${v}" aria-pressed="${v === phone}">${l}</button>`).join("")}</div>
    <p class="soft">${iphone ? "You need iOS 27. The prompt in step 3 needs an iPhone 15 Pro or newer. On other iPhones, build it by hand in the same step." : "You need MacroDroid, from the Play Store."} Set up one phone only, or some spending could be counted twice.</p>

    ${step(1, "Turn on your bank's alerts", `<p>In your bank or card app, turn on <strong>app notifications</strong> (앱푸시) for card payments, deposits and transfers.</p><p class="soft">Alerts must be in Korean, and the notification itself has to show the amount. Payday can't read "You have a new message".</p>`)}

    ${step(2, "Copy your key", freshKey
    ? `<p>It lets your phone add alerts to ${budgets.length > 1 ? esc(here) : "your budget"}, and nothing else. Copy it now, because it won't be shown again.</p><p class="key" id="key">Bearer ${esc(freshKey)}</p><div class="actions"><button class="primary" data-act="copy-key">Copy key</button></div>`
    : alertKey ? `<p>You made a key on ${new Date(alertKey.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}. It can't be shown again. Adding another bank on the same phone? Use the same key: copy it from the ${iphone ? "shortcut" : "macro"} you already have.</p><div class="actions"><button class="secondary" data-act="make-key">Make a new key</button></div>`
      : `<p>It lets your phone add alerts to ${budgets.length > 1 ? esc(here) : "your budget"}, and nothing else.</p><div class="actions"><button class="primary" data-act="make-key">Make my key</button></div>`)}

    ${step(3, iphone ? "Make the shortcut" : "Make the macro", `
      ${field("Which app sends the alerts?", `<input id="setup-app" value="${esc(setupApp)}" placeholder="Such as 카카오뱅크" autocomplete="off" maxlength="40" />`, `Use the name under its icon on your ${iphone ? "iPhone" : "phone"}.`)}
      ${kakaoTalk}
      <pre class="prompt" id="prompt">${esc(make(setupApp.trim() || "[your bank app]", address))}</pre>
      <div class="actions"><button class="primary" data-act="copy-prompt">Copy prompt</button></div>
      ${iphone ? steps([
    "Open <strong>Shortcuts</strong> and tap the add button. Paste the prompt into the box that asks what you want.",
    `When it's built, tap the arrow after <strong>api/alerts</strong>. Replace <strong>${KEY_SPOT}</strong> with your whole key: ${key}`,
  ]) : steps([
    "Open <strong>MacroDroid</strong> and allow it to read notifications when it asks.",
    "On its Home tab, open <strong>AI Macro Builder</strong> and paste the prompt. It may use MacroDroid's AI credits. You can also build it by hand below.",
    `When it's built, open the HTTP Request and replace <strong>${KEY_SPOT}</strong> with your whole key: ${key}`,
  ])}
      <details><summary>Build it by hand instead</summary>${iphone ? steps([
    "In Shortcuts, make a new shortcut and add the trigger for receiving a notification. Choose your bank app and leave the filters empty.",
    `Add <strong>Get Contents of URL</strong> with this address: <span class="key" style="display:block">${esc(address)}</span>`,
    "Tap the arrow after the address. Set the method to <strong>POST</strong>.",
    "Add a header named <strong>Authorization</strong>, with your key as its value.",
    "Set the request body to <strong>JSON</strong> and add two text fields named <strong>title</strong> and <strong>text</strong>.",
    "For each one, tap <strong>Select Variable</strong>, choose the <strong>Notification</strong> with the bell, then tap the blue bubble. Pick <strong>Title</strong> for title and <strong>Body</strong> for text.",
  ]) : steps([
    "In MacroDroid, tap Add Macro. For the trigger, choose Notification Received, then your bank app, with any content.",
    `For the action, choose HTTP Request, then <strong>POST</strong>, with this address: <span class="key" style="display:block">${esc(address)}</span>`,
    "Add a header named <strong>Authorization</strong>, with your key as its value.",
    `For the content body, choose plain text and type this: <span class="key" style="display:block">{not_title} {notification}</span>`,
    "Save the macro.",
  ])}</details>
      ${iphone ? `<details><summary>Older than iOS 27?</summary><p>Only text messages work. Turn on payment texts with your bank, which may cost a little each month. In Shortcuts, use the <strong>Message</strong> automation, and put <strong>Shortcut Input</strong> in the text field.</p></details>` : ""}`)}

    ${step(4, "Check these before you test", iphone ? `<p>The prompt can get details wrong, so look at each one.</p>${list([
    "The trigger shows your <strong>bank's app</strong>, not KakaoTalk.",
    "<strong>title</strong> has one blue bubble, Title. <strong>text</strong> has one blue bubble, Body. Both have a <strong>bell</strong> icon. Delete any extra ones.",
    "<strong>Authorization</strong> holds your key, including the word Bearer.",
    "<strong>Automation</strong> is switched on. Tap the arrow next to your bank's name to see it. Do this on the iPhone that gets the alerts, not on an iPad.",
    "Press play once and allow the connection. It should say your phone and key work.",
  ])}` : list([
    "The trigger shows your <strong>bank's app</strong>, not KakaoTalk.",
    "The content body is exactly <strong>{not_title} {notification}</strong>.",
    "<strong>Authorization</strong> holds your key, including the word Bearer.",
    "The macro is switched on, and so is MacroDroid itself.",
    "In Android's settings, MacroDroid's battery use is <strong>Unrestricted</strong>. Otherwise your phone may put it to sleep.",
  ]))}

    ${step(5, "Try it for real", `<p>Pay for something small, or send ₩1,000 to yourself from another bank. It should show up on Today within a few seconds.</p>
      <p class="phone-status" id="phone-status" role="status">${phoneStatus()}</p>
      <div class="actions"><button class="secondary" data-act="check-phone">Check now</button></div>
      <details><summary>Nothing showed up?</summary>${list([
    `<strong>"Nothing has arrived":</strong> the ${iphone ? "shortcut" : "macro"} didn't run, or the key is wrong. Did your bank's notification appear? Is the ${iphone ? "automation" : "macro"} switched on?`,
    `<strong>"Your phone got through, but nothing has been added":</strong> ${iphone ? "the title or text bubble is probably wrong" : "the content body is probably wrong"}. Go back to step 4.`,
    "<strong>It's waiting on Today:</strong> Payday couldn't find the amount. Add it there by hand.",
    `<strong>Still stuck:</strong> copy the alert and paste it into <button class="link" data-act="go-check">Check an alert</button> to see how Payday reads it.`,
    iphone ? "iPhones sometimes skip a notification, so try a second payment before you change anything." : "",
  ].filter(Boolean))}</details>`)}`;
  drawPrompt();
  watchPhone();
}
function drawPrompt() {
  const input = $("#setup-app");
  const iphone = $('[data-act="setup-phone"][data-id="iphone"]').getAttribute("aria-pressed") === "true";
  setupApp = input.value;
  $("#prompt").textContent = (iphone ? iphonePrompt : androidPrompt)(setupApp.trim() || "[your bank app]", `${location.origin}/api/alerts`);
  $("#talk-warning").hidden = !/카카오톡|카톡|kakao\s*talk/i.test(setupApp);
}
document.addEventListener("input", (e) => { if (e.target.id === "setup-app") drawPrompt(); });

// ---------- security ----------
async function loadSecurity() {
  if (demo) return;
  try {
    security = await api("/api/security");
    me = security.user;
    if (me.admin) ({ people, release } = await api("/api/people"));
    if (screen === "settings") render();
  } catch (error) {
    showError(error.message);
  }
}
function releaseHtml() {
  if (demo || !me.admin || !release) return "";
  const when = release.updatedAt && new Date(release.updatedAt).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  return `<p class="soft" id="release">Release ${release.number}${when ? `, updated ${when}` : ""}</p>`;
}
function ago(time) {
  const minutes = Math.round((Date.now() - new Date(time)) / 60000);
  if (minutes < 60) return "In the last hour";
  if (minutes < 1440) return `${plural(Math.round(minutes / 60), "hour")} ago`;
  return new Date(time).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
function securityHtml() {
  const setting = (name, state, on, buttons) => `<div class="setting"><div class="text"><strong>${name}</strong><span class="soft${on ? "" : " bad-text"}">${state}</span></div><div class="actions">${buttons}</div></div>`;
  const devices = security?.devices || [];
  return `<section class="settings-block" id="security"><h2>Security</h2>
    ${setting("Password", "You'll need your current one to change it", true, `<button class="secondary" data-act="password">Change</button>`)}
    ${setting("Two-step login", me.twoStep ? "On. Logging in needs a code from your app" : "Off. Your password is the only lock", me.twoStep, `<button class="${me.twoStep ? "secondary" : "primary"}" data-act="${me.twoStep ? "two-step-off" : "two-step"}">${me.twoStep ? "Turn off" : "Turn on"}</button>`)}
    ${setting("Recovery code", me.hasRecovery ? "Saved. Making a new one cancels the old one" : "Not made yet. Without it, a forgotten password locks you out", me.hasRecovery, `<button class="${me.hasRecovery ? "secondary" : "primary"}" data-act="recovery">${me.hasRecovery ? "Make a new one" : "Get my code"}</button>`)}
    <h3>Where you're logged in</h3>
    <div>${devices.map((d) => `<div class="row"><span class="text"><span>${esc(d.name)}</span><span class="soft">${d.current ? "This device" : ago(d.seenAt)}</span></span>${d.current ? "" : `<button class="link danger" data-act="device-out" data-id="${esc(d.id)}">Log out</button>`}</div>`).join("") || `<p class="soft">Loading…</p>`}</div>
    ${devices.length > 2 ? `<div class="actions"><button class="secondary" data-act="devices-out">Log out everywhere else</button></div>` : ""}
    </section>${security?.invites ? `<section class="settings-block" id="people"><h2>People</h2><p class="soft">Only you can see this. It never shows anyone's budgets or spending.</p>
      <div>${(people || []).map((p) => `<div class="row"><span class="text"><span>${esc(p.email)}</span><span class="soft">${p.admin ? "You" : p.seenAt ? `Last used: ${ago(p.seenAt).toLowerCase()}` : "Not used lately"}${p.twoStep ? ", two-step login on" : ""}</span></span>${p.admin ? "" : `<button class="link" data-act="person" data-id="${esc(p.id)}" aria-label="Manage ${esc(p.email)}">Manage</button>`}</div>`).join("")}</div>
      <h3>Invites</h3><p class="soft">New people need a code from you to sign up. Each works once, for 14 days.</p>
      <div>${security.invites.map((i) => `<div class="row"><span class="text"><span>${i.usedBy ? `Used by ${esc(i.usedBy)}` : "Not used yet"}</span><span class="soft">Made ${dateLabel(new Date(i.createdAt))}${i.usedBy ? "" : `, ends ${dateLabel(new Date(i.expiresAt))}`}</span></span>${i.usedBy ? "" : `<button class="link danger" data-act="invite-drop" data-id="${esc(i.id)}">Cancel</button>`}</div>`).join("")}</div>
      <div class="actions"><button class="secondary" data-act="invite">Make an invite</button></div></section>` : ""}`;
}
const passwordField = (name = "password", label = "Your password", kind = "current-password") => field(label, `<input name="${name}" type="password" autocomplete="${kind}" />`);
async function copy(text, node) {
  try { await navigator.clipboard.writeText(text); toast("Copied"); } catch { getSelection().selectAllChildren(node); toast("Selected. Copy it from here."); }
}
// Shown once. The server keeps only a scrambled version, so it can't show it again.
function showRecovery(code, title = "Save your recovery code") {
  openSheet(`<h2>${title}</h2><p>If you forget your password or lose your phone, this gets you back in. Keep it somewhere other than this phone, like a password manager or on paper.</p>
    <p class="key big" id="secret-text">${esc(code)}</p><p class="soft">It won't be shown again. Anyone who has it can get into your account.</p>
    <div class="actions"><button type="button" class="secondary" data-act="copy-secret">Copy</button></div>
    <label class="check"><input type="checkbox" name="saved" /> I've saved it</label><div class="sheet-foot"><button class="primary">Done</button></div>`, (f) => (f.has("saved") ? undefined : "Save the code first, then tick the box."));
}
const securityActions = {
  "copy-secret": () => copy($("#secret-text").textContent.trim(), $("#secret-text")),
  "recovery-later": () => { remember("paydayRecoveryLater", email); render(); },
  recovery: () => openSheet(`<h2>${me.hasRecovery ? "Make a new recovery code?" : "Get your recovery code"}</h2>${me.hasRecovery ? "<p>Your old code will stop working.</p>" : "<p>It lets you set a new password if you forget yours.</p>"}${passwordField()}${foot("Show my code")}`, async (f) => {
    const { recoveryCode } = await api("/api/recovery-code", "POST", { password: f.get("password") });
    me.hasRecovery = true;
    render();
    showRecovery(recoveryCode);
  }),
  "two-step": () => openSheet(`<h2>Turn on two-step login</h2><p>You'll need Google Authenticator, Apple's Passwords app, or another authenticator app. It shows a new 6-digit code every 30 seconds, and you'll type one when you log in.</p>${passwordField()}${foot("Continue")}`, async (f) => {
    const { secret, link } = await api("/api/two-step/start", "POST", { password: f.get("password") });
    const qr = qrcode(0, "M");
    qr.addData(link);
    qr.make();
    openSheet(`<h2>Add Payday to your app</h2>
      <p class="on-phone"><a class="secondary as-button" href="${esc(link)}">Open my authenticator app</a></p>
      <p><span class="on-phone">Or scan this from another screen.</span><span class="on-computer">Scan this with your phone, in the authenticator app.</span></p>
      <div class="qr">${qr.createSvgTag({ cellSize: 4, margin: 16, scalable: true })}</div>
      <details><summary>Type it in instead</summary><p class="soft">Add an account in your app, choose to enter a setup key, and use this.</p><p class="key" id="secret-text">${esc(secret.match(/.{4}/g).join(" "))}</p><button type="button" class="secondary" data-act="copy-secret">Copy</button></details>
      ${field("6-digit code from the app", `<input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" />`)}${foot("Turn on")}`, async (g) => {
      const { recoveryCode } = await api("/api/two-step/confirm", "POST", { code: g.get("code") });
      me.twoStep = true;
      if (recoveryCode) me.hasRecovery = true;
      render();
      if (recoveryCode) showRecovery(recoveryCode, "Two-step login is on");
      else { closeSheet(); toast("Two-step login is on"); }
    });
  }),
  "two-step-off": () => openSheet(`<h2>Turn off two-step login?</h2><p>Your password will be the only lock. You can also remove Payday from your authenticator app.</p>${passwordField()}${foot("Turn off")}`, async (f) => {
    await api("/api/two-step/off", "POST", { password: f.get("password") });
    me.twoStep = false;
    closeSheet();
    render();
    toast("Two-step login is off");
  }),
  "device-out": (id) => api(`/api/devices/${id}`, "DELETE").then(() => { toast("Device logged out"); return loadSecurity(); }).catch((error) => showError(error.message)),
  "devices-out": () => api("/api/devices", "DELETE").then(() => { toast("Logged out everywhere else"); return loadSecurity(); }).catch((error) => showError(error.message)),
  invite: async () => {
    try {
      const { code } = await api("/api/invites", "POST");
      // The code sits after the #, a part of the address that browsers never send to servers.
      openSheet(`<h2>Your invite</h2><p>Send this link to one person. It works once, for 14 days.</p><p class="key" id="secret-text">${esc(`${location.origin}/#invite=${code}`)}</p><p class="soft">It won't be shown again, but you can always make another.</p><div class="sheet-foot"><button type="button" class="secondary" data-act="copy-secret">Copy link</button><button class="primary">Done</button></div>`, () => {});
      loadSecurity();
    } catch (error) { toast(error.message); }
  },
  "notice-ok": () => api("/api/notice", "DELETE").then(() => { me.notice = null; render(); }).catch((error) => showError(error.message)),
  person: (id) => {
    const p = people.find((x) => x.id === id);
    openSheet(`<h2>${esc(p.email)}</h2><p class="soft">Joined ${new Date(p.joinedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</p>
      <div class="stack"><button type="button" class="secondary" data-act="person-reset" data-id="${esc(id)}">Make a password reset link</button>
      ${p.twoStep ? `<button type="button" class="secondary" data-act="person-two-step" data-id="${esc(id)}">Turn off two-step login</button>` : ""}
      <button type="button" class="link danger" data-act="person-remove" data-id="${esc(id)}">Remove this account</button></div>
      <div class="sheet-foot"><button type="button" class="secondary" data-sheet="close">Close</button></div>`, () => {});
  },
  "person-reset": (id) => {
    const p = people.find((x) => x.id === id);
    openSheet(`<h2>Reset link for ${esc(p.email)}</h2><p>It lets them choose a new password. You won't see it. Check it's really them asking before you send it.</p>${passwordField()}${foot("Make link")}`, async (f) => {
      const { code } = await api(`/api/people/${id}/reset-link`, "POST", { password: f.get("password") });
      openSheet(`<h2>Send this to ${esc(p.email)}</h2><p>It works once, for the next hour.</p><p class="key" id="secret-text">${esc(`${location.origin}/#reset=${code}`)}</p><p class="soft">${p.twoStep ? "They'll still need their two-step code to log in." : "They'll be logged out everywhere when they use it."}</p><div class="sheet-foot"><button type="button" class="secondary" data-act="copy-secret">Copy link</button><button class="primary">Done</button></div>`, () => {});
    });
  },
  "person-two-step": (id) => {
    const p = people.find((x) => x.id === id);
    openSheet(`<h2>Turn off two-step login?</h2><p>Only do this if ${esc(p.email)} has lost their phone and their recovery code. They'll be told in the app.</p>${passwordField()}${foot("Turn off")}`, async (f) => {
      await api(`/api/people/${id}/two-step-off`, "POST", { password: f.get("password") });
      closeSheet();
      toast("Two-step login is off for them");
      loadSecurity();
    });
  },
  "person-remove": (id) => {
    const p = people.find((x) => x.id === id);
    openSheet(`<h2>Remove ${esc(p.email)}?</h2><p>This deletes their account, budgets and spending for good. There's no undo.</p>${passwordField()}${foot("Remove account")}`, async (f) => {
      await api(`/api/people/${id}`, "DELETE", { password: f.get("password") });
      closeSheet();
      toast("Account removed");
      loadSecurity();
    });
  },
  "invite-drop": (id) => api(`/api/invites/${id}`, "DELETE").then(loadSecurity).catch((error) => showError(error.message)),
  "code-back": () => { codeStep(false); authError(""); $("#auth-form").password.value = ""; $("#auth-form").password.focus(); },
  forgot: () => {
    openSheet(`<h2>${$("#code-step").hidden ? "Set a new password" : "Use your recovery code"}</h2><p>${$("#code-step").hidden ? "You'll need the recovery code you saved from Settings." : "Lost your phone, or removed the app? The recovery code you saved gets you back in. You'll choose a new password too."}</p>
      ${field("Email", `<input name="email" type="email" autocomplete="username" value="${esc($("#auth-form").email.value)}" />`)}
      ${field("Recovery code", `<input name="recovery" autocomplete="off" autocapitalize="characters" spellcheck="false" />`)}
      ${passwordField("next", "New password", "new-password")}
      <p class="soft">This logs out all your devices and turns off two-step login.</p>${foot("Set password")}`, async (f) => {
      const { user, recoveryCode } = await api("/api/recover", "POST", { email: f.get("email"), recovery: f.get("recovery"), next: f.get("next") });
      await enter(user);
      showRecovery(recoveryCode, "Password changed. Here's your new recovery code");
    });
  },
};

// Someone opened a reset link.
function openReset(code) {
  openSheet(`<h2>Choose a new password</h2>${passwordField("next", "New password", "new-password")}<label class="check"><input type="checkbox" data-show-both /> Show password</label><p class="soft">You'll be logged out on your other devices.</p>${foot("Set password")}`, async (f) => {
    await api("/api/reset", "POST", { code, next: f.get("next") });
    history.replaceState(null, "", location.pathname);
    closeSheet();
    toast("Password set. Log in with it now.");
  });
}

// ---------- sheets (the pop-up forms) ----------
function openSheet(html, onSubmit) {
  const sheet = $("#sheet");
  sheet.innerHTML = `<form class="sheet" novalidate>${html}</form>`;
  $("form", sheet).onsubmit = (e) => {
    e.preventDefault();
    const show = (problem) => {
      let box = $(".error", sheet);
      if (!box) { box = Object.assign(document.createElement("p"), { className: "error" }); box.setAttribute("role", "alert"); $(".sheet-foot", sheet).before(box); }
      box.textContent = problem;
    };
    const result = onSubmit(new FormData(e.target));
    if (typeof result === "string") show(result);
    else if (result?.then) { // still checking with the server: keep the form open until it answers
      const button = $(".primary", sheet);
      button.disabled = true;
      result.catch((error) => { show(error.message); button.disabled = false; });
    } else sheet.close();
  };
  // Browsers focus the first box in a pop-up, which would open a phone's keyboard. Focus the title instead.
  if (!$("[autofocus]", sheet)) { const title = $("h2", sheet); title.tabIndex = -1; title.autofocus = true; }
  if (sheet.open) $("[autofocus]", sheet)?.focus();
  else sheet.showModal();
}
const foot = (label, remove = "") => `<div class="sheet-foot">${remove ? `<button type="button" class="link danger" data-sheet="delete">${remove}</button>` : ""}<button type="button" class="secondary" data-sheet="close">Cancel</button><button class="primary">${label}</button></div>`;
const closeSheet = () => $("#sheet").close();
$("#sheet").addEventListener("click", (e) => {
  if (e.target === $("#sheet") || e.target.closest("[data-sheet=close]")) closeSheet();
});
const onDelete = (fn) => { const b = $("#sheet [data-sheet=delete]"); if (b) b.onclick = () => { closeSheet(); fn(); }; };

const LISTS = {
  expenses: { type: "expense", date: "dueDate", noun: "bill", dateLabel: "Due" },
  incomes: { type: "income", date: "payDate", noun: "income", dateLabel: "Arrives" },
};
function editItem(listName, id) {
  const { type, date, noun, dateLabel: when } = LISTS[listName];
  const existing = budget[listName].find((i) => i.id === id);
  if (!existing && budget[listName].length >= 50) return toast("You can have up to 50 here.");
  const item = existing || { id: newId(), name: "", amount: 0, currency: budget.displayCurrency, recurring: "monthly", [date]: "", category: type === "income" && !payOf(budget) ? "paycheck" : "other" };
  openSheet(`<h2>${existing ? "Edit" : "Add"} ${noun}</h2>
    ${field("Name", `<input name="name" maxlength="80" value="${esc(item.name)}" ${existing ? "" : "autofocus"} />`)}
    <div class="pair">${field("Amount", moneyInput("amount", item.amount))}${field("Currency", currencySelect("currency", item.currency))}</div>
    ${when ? `<div class="grid2">${field(when, `<input type="date" name="date" value="${item[date]}" />`)}${field("Repeats", `<select name="recurring">${options(REPEATS, item.recurring)}</select>`)}</div>` : ""}
    ${type === "expense" ? field("Paid with", `<select name="paidWith">${options([["account", "Bank account"], ["credit", "Credit card"]], item.paidWith || "account")}</select>`, `<span id="paid-hint"></span>`) : ""}
    ${field("Category", `<select name="category">${catOptions(type, item.category)}</select>`, type === "income" ? "Payday follows your first Paycheck." : "")}
    ${foot(existing ? "Save" : `Add ${noun}`, existing ? "Delete" : "")}`, (f) => {
    const amount = amountOf(f.get("amount"));
    if (!amount && f.get("category") !== "paycheck") return "Enter an amount.";
    if (when && !f.get("date")) return "Pick a date, so Payday knows when to count it.";
    const next = { ...item, name: f.get("name").trim(), amount, currency: f.get("currency"), category: f.get("category") };
    if (type === "expense") next.paidWith = f.get("paidWith");
    if (when) { next[date] = f.get("date"); next.recurring = f.get("recurring"); }
    budget[listName] = existing ? budget[listName].map((i) => (i.id === item.id ? next : i)) : [...budget[listName], next];
    save();
  });
  if (type === "expense") {
    const sheet = $("#sheet");
    const hint = () => {
      const typed = $("[name=date]", sheet).value;
      const next = calc.nextOccurrence(typed, $("[name=recurring]", sheet).value, today()) || calc.parseYMD(typed);
      $("#paid-hint").textContent = $("[name=paidWith]", sheet).value !== "credit" ? ""
        : !calc.cardIsSet(budget) ? "Add your card's dates under Credit card, so Payday knows when this is paid. Until then it counts on its own date."
          : `For Due, use the day your card is charged.${next ? ` The ${dateLabel(next)} charge is paid with the card bill due ${dateLabel(calc.cardDueDate(budget, calc.ymd(next)))}.` : ""}`;
    };
    $("[name=paidWith]", sheet).addEventListener("change", hint);
    $("[name=date]", sheet).addEventListener("input", hint);
    $("[name=recurring]", sheet).addEventListener("change", hint);
    hint();
  }
  onDelete(() => {
    const before = budget[listName];
    budget[listName] = before.filter((i) => i.id !== item.id);
    save();
    toast(`${item.name || "Item"} deleted`, () => { budget[listName] = before; save(); });
  });
}

function editBalance() {
  const r = calc.calculate({ ...budget, balanceSetAt: "", balancePaidIds: [] }, counted, rates, today());
  // Only bills due today are uncertain: the balance may or may not already have them taken out.
  const due = r.upcoming.filter((e) => calc.daysBetween(today(), e.day) === 0);
  const now = calc.calculate(budget, counted, rates, today()).balanceNow;
  openSheet(`<h2>What's in your account now?</h2>
    ${field(`Balance (${budget.displayCurrency})`, moneyInput("balance", Math.max(0, calc.round2(now)), "autofocus"), "Use the number in your bank app. Payday keeps it up to date from here.")}
    ${due.length ? `<div data-checklist><p>Due today. Tick any that already show in that balance.</p>${due.length > 1 ? `<div class="check-row"><label><input type="checkbox" data-check-all /> <span class="soft">All of them</span></label></div>` : ""}${due.map((e) => `<div class="check-row"><label><input type="checkbox" data-check="${esc(e.id)}" /> ${esc(e.name || "Unnamed")} ${e.kind === "income" ? "+" : ""}${cash(e.amount)}</label></div>`).join("")}</div>` : ""}
    ${foot("Update balance")}`, (f) => {
    setBalance(amountOf(f.get("balance")), $$("#sheet [data-check]:checked").map((b) => b.dataset.check));
  });
  $("#sheet input").select();
}
function setBalance(amount, paidIds = []) {
  budget.currentBalance = amount;
  budget.balanceSetAt = nowText();
  budget.balancePaidIds = paidIds;
  save();
}

// ---------- spending ----------
async function addSpend(data, message) {
  try {
    const { item, balanceSetAt } = await api(at("/api/spending"), "POST", { ...data, now: nowText() });
    spending = [item, ...spending].sort((a, b) => b.spentAt.localeCompare(a.spentAt));
    if (balanceSetAt) budget.balanceSetAt = balanceSetAt;
    newest = item.id;
    showError("");
    render();
    toast(message || `Added ${cash(item.amount, item.currency)}`, () => removeSpend(item.id, true));
    return true;
  } catch (error) {
    showError(error.message);
    return false;
  }
}
async function removeSpend(id, quiet) {
  const item = spending.find((s) => s.id === id);
  try {
    await api(at(`/api/spending/${id}`), "DELETE");
    spending = spending.filter((s) => s.id !== id);
    render();
    if (!quiet) toast("Spending deleted", () => addSpend(item, "Put back"));
  } catch (error) {
    showError(error.message);
  }
}
function editSpend(id) {
  const item = spending.find((s) => s.id === id);
  const moneyIn = item.method === "deposit";
  const cardPay = item.method === "cardpay";
  const auto = sorter()({ ...item, category: "" });
  const matched = counted.find((s) => s.id === id)?.bill;
  const autoName = auto && category(budget, "expense", auto).name;
  openSheet(`<h2>${cardPay ? "Card bill payment" : moneyIn ? "Edit money in" : "Edit spending"}</h2>
    ${field(cardPay ? "Name" : moneyIn ? "From" : "On what?", `<input name="name" maxlength="80" value="${esc(item.name)}" />`)}
    ${field("Note (optional)", `<input name="note" maxlength="200" value="${esc(item.note || "")}" placeholder="What it was for" autocomplete="off" />`)}
    <div class="pair">${field("Amount", moneyInput("amount", item.amount))}${field("Currency", currencySelect("currency", item.currency))}</div>
    <div class="grid2">${field("Date", `<input type="date" name="date" value="${item.spentAt.slice(0, 10)}" max="${calc.ymd(today())}" />`)}${field("Time", `<input type="time" name="time" value="${item.spentAt.slice(11, 16)}" />`)}</div>
    ${cardPay ? `<input type="hidden" name="method" value="cardpay" />` : moneyIn ? (matched ? field("Count it as", `<select name="method">${options([["bill", `Your ${matched.name}`], ["deposit", "Extra money in"]], "bill")}</select>`, "It's already in your listed income, so it's counted once.") : `<input type="hidden" name="method" value="deposit" />`) : `${field("Category", `<select name="category">${options([["", autoName ? `Automatic (${autoName})` : "Not sorted"], ...categories(budget, "expense").map((c) => [c.id, c.name])], item.category)}</select>`, item.name ? "Your choice is remembered for this shop." : "")}
    ${budget.expenses.length ? field("Pays one of your bills?", `<select name="bill">${options([["", "No"], ...budget.expenses.map((b) => [b.id, b.name || "Unnamed"])], matched?.id || "")}</select>`, matched ? "So it isn't counted twice." : "Choose the bill and it's counted once. Card charges from this shop are then recognised each month.") : ""}
    ${field("Count it as", `<select name="method">${options([...Object.entries(METHOD_LABEL).filter(([id]) => id !== "bill" || item.method === "bill"), ...(budgets.length > 1 || item.method === "moved" ? [["moved", `Moved to ${budgetName(item.otherBudget) || "another budget"}, not spending`]] : [])], item.method)}</select>`)}
    ${field("Credit card payments", `<select name="installments">${options(Array.from({ length: 24 }, (_, i) => [i + 1, i ? `${i + 1} months` : "All at once"]), item.installments)}</select>`)}`}
    ${budgets.length > 1 ? field("Budget", `<select name="budget">${options(budgets.map((b) => [b.id, b.name]), budgetId)}</select>`) : ""}
    ${foot("Save", "Delete")}`, (f) => {
    const next = { ...item, name: f.get("name").trim(), note: f.get("note").trim(), amount: amountOf(f.get("amount")), currency: f.get("currency"), method: f.get("method"), installments: Number(f.get("installments")) || 1, category: f.get("category") || "" };
    // Leaving a matched purchase alone keeps the match. Changing it means "this isn't a bill".
    if (moneyIn && matched) Object.assign(next, next.method === "bill" ? { method: item.method, billId: item.billId } : { billId: "none" });
    const pays = f.get("bill");
    if (pays != null && pays !== (matched?.id || "")) {
      next.billId = pays || "none";
      if (pays && next.method === "bill") next.method = "account";
    }
    if (!next.amount) return "Enter an amount.";
    if (!f.get("date")) return "Pick a date.";
    const sameMinute = `${f.get("date")}T${f.get("time") || "12:00"}` === item.spentAt.slice(0, 16);
    if (!sameMinute) next.spentAt = `${f.get("date")}T${f.get("time") || "12:00"}:00`;
    const moveTo = f.get("budget");
    if (moveTo && moveTo !== budgetId) {
      // Bill matches and custom categories belong to the old budget, so they don't move with it.
      const moved = { ...next, billId: "", covers: [], category: budget.customExpenseCategories.some((c) => c.id === next.category) ? "" : next.category, method: next.method === "bill" ? "account" : next.method };
      api(at(`/api/spending/${id}`), "PUT", { ...moved, moveTo }).then(() => {
        spending = spending.filter((s) => s.id !== id);
        render();
        toast(`Moved to ${budgets.find((b) => b.id === moveTo).name}`);
      }).catch((error) => showError(error.message));
      return;
    }
    updateSpend(next).then(() => {
      if (pays && !counted.find((s) => s.id === id)?.bill) toast("That bill has no date close to this purchase, so it still counts as spending");
    }).catch((error) => showError(error.message));
  });
  onDelete(() => removeSpend(id));
}

// ---------- budgets ----------
// ---------- credit card ----------
function cardDates() {
  const days = (selected, first) => options([...first, ...Array.from({ length: 31 }, (_, i) => [i + 1, i === 30 ? "Last day" : `Day ${i + 1}`])], selected);
  openSheet(`<h2>Card dates</h2><p class="soft">Both are on your statement (결제일 and 이용기간).</p>
    ${field("Bill comes out on (결제일)", `<select name="payDay">${days(budget.cardPaymentDay, [[0, "Not set"]])}</select>`)}
    ${field("It covers spending up to", `<select name="closeDay">${days(budget.cardClosingDay, [])}</select>`)}
    ${field("Of which month", `<select name="closeMonth">${options([["prev", "The month before the bill"], ["same", "The same month as the bill"]], budget.cardClosingSameMonth ? "same" : "prev")}</select>`)}
    ${foot("Save")}`, (f) => {
    const [pay, close, same] = [Number(f.get("payDay")), Number(f.get("closeDay")), f.get("closeMonth") === "same"];
    if (pay && same && close >= pay) return "In the same month, spending has to stop before the bill comes out. Check the two days.";
    Object.assign(budget, { cardPaymentDay: pay, cardClosingDay: close, cardClosingSameMonth: same });
    save();
  });
}
// Ticks every bill charged to the card in one go.
function pickCardBills() {
  openSheet(`<h2>Bills paid by card</h2><p class="soft">Tick the ones charged to your credit card. They'll count when that card bill is due.</p>
    <div data-checklist><div class="check-row"><label><input type="checkbox" data-check-all /> <span class="soft">All bills</span></label></div>
    ${budget.expenses.map((b) => `<div class="check-row"><label><input type="checkbox" data-check="${esc(b.id)}"${b.paidWith === "credit" ? " checked" : ""} /><span class="text"><span>${esc(b.name || "Unnamed")}</span><span class="soft">${b.dueDate ? repeatLabel(b.recurring) : "No date yet"}</span></span><span class="num">${cash(b.amount, b.currency)}</span></label></div>`).join("")}</div>
    ${foot("Save")}`, () => {
    const before = budget.expenses;
    const on = new Set($$("#sheet [data-check]:checked").map((x) => x.dataset.check));
    budget.expenses = before.map((b) => ({ ...b, paidWith: on.has(b.id) ? "credit" : "account" }));
    save();
    toast(on.size ? `${plural(on.size, "bill")} moved to your card bills` : "No bills are paid by card", () => { budget.expenses = before; save(); });
  });
  syncCheckAll();
}
const findCardBill = (key) => calc.calculate(budget, counted, rates, today()).cardBills.find((b) => b.key === key);
function openCardBill(key) {
  const b = findCardBill(key);
  if (!b) return;
  const closed = b.closes < today();
  const typed = budget.cardStatements[key];
  const gap = b.statement ? b.amount - b.toCome + (b.paid - b.paidSince) - b.tracked : 0;
  const lines = [["Purchases in Payday", b.tracked]];
  if (b.statement) lines.push([cardFinal(b) ? "Your statement" : `Your card app, ${dateLabel(calc.parseYMD(typed.at))}`, b.statement.amount]);
  if (b.after) lines.push(["Bought since then", b.after]);
  if (b.toCome) lines.push(["Bills expected", b.toCome]);
  if (b.paidSince && !b.settled) lines.push([b.statement ? "Paid since then" : "Paid early", -b.paidSince]);
  const note = !b.statement || Math.abs(gap) < 1 ? "" : gap > 0
    ? `${cash(gap)} of this isn't in Payday's list. It could be something bought before you started, a fee, or a missed alert.`
    : `Payday's list is ${cash(-gap)} higher. Look for something cancelled, or bought on another card.`;
  const items = [...b.items].sort((x, y) => y.item.spentAt.localeCompare(x.item.spentAt));
  openSheet(`<h2>Card bill due ${dateLabel(b.due)}</h2><p class="soft">Covers ${dateLabel(b.from)} to ${dateLabel(b.closes)}.</p>
    <div class="sum">${lines.map(([l, v]) => `<span>${l}</span><span class="num">${v < 0 ? "−" : ""}${cash(Math.abs(v))}</span>`).join("")}<span class="total">${b.settled ? "Paid" : "Left to pay"}</span><span class="total num">${cash(cardTotal(b))}</span></div>
    ${note ? `<p class="soft">${note}</p>` : ""}
    ${b.settled ? "" : field(closed ? "Left to pay on your statement" : "Left to pay so far in your card app", moneyInput("amount", b.statement && typed.currency === budget.displayCurrency ? typed.amount : 0), closed ? "Payday uses this instead of its own total. Leave it empty to go back." : "Include anything bought before you used Payday. Later purchases are added, and later payments taken off.")}
    ${b.settled ? "" : `<button type="button" class="secondary" data-act="card-pay" data-id="${key}">${closed ? "Mark as paid" : "I paid some early"}</button>`}
    ${b.payments.map((p) => `<button type="button" class="row" data-act="edit-spend" data-id="${esc(p.id)}"><span class="text"><span>Payment</span><span class="soft">${dayLabel(calc.parseYMD(p.spentAt))}${p.covers?.length ? `, for ${plural(p.covers.length, "purchase")}` : ""}${p.source === "alert" ? ", from an alert" : ""}</span></span><span class="amount num">${cash(p.amount, p.currency)}</span></button>`).join("")}
    ${items.length ? `<h3 style="margin-top:18px">Purchases</h3>${items.map(({ item, share, part }) => `<button type="button" class="row" data-act="edit-spend" data-id="${esc(item.id)}"><span class="text"><span>${esc(item.name || "Spending")}</span><span class="soft">${[dayLabel(calc.parseYMD(item.spentAt)), item.installments > 1 ? `payment ${part} of ${item.installments}` : "", item.bill ? `your ${esc(item.bill.name)} bill` : "", b.covered.has(item.id) ? "paid early" : ""].filter(Boolean).join(", ")}</span></span><span class="amount num">${cash(share)}</span></button>`).join("")}` : ""}
    ${b.expected.length ? `<h3 style="margin-top:18px">Bills expected</h3><p class="soft">Each one is swapped for the real charge when your card alert arrives.</p>${[...b.expected].sort((x, y) => x.day - y.day).map(({ bill, day, share }) => `<button type="button" class="row" data-act="edit-bill" data-id="${esc(bill.id)}"><span class="text"><span>${esc(bill.name || "Unnamed")}</span><span class="soft">${dateLabel(day)}${day < today() ? ", no charge seen yet" : ""}</span></span><span class="amount num">${cash(share)}</span></button>`).join("")}` : ""}
    ${b.settled ? `<div class="sheet-foot"><button type="button" class="primary" data-sheet="close">Close</button></div>` : foot("Save")}`, (f) => {
    const amount = amountOf(f.get("amount"));
    if (amount && !(b.statement && typed.amount === amount && cardFinal(b) === closed)) budget.cardStatements[key] = { amount, currency: budget.displayCurrency, at: nowText() };
    else if (!amount) delete budget.cardStatements[key];
    save();
  });
}
// Paying a card bill, or part of one early (선결제): tick the purchases you paid for, or type an amount.
function payCardBill(key) {
  const b = findCardBill(key);
  const closed = b.closes < today();
  const cents = (n) => Math.round(n * 100) / 100;
  const open = b.items.filter(({ item }) => !b.covered.has(item.id)).sort((x, y) => y.item.spentAt.localeCompare(x.item.spentAt));
  const shares = new Map(open.map(({ item, share }) => [item.id, share]));
  let picking = open.length > 0 && !closed; // after closing, people usually pay the whole thing
  const day = calc.ymd(b.due < today() ? b.due : today());
  openSheet(`<h2>${closed ? "Mark as paid" : "Paid early"}</h2><p class="soft">For the card bill due ${dateLabel(b.due)}. It comes off your balance, unless you've updated your balance since.</p>
    ${open.length ? `<div class="segment" role="group" aria-label="What did you pay?"><button type="button" data-pay="pick">Certain purchases</button><button type="button" data-pay="amount">${closed ? "Whole bill" : "An amount"}</button></div>
    <div data-pay-panel="pick" data-checklist><div class="check-row"><label><input type="checkbox" data-check-all /><span class="soft">All of them</span></label></div>
      ${open.map(({ item, share, part }) => `<div class="check-row"><label><input type="checkbox" data-check="${esc(item.id)}" /><span class="text"><span>${esc(item.name || "Spending")}</span><span class="soft">${dayLabel(calc.parseYMD(item.spentAt))}${item.installments > 1 ? `, payment ${part} of ${item.installments}` : ""}</span></span><span class="num">${cash(share)}</span></label></div>`).join("")}</div>` : ""}
    <div data-pay-panel="amount">${field(`Amount (${budget.displayCurrency})`, moneyInput("amount", closed ? cents(b.remaining) : 0))}</div>
    ${field("Date you paid", `<input type="date" name="date" value="${day}" max="${calc.ymd(today())}" />`)}${foot("Save")}`, (f) => {
    const covers = picking ? $$("#sheet [data-check]:checked").map((x) => x.dataset.check) : [];
    const amount = picking ? cents(covers.reduce((sum, id) => sum + shares.get(id), 0)) : amountOf(f.get("amount"));
    if (!amount) return picking ? "Tick what you paid for." : "Enter an amount.";
    if (!f.get("date")) return "Pick a date.";
    const paidDay = f.get("date");
    // The bank's alert may have got here first. Then this only says what it was for.
    const alert = b.payments.find((p) => p.source === "alert" && !p.covers?.length && p.amount === amount && p.currency === budget.displayCurrency && Math.abs(calc.daysBetween(calc.parseYMD(p.spentAt), calc.parseYMD(paidDay))) <= 1);
    if (alert) {
      const mine = spending.find((s) => s.id === alert.id);
      updateSpend({ ...mine, billId: key, covers }).then(() => toast("Matched to the payment your bank reported")).catch((error) => showError(error.message));
      return;
    }
    addSpend({ amount, name: "Card bill payment", method: "cardpay", currency: budget.displayCurrency, billId: key, covers, spentAt: paidDay === calc.ymd(today()) ? nowText() : `${paidDay}T12:00:00` }, `Marked ${cash(amount)} as paid`);
  });
  const sheet = $("#sheet");
  const draw = () => {
    $$("[data-pay]", sheet).forEach((x) => x.setAttribute("aria-pressed", String((x.dataset.pay === "pick") === picking)));
    $$("[data-pay-panel]", sheet).forEach((x) => { x.hidden = (x.dataset.payPanel === "pick") !== picking; });
    const total = $$("[data-check]:checked", sheet).reduce((sum, x) => sum + shares.get(x.dataset.check), 0);
    $(".sheet-foot .primary", sheet).textContent = picking && total ? `Mark ${cash(total)} as paid` : "Save";
  };
  $$("[data-pay]", sheet).forEach((x) => { x.onclick = () => { picking = x.dataset.pay === "pick"; draw(); }; });
  $("form", sheet).addEventListener("change", () => setTimeout(draw)); // after "all" and Shift-click have ticked the rest
  draw();
}

// The budget menu: tap one to switch. Adding and editing are rarer, so they sit underneath.
const CHECK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;
function budgetMenu(open = $("#budget-menu").hidden, focus = false) {
  const menu = $("#budget-menu");
  const button = $("#budget-switch");
  if (!open) return closeMenu(button, menu, focus);
  menu.innerHTML = `<div class="menu-list">${budgets.map((b) => `<button type="button" role="menuitemradio" aria-checked="${b.id === budgetId}" data-act="open-budget" data-id="${esc(b.id)}"><span>${esc(b.name)}</span>${b.id === budgetId ? CHECK : ""}</button>`).join("")}</div>
    <div class="menu-foot"><button type="button" role="menuitem" data-act="add-budget">Add a budget</button><button type="button" role="menuitem" data-act="manage-budgets">${budgets.length > 1 ? "Edit budgets" : "Rename this budget"}</button></div>`;
  menu.hidden = false;
  button.setAttribute("aria-expanded", "true");
  // Line up with the button, but slide left if that would run off the screen.
  menu.style.left = "0";
  const over = menu.getBoundingClientRect().right - (document.documentElement.clientWidth - 16);
  if (over > 0) menu.style.left = `${-over}px`;
  const current = $("[aria-checked=true]", menu);
  current.scrollIntoView({ block: "nearest" });
  if (focus) current.focus();
}
// Both menus at the top work the same way: any tap outside closes them, and so does choosing something.
function closeMenu(button, menu, focus = false) {
  if (focus) button.focus();
  menu.hidden = true;
  button.setAttribute("aria-expanded", "false");
}
const MENUS = [["#budget-switch", "#budget-menu", budgetMenu], ["#bell", "#bell-menu", bellMenu]];
document.addEventListener("click", (e) => {
  for (const [button, menu] of MENUS) if (!$(menu).hidden && !e.target.closest(button) && !e.target.closest(`${menu} h2, ${menu} .empty`)) setTimeout(() => closeMenu($(button), $(menu)));
}, true);
document.addEventListener("keydown", (e) => {
  for (const [button, menu, toggle] of MENUS) {
    if (e.target === $(button) && e.key === "ArrowDown") { e.preventDefault(); return toggle(true, true); }
    if ($(menu).hidden) continue;
    if (e.key === "Escape") { e.preventDefault(); return closeMenu($(button), $(menu), true); }
    if (e.key === "Tab") return closeMenu($(button), $(menu));
    const items = $$(`${menu} button`);
    const at = items.indexOf(document.activeElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[e.key];
    if (to === undefined || !items.length) continue;
    e.preventDefault();
    return items[(to + items.length) % items.length].focus();
  }
});
function manageBudgets() {
  if (budgets.length === 1) return editBudget(budgetId);
  openSheet(`<h2>Edit budgets</h2><p class="soft">Tap one to rename or delete it.</p>
    <div>${budgets.map((b) => `<button type="button" class="row" data-act="edit-budget" data-id="${esc(b.id)}"><span class="text"><span>${esc(b.name)}</span></span></button>`).join("")}</div>
    <div class="sheet-foot"><button type="button" class="primary" data-sheet="close">Done</button></div>`, () => {});
}
function addBudget() {
  openSheet(`<h2>Add budget</h2>
    ${field("Name", `<input name="name" maxlength="40" placeholder="Holiday, shared home, side work…" autofocus />`)}
    ${field("Start with", `<select name="start">${options([["", "Nothing, set it up fresh"], ["copy", `Payday, bills and settings from ${budgets.find((b) => b.id === budgetId).name}`]], "")}</select>`)}
    ${foot("Add budget")}`, (f) => {
    const name = f.get("name").trim();
    if (!name) return "Give the budget a name.";
    // The balance isn't copied: it's a different pot of money.
    const copy = f.get("start") ? { ...budget, currentBalance: 0, balanceSetAt: null, balancePaidIds: [], previewLeftover: false } : null;
    return (async () => {
      const { budget: made } = await api("/api/budgets", "POST", { name });
      if (copy) await api(at("/api/budget", made.id), "PUT", copy);
      closeSheet();
      if (await openBudget(made.id)) { go("today"); toast(`${name} added`); }
    })();
  });
}
function editBudget(id) {
  const one = budgets.find((b) => b.id === id);
  openSheet(`<h2>Edit budget</h2>${field("Name", `<input name="name" maxlength="40" value="${esc(one.name)}" />`)}
    ${id === "main" ? `<p class="soft">This is your first budget, so it can't be deleted. You can clear it in Settings.</p>` : ""}
    ${foot("Save", id === "main" ? "" : "Delete")}`, (f) => {
    const name = f.get("name").trim();
    if (!name) return "Give the budget a name.";
    return api(`/api/budgets/${id}`, "PUT", { name }).then(() => { one.name = name; closeSheet(); render(); });
  });
  // There's no undo for this, so it asks first.
  onDelete(() => openSheet(`<h2>Delete ${esc(one.name)}?</h2><p>This deletes its balance, bills and spending. It can't be undone.${keyFor(id) ? " The phone alerts connected to it will stop too." : ""}</p>${foot(`Delete ${esc(one.name)}`)}`, async () => {
    if (id === budgetId && !(await openBudget("main"))) return;
    await api(`/api/budgets/${id}`, "DELETE");
    budgets = budgets.filter((b) => b.id !== id);
    alertKeys = alertKeys.filter((k) => k.budgetId !== id);
    closeSheet();
    render();
    toast(`${one.name} deleted`);
  }));
}

// ---------- one-tap buttons ----------
async function tapToAdd(u, el) {
  el.disabled = true; // a double tap shouldn't add it twice
  const item = { amount: u.amount, name: u.name, currency: u.currency, method: u.method, category: "", installments: 1, spentAt: chosenTime() };
  if (await addSpend(item, addedMessage(item) || `Added ${u.name}, ${cash(u.amount, u.currency)}`)) $("#quick [name=when]").value = calc.ymd(today());
  el.disabled = false;
}
function editButtons() {
  const mine = budget.quickButtons;
  const often = repeats(counted, calc.ymd(calc.addDays(today(), -90))).filter((u) => !mine.some((m) => m.name.toLowerCase() === u.name.toLowerCase() && m.amount === u.amount));
  openSheet(`<h2>One-tap buttons</h2><p class="soft">Tap one on Today to add that spending straight away. Drag to change the order.</p>
    <div data-edit-list="buttons">${mine.map((b) => `<div class="edit-row" data-id="${esc(b.id)}">${HANDLE}<button type="button" class="row" data-act="quick-one" data-id="${esc(b.id)}"><span class="text"><span>${esc(b.name)}</span><span class="soft">${METHOD_LABEL[b.method]}</span></span><span class="amount num">${b.amount ? cash(b.amount, b.currency) : "You type it"}</span></button></div>`).join("") || `<p class="empty">You haven't made any yet.</p>`}</div>
    ${mine.length < 12 ? `<button type="button" class="secondary" data-act="quick-one">Add a button</button>` : `<p class="soft">That's the most you can have, 12.</p>`}
    ${often.length ? `<div><h3>You add these often</h3>${often.map((u) => `<div class="row"><span class="text"><span>${esc(u.name)}</span></span><span class="amount num">${cash(u.amount, u.currency)}</span>${mine.length < 12 ? `<button type="button" class="link" data-act="quick-keep" data-id="${esc(u.id)}">Keep</button>` : ""}</div>`).join("")}</div>` : ""}
    <label class="check"><input type="checkbox" data-repeats${budget.hideRepeats ? "" : " checked"} /> Also show things I add often</label>
    <div class="sheet-foot"><button class="primary">Done</button></div>`, () => {});
}
function editButton(id) {
  const existing = budget.quickButtons.find((b) => b.id === id);
  const b = existing || { id: newId(), name: "", amount: 0, currency: budget.displayCurrency, method: "account" };
  openSheet(`<h2>${existing ? "Edit" : "Add"} button</h2>
    ${field("Name", `<input name="name" maxlength="80" value="${esc(b.name)}" placeholder="Bus, lunch, coffee…" ${existing ? "" : "autofocus"} />`)}
    <div class="pair">${field("Amount", moneyInput("amount", b.amount))}${field("Currency", currencySelect("currency", b.currency))}</div>
    <p class="soft">Leave the amount empty if it changes. The button will fill in the name and you type the price.</p>
    ${field("Paid with", `<select name="method">${options([["account", METHOD_LABEL.account], ["credit", METHOD_LABEL.credit]], b.method)}</select>`)}
    ${foot(existing ? "Save" : "Add button", existing ? "Delete" : "")}`, (f) => {
    const name = f.get("name").trim();
    if (!name) return "Give the button a name.";
    const next = { ...b, name, amount: amountOf(f.get("amount")), currency: f.get("currency"), method: f.get("method") };
    budget.quickButtons = existing ? budget.quickButtons.map((x) => (x.id === b.id ? next : x)) : [...budget.quickButtons, next];
    save();
    setTimeout(editButtons); // back to the list once this form has closed
  });
  onDelete(() => {
    const before = budget.quickButtons;
    budget.quickButtons = before.filter((x) => x.id !== b.id);
    save();
    toast(`${b.name} button deleted`, () => { budget.quickButtons = before; save(); });
  });
}

// ---------- categories ----------
function editCategories(type) {
  openSheet(`<h2>${type === "income" ? "Income categories" : "Categories"}</h2><p class="soft">${type === "income" ? "" : "Used for your bills and your spending. "}Drag to change the order. You can rename or delete the ones you've added.</p>
    <div data-edit-list>${categories(budget, type).map((c) => `<div class="edit-row" data-id="${esc(c.id)}">${HANDLE}<span class="dot" style="--cat:${esc(c.color)}"></span><span style="flex:1;padding:8px">${esc(c.name)}</span>${c.custom ? `<button type="button" class="link" data-act="edit-cat" data-type="${type}" data-id="${esc(c.id)}">Edit</button>` : ""}</div>`).join("")}</div>
    <button type="button" class="secondary" data-act="edit-cat" data-type="${type}">Add category</button>
    <div class="sheet-foot"><button class="primary">Done</button></div>`, () => {});
}
function editCategory(type, id) {
  const key = customKey(type);
  const existing = budget[key].find((c) => c.id === id);
  if (!existing && budget[key].length >= 40) return toast("You can add up to 40 categories.");
  const colour = existing?.color || freshColor(budget[key]);
  const colours = SWATCHES.includes(colour) ? SWATCHES : [colour, ...SWATCHES];
  openSheet(`<h2>${existing ? "Edit" : "Add"} category</h2>${field("Name", `<input name="name" maxlength="32" value="${esc(existing?.name || "")}" autofocus />`)}
    <div class="swatches" role="radiogroup" aria-label="Colour">${colours.map((c) => `<label><input type="radio" name="color" value="${c}" aria-label="${c}"${c === colour ? " checked" : ""} /><i style="background:${c}"></i></label>`).join("")}</div>
    ${foot(existing ? "Save" : "Add category", existing ? "Delete" : "")}`, (f) => {
    const name = f.get("name").trim();
    if (!name) return "Enter a name.";
    const next = { id: existing?.id || `c_${newId().slice(0, 13)}`, name, color: f.get("color") };
    budget[key] = existing ? budget[key].map((c) => (c.id === id ? next : c)) : [...budget[key], next];
    save();
  });
  onDelete(() => {
    const before = structuredClone(budget);
    toast(`${existing.name} deleted. What was in it is now in Other`, () => { budget = before; save(); });
    budget[key] = budget[key].filter((c) => c.id !== id);
    for (const list of [type === "income" ? budget.incomes : budget.expenses]) list.forEach((i) => { if (i.category === id) i.category = "other"; });
    save();
  });
}

// ---------- dragging ----------
makeSortable($("#screen-bills"), {
  itemSelector: ".bill-row",
  listSelector: ".bill-list",
  keyOf: (row) => row.dataset.id,
  onDrop: ({ list }) => {
    const key = list.dataset.type === "income" ? "incomes" : "expenses";
    const next = [];
    $$(`#screen-bills .bill-list[data-type="${list.dataset.type}"]`).forEach((l) => $$(".bill-row", l).forEach((row) => {
      const item = budget[key].find((x) => x.id === row.dataset.id);
      if (item) next.push({ ...item, category: l.dataset.group });
    }));
    // An income dropped on a bill category (or the reverse) goes back where it came from.
    if (next.length === budget[key].length) budget[key] = next;
    save();
  },
});
makeSortable($("#sheet"), {
  itemSelector: ".edit-row",
  listSelector: "[data-edit-list]",
  keyOf: (row) => row.dataset.id,
  onDrop: ({ list }) => {
    if (list.dataset.editList === "buttons") {
      const order = $$(".edit-row", list).map((row) => row.dataset.id);
      budget.quickButtons.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
      return save();
    }
    const type = $("#sheet [data-act=edit-cat]")?.dataset.type;
    if (!type) return;
    budget[orderKey(type)] = $$(".edit-row", list).map((r) => r.dataset.id);
    save();
  },
});

// ---------- clicks ----------
const actions = {
  "retry-save": () => sendSave(),
  balance: editBalance,
  "pay-ok": () => {
    const { newPay } = calc.calculate(budget, counted, rates, today());
    if (newPay) setBalance(calc.round2(Math.max(0, newPay.balance)), newPay.paidIds);
  },
  "balance-ok": () => setBalance(budget.currentBalance),
  "edit-spend": (id) => editSpend(id),
  "quick-button": (id, el) => {
    const b = budget.quickButtons.find((x) => x.id === id);
    if (b.amount) return tapToAdd(b, el);
    // No set price: fill in the name and let the person type the amount.
    const form = $("#quick");
    form.name.value = b.name;
    method = b.method;
    $$("[data-method]").forEach((m) => m.setAttribute("aria-pressed", String(m.dataset.method === method)));
    form.amount.focus();
  },
  repeat: (id, el) => tapToAdd(spending.find((s) => s.id === id), el),
  "quick-edit": () => editButtons(),
  "quick-one": (id) => editButton(id),
  "quick-keep": (id) => {
    const u = spending.find((s) => s.id === id);
    budget.quickButtons = [...budget.quickButtons, { id: newId(), name: u.name, amount: u.amount, currency: u.currency, method: u.method === "credit" ? "credit" : "account" }];
    save();
    editButtons();
  },
  month: (id, el) => {
    const at = calc.parseYMD(`${month}-01`);
    month = monthOf(new Date(at.getFullYear(), at.getMonth() + Number(el.dataset.step), 1));
    openCategories.clear();
    render();
  },
  password: () => {
    openSheet(`<h2>Change password</h2><input type="email" autocomplete="username" value="${esc(email)}" hidden />
      ${field("Current password", `<input name="current" type="password" autocomplete="current-password" />`)}
      ${field("New password", `<input name="next" type="password" autocomplete="new-password" />`, "At least 8 characters.")}
      <label class="check"><input type="checkbox" data-show-both /> Show passwords</label>
      <p class="soft">Your other devices will be logged out.</p>${foot("Change password")}`, (f) => {
      if (!f.get("current")) return "Enter your current password.";
      if (f.get("next").length < 8) return "Use at least 8 characters for your new password.";
      return api("/api/password", "POST", { current: f.get("current"), next: f.get("next") }).then(() => { closeSheet(); toast("Password changed"); loadSecurity(); });
    });
  },
  "go-spending": () => go("spending"),
  "go-bills": () => go("bills"),
  "is-bill": (id, el) => {
    const item = spending.find((s) => s.id === id);
    const bill = budget.expenses.find((b) => b.id === el.dataset.bill);
    const before = bill.amount;
    updateSpend({ ...item, billId: bill.id }).then(() => {
      if (item.amount !== before && item.currency === bill.currency) { bill.amount = item.amount; save(); }
      toast(`Counted as your ${bill.name} bill`, () => {
        if (bill.amount !== before) { bill.amount = before; save(); }
        updateSpend(item).catch((error) => showError(error.message));
      });
    }).catch((error) => showError(error.message));
  },
  "is-income": (id, el) => {
    updateSpend({ ...spending.find((s) => s.id === id), billId: el.dataset.bill }).catch((error) => showError(error.message));
  },
  "not-bill": (id) => {
    updateSpend({ ...spending.find((s) => s.id === id), billId: "none" }).catch((error) => showError(error.message));
  },
  "card-dates": cardDates,
  "card-bill": (id) => openCardBill(id),
  "card-pay": (id) => payCardBill(id),
  "card-picks": () => pickCardBills(),
  "card-ok": (id) => { const b = findCardBill(id); budget.cardStatements[id] = { amount: Math.round(b.remaining * 100) / 100, currency: budget.displayCurrency, at: nowText() }; save(); },
  "go-alerts": () => go("setup"),
  "setup-phone": (id) => { remember("paydayPhone", id); render(); },
  notices: (id, el, e) => bellMenu(undefined, e.detail === 0),
  skipped: showSkipped,
  "skip-drop": async (id) => { await api(`/api/unread/${id}`, "DELETE").catch(() => {}); skipped = skipped.filter((u) => u.id !== id); render(); showSkipped(); },
  "go-check": () => { go("settings"); $("#alerts textarea").scrollIntoView({ block: "center" }); $("#alerts textarea").focus(); },
  "copy-prompt": async () => {
    const app = $("#setup-app");
    if (!app.value.trim()) { app.focus(); return toast("Type your bank app's name first."); }
    try { await navigator.clipboard.writeText($("#prompt").textContent); toast("Prompt copied"); } catch { getSelection().selectAllChildren($("#prompt")); toast("Selected. Copy it from here."); }
  },
  "check-phone": () => checkPhone(true),
  "add-bill": () => editItem("expenses"),
  "edit-bill": (id) => editItem("expenses", id),
  "add-income": () => editItem("incomes"),
  "edit-income": (id) => editItem("incomes", id),
  budgets: (id, el, e) => budgetMenu(undefined, e.detail === 0), // detail is 0 when opened from the keyboard
  "manage-budgets": manageBudgets,
  "open-budget": async (id) => { closeSheet(); if (await openBudget(id)) scrollTo(0, 0); },
  "add-budget": addBudget,
  "edit-budget": (id) => editBudget(id),
  cats: (id, el) => editCategories(el.dataset.type),
  "edit-cat": (id, el) => editCategory(el.dataset.type, id),
  "unread-drop": async (id) => { await api(`/api/unread/${id}`, "DELETE").catch(() => {}); unread = unread.filter((u) => u.id !== id); skipped = skipped.filter((u) => u.id !== id); render(); },
  "unread-add": (id) => {
    const alert = [...unread, ...skipped].find((u) => u.id === id);
    openSheet(`<h2>Add this alert</h2><p class="soft">${esc(alert.body)}</p>${field("Amount", moneyInput("amount", 0, "autofocus"))}${field("On what?", `<input name="name" maxlength="80" />`)}${field("Count it as", `<select name="method">${options([...Object.entries(METHOD_LABEL), ["deposit", "Money in"]], method)}</select>`)}${foot("Add")}`, (f) => {
      const amount = amountOf(f.get("amount"));
      if (!amount) return "Enter an amount.";
      addSpend({ amount, name: f.get("name"), method: f.get("method"), currency: "KRW", spentAt: alert.receivedAt }).then((ok) => ok && actions["unread-drop"](id));
    });
  },
  "make-key": async () => {
    const id = budgetId; // you could switch budgets while this is on its way
    if (keyFor(id) && !confirmSheet("make-key", "Make a new key?", "Phones using this budget's old key will stop sending alerts until you update them. Other budgets aren't affected.", "Make new key")) return;
    try {
      const { key } = await api(at("/api/alert-key", id), "POST");
      fresh = { budgetId: id, key };
      alertKeys = [...alertKeys.filter((k) => k.budgetId !== id), { budgetId: id, createdAt: new Date().toISOString(), lastUsedAt: null }];
      render();
    } catch (error) { toast(error.message); }
  },
  "copy-key": async () => {
    try { await navigator.clipboard.writeText(`Bearer ${fresh.key}`); toast("Key copied"); } catch { getSelection().selectAllChildren($("#key")); toast("Selected. Copy it from here."); }
  },
  "drop-key": async () => {
    if (!confirmSheet("drop-key", "Disconnect phones?", "New alerts won't be added to this budget. Spending already here stays.", "Disconnect")) return;
    const id = budgetId;
    try { await api(at("/api/alert-key", id), "DELETE"); alertKeys = alertKeys.filter((k) => k.budgetId !== id); if (fresh?.budgetId === id) fresh = null; render(); } catch (error) { toast(error.message); }
  },
  export: () => {
    const file = new Blob([JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), data: budget, spending }, null, 2)], { type: "application/json" });
    const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: `payday-backup-${calc.ymd(today())}.json` });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  },
  import: () => {
    openSheet(`<h2>Restore a backup</h2><p class="soft">This replaces your balance, bills and settings. Your spending list stays as it is.</p>${field("Backup file", `<input type="file" name="file" accept=".json,application/json" />`)}${field("Or paste its text", `<textarea name="text"></textarea>`)}${foot("Check backup")}`, (f) => {
      const read = async () => (f.get("file")?.size ? f.get("file").text() : f.get("text"));
      read().then((content) => {
        const next = readBackup(content);
        openSheet(`<h2>Replace your budget with this?</h2><div class="sum"><span>Balance</span><span class="num">${cash(next.currentBalance, next.displayCurrency)}</span><span>Bills</span><span>${next.expenses.length}</span><span>Income</span><span>${next.incomes.length}</span></div>${foot("Replace my budget")}`, () => {
          const before = budget;
          // A backup without a date for its balance starts counting from now.
          budget = { ...next, balanceSetAt: next.balanceSetAt || nowText() };
          save();
          toast("Backup restored", () => { budget = before; save(); });
        });
      }).catch((error) => toast(error.message));
    });
  },
  reset: () => {
    openSheet(`<h2>Clear ${esc(budgets.find((b) => b.id === budgetId).name)}?</h2><p>This removes your balance, payday, bills and goals from your account. Download a backup first if you might want them again. Your spending list stays.</p>${foot("Clear budget")}`, () => {
      const before = budget;
      budget = cleanBudget({ balanceSetAt: nowText() });
      save();
      toast("Budget cleared", () => { budget = before; save(); });
    });
  },
  logout: async () => {
    if (dirty) await sendSave();
    await api("/api/logout", "POST").catch(() => {});
    location.reload();
  },
  "leave-demo": () => location.reload(),
};
// Returns true only on the second pass, after the person has pressed the confirm button.
let confirmed = "";
function confirmSheet(action, title, message, label) {
  if (confirmed === action) { confirmed = ""; return true; }
  openSheet(`<h2>${title}</h2><p>${message}</p>${foot(label)}`, () => { confirmed = action; setTimeout(actions[action]); });
  return false;
}

document.addEventListener("click", (e) => {
  const target = e.target.closest("[data-act], [data-screen], [data-method], [data-theme-pick], [data-auth]");
  if (!target) return;
  const d = target.dataset;
  if (d.act) (actions[d.act] || securityActions[d.act])(d.id, target, e);
  else if (d.screen) go(d.screen);
  else if (d.method) { method = d.method; remember("paydayMethod", method); $$("[data-method]").forEach((b) => b.setAttribute("aria-pressed", String(b === target))); }
  else if (d.themePick) { remember("paydayTheme", d.themePick); applyTheme(); render(); }
  else setAuth(d.auth);
});
function applyTheme() {
  const choice = remembered("paydayTheme") || "system";
  const dark = choice === "dark" || (choice !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme);

// Put commas in money boxes as you type, keeping the cursor where it was.
document.addEventListener("input", (e) => {
  if (!e.target.matches("[data-money]")) return;
  const input = e.target;
  const fromEnd = input.value.length - input.selectionEnd;
  const [whole, ...rest] = input.value.replace(/[^\d.]/g, "").split(".");
  input.value = (whole ? BigInt(whole.slice(0, 13)).toLocaleString("en-US") : rest.length ? "0" : "") + (rest.length ? `.${rest.join("").slice(0, 2)}` : "");
  const at = Math.max(0, input.value.length - fromEnd);
  input.setSelectionRange(at, at);
});
document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.matches("[data-check], [data-check-all]")) return applyChecks(t);
  if (t.matches("[data-show-both]")) return $$("#sheet [name=current], #sheet [name=next]").forEach((i) => { i.type = t.checked ? "text" : "password"; });
  if (t.matches("[data-repeats]")) { budget.hideRepeats = !t.checked; return save(); }
  if (t.dataset.sort) {
    const item = spending.find((s) => s.id === t.dataset.sort);
    updateSpend({ ...item, category: t.value }).then(() => toast(`${item.name || "Spending"} is now in ${category(budget, "expense", t.value).name}`, () => updateSpend({ ...item, category: "" }))).catch((error) => { t.value = ""; showError(error.message); });
    return;
  }
  if (t.dataset.override) {
    const bill = budget.expenses.find((b) => b.id === t.dataset.override);
    const amount = amountOf(t.value);
    if (amount === bill.amount) delete budget.previewExpenseOverrides[bill.id];
    else budget.previewExpenseOverrides[bill.id] = { amount };
    return setTimeout(save); // let Tab move to the next box before redrawing
  }
  if (t.matches("[data-leftover]")) { budget.previewLeftover = t.checked; return save(); }
  if (t.id === "digits") { budget.checkCardDigits = t.value.replace(/\D/g, ""); return setTimeout(save); }
  const form = t.closest("#screen-settings [data-form]");
  if (form && settingsForms[form.dataset.form]) { settingsForms[form.dataset.form](new FormData(form)); setTimeout(save); }
});

// First-time setup, and "when's the next payday?" for pay that doesn't repeat.
function setPay(date, repeat, amount) {
  const old = payOf(budget);
  const pay = { ...(old || { id: newId(), name: "Pay", amount: 0, currency: budget.displayCurrency, category: "paycheck" }), payDate: date, recurring: repeat };
  if (amount) pay.amount = amount;
  budget.incomes = old ? budget.incomes.map((i) => (i === old ? pay : i)) : [pay, ...budget.incomes];
  budget.interval = 1;
}
const settingsForms = {
  currency: (f) => { budget.displayCurrency = f.get("currency"); },
  goals: (f) => {
    budget.savingsGoalEnabled = f.has("savingsOn");
    if (f.has("savings")) budget.savingsGoal = amountOf(f.get("savings"));
    budget.dailyTargetEnabled = f.has("targetOn");
    if (f.has("target")) { budget.dailyTarget = amountOf(f.get("target")); budget.targetPeriod = f.get("period"); }
  },
};

document.addEventListener("submit", async (e) => {
  const form = e.target;
  if (form.closest("#sheet")) return;
  e.preventDefault();
  const f = new FormData(form);
  if (form.id === "quick") {
    const amount = amountOf(f.get("amount"));
    if (!amount) return form.amount.focus();
    const button = $(".primary", form);
    button.disabled = true;
    const item = { amount, name: f.get("name"), method, category: "", currency: budget.displayCurrency, installments: 1, spentAt: chosenTime() };
    const ok = await addSpend(item, addedMessage(item));
    button.disabled = false;
    if (ok) form.reset();
  } else if (form.dataset.form === "setup") {
    const date = f.get("date");
    if (!date || calc.parseYMD(date) <= today()) { form.date.focus(); return toast("Pick a payday after today."); }
    setPay(date, f.get("repeat"), amountOf(f.get("pay")));
    setBalance(amountOf(f.get("balance")));
  } else if (form.dataset.form === "new-period") {
    if (!f.get("balance")) return form.balance.focus();
    setBalance(amountOf(f.get("balance")));
  } else if (form.dataset.form === "try-alert") {
    tryAlert(f.get("text"));
  } else if (form.id === "auth-form") submitAuth(f);
});

const SKIPPED = {
  declined: "The payment was declined.",
  bank: "A check card payment that sends its own alert, or a move between your own savings.",
  "card bill": "A card bill payment. Add your card dates in Pay & bills and Payday will count these.",
  notice: "A notice or advert, not a payment.",
  "not a payment": "It doesn't look like a payment.",
};
function showSkipped() {
  openSheet(`<h2>Skipped alerts</h2><p class="soft">Payday got these and left them out. They're kept for 30 days. Security codes are never kept.</p>
    ${skipped.length ? skipped.map((u) => `<div class="skipped"><p>${esc(u.body)}</p><p class="soft">${ago(new Date(`${u.receivedAt}+09:00`).toISOString())}. ${esc(SKIPPED[u.reason] || "")}</p><div class="actions"><button type="button" class="secondary" data-act="unread-add" data-id="${esc(u.id)}">Add it</button><button type="button" class="link" data-act="skip-drop" data-id="${esc(u.id)}">Remove</button></div></div>`).join("") : `<p class="empty">Nothing here.</p>`}
    <div class="sheet-foot"><button type="button" class="primary" data-sheet="close">Close</button></div>`, () => {});
}
function tryAlert(content) {
  const box = $("#alert-result");
  const a = parseAlert(content, nowText(), budget.checkCardDigits);
  const why = { empty: "Paste an alert first.", "card bill": SKIPPED["card bill"], security: "Skipped: this has a security code.", declined: "Skipped: this payment was declined.", bank: "Skipped: this is a check card payment that sends its own alert, or a move between your own savings.", notice: "Skipped: this is a notice, not a payment.", "not a payment": "Skipped: this doesn't look like a payment." };
  if (a.type === "ignore") box.innerHTML = `<p>${why[a.reason]}</p>`;
  else if (a.type === "unread") box.innerHTML = `<p>Payday can't find an amount in this. It would wait on your Today screen for you to add by hand.</p>`;
  else if (a.type === "cardpay") box.innerHTML = `<p>A card bill payment of ${cash(a.amount)}. Payday would mark that bill as paid${calc.cardIsSet(budget) ? "" : ", once you add your card dates in Pay &amp; bills"}.</p>`;
  else if (a.type === "cancel") box.innerHTML = `<p>A cancellation of ${cash(a.amount, a.currency)}. Payday would remove the matching purchase.</p>`;
  else {
    box.innerHTML = `<div class="sum"><span>${a.type === "deposit" ? "From" : "Shop"}</span><span>${esc(a.name)}</span><span>Amount</span><span class="num">${cash(a.amount, a.currency)}</span><span>When</span><span>${dayLabel(calc.parseYMD(a.spentAt))}, ${a.spentAt.slice(11, 16)}</span><span>${a.type === "deposit" ? "Counts as" : "Paid with"}</span><span>${a.type === "deposit" ? "Money in" : METHOD_LABEL[a.method]}${a.installments > 1 ? `, ${a.installments} months` : ""}</span></div><button type="button" class="secondary">${a.type === "deposit" ? "Add this money" : "Add this spending"}</button>`;
    $("button", box).onclick = async () => { if (await addSpend(a)) box.innerHTML = ""; };
  }
}

// ---------- phone keyboard ----------
// The keyboard covers the bottom of the page. Measure it, so pop-ups can sit above it.
function measureKeyboard() {
  const view = window.visualViewport;
  const covered = view ? Math.max(0, innerHeight - view.height - view.offsetTop) : 0;
  document.documentElement.style.setProperty("--keyboard", `${Math.round(covered)}px`);
}
window.visualViewport?.addEventListener("resize", measureKeyboard);
window.visualViewport?.addEventListener("scroll", measureKeyboard);

// ---------- logging in ----------
function setAuth(mode) {
  authMode = mode;
  $$("[data-auth]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.auth === mode)));
  $("#auth-submit").textContent = mode === "login" ? "Log in" : "Create account";
  $$("[data-only]").forEach((node) => { node.hidden = node.dataset.only !== mode; });
  codeStep(false);
  $("#auth-form").password.autocomplete = mode === "login" ? "current-password" : "new-password";
  authError("");
}
// Two-step login is a screen of its own. The email and password stay in the form, out of sight,
// because the server checks all three together.
function codeStep(on) {
  const form = $("#auth-form");
  $("#auth").classList.toggle("coding", on);
  $("#code-step").hidden = !on;
  $("#code-links").hidden = !on;
  form.code.value = "";
  if (!on) { form.trust.checked = false; return; }
  form.password.type = "password";
  $("#show-password").checked = false;
  $("#code-for").textContent = `Code for ${form.email.value.trim()}`;
  scrollTo(0, 0);
  form.code.focus();
}
function authError(message) { $("#auth-error").hidden = !message; $("#auth-error").textContent = message; }
async function submitAuth(f) {
  const button = $("#auth-submit");
  if (!/^\S+@\S+\.\S+$/.test(f.get("email").trim())) return authError("Enter your email address.");
  if (f.get("password").length < 8) return authError(authMode === "login" ? "Enter your password. It has at least 8 characters." : "Use at least 8 characters for your password.");
  const label = button.textContent;
  button.disabled = true;
  button.textContent = authMode === "login" ? (f.get("code") ? "Checking…" : "Logging in…") : "Creating account…";
  authError("");
  try {
    const { user } = await api(authMode === "login" ? "/api/login" : "/api/register", "POST", { email: f.get("email"), password: f.get("password"), ...(authMode === "login" ? { code: f.get("code"), trust: f.get("trust") === "on" } : { invite: f.get("invite") }) });
    $("#auth-form").reset();
    codeStep(false);
    history.replaceState(null, "", location.pathname); // an invite link has done its job
    await enter(user);
  } catch (error) {
    if (error.needsCode) {
      const first = $("#code-step").hidden;
      codeStep(true);
      if (first) { button.textContent = label; button.disabled = false; return authError(""); }
    }
    authError(error instanceof TypeError ? "Can't reach Payday. Check your connection and try again." : error.message);
  }
  button.textContent = label;
  button.disabled = false;
}
// Six digits is a whole code, so there's nothing left to press.
$("#auth-form").code.oninput = (e) => {
  const digits = e.target.value.replace(/\D/g, "").slice(0, 6);
  if (e.target.value !== digits) e.target.value = digits;
  if (digits.length === 6 && !$("#auth-submit").disabled) $("#auth-form").requestSubmit();
};
$("#show-password").onchange = (e) => { $("#auth-form").password.type = e.target.checked ? "text" : "password"; };
$("#try-demo").onclick = () => {
  demo = sampleData(today());
  budgets = [{ id: "main", name: "Everyday" }, { id: "trip", name: "Jeju trip" }];
  budgetId = "main";
  ({ budget, spending } = demo.main);
  $("#auth").hidden = true;
  $("#app").hidden = false;
  render();
  loadRates();
};
async function enter(user) {
  me = user;
  email = user.email;
  await load();
  $("#auth").hidden = true;
  $("#app").hidden = false;
  loadRates();
}

(async function start() {
  const heights = [0, 24, 0, 0, 70, 0, 14, 0, 0, 40, 0, 0, 20, 0, 0, 0];
  $("#auth-strip").innerHTML = heights.map((h, i) => `<span class="stub${i === 0 ? " today" : i === 15 ? " payday" : ""}">${h ? `<i style="height:${h}%"></i>` : ""}<b></b></span>`).join("");
  const reset = location.hash.match(/^#reset=([\w-]+)/)?.[1];
  if (reset) { // stay on the login page, whoever is logged in here
    $("#auth").hidden = false;
    return openReset(reset);
  }
  try {
    const { user } = await api("/api/me");
    await enter(user);
  } catch (error) {
    $("#auth").hidden = false;
    const invite = location.hash.match(/^#invite=([\w-]+)/)?.[1];
    if (invite) { setAuth("register"); $("#auth-form").invite.value = invite; }
    if (error.status !== 401) authError(error.message);
  }
})();

export const CURRENCIES = [
  ["USD", "US dollars (USD)"],
  ["EUR", "Euros (EUR)"],
  ["GBP", "British pounds (GBP)"],
  ["CAD", "Canadian dollars (CAD)"],
  ["MXN", "Mexican pesos (MXN)"],
  ["JPY", "Japanese yen (JPY)"],
  ["AUD", "Australian dollars (AUD)"],
  ["NZD", "New Zealand dollars (NZD)"],
  ["CHF", "Swiss francs (CHF)"],
  ["INR", "Indian rupees (INR)"],
  ["BRL", "Brazilian reais (BRL)"],
  ["KRW", "South Korean won (KRW)"],
  ["CNY", "Chinese yuan (CNY)"],
  ["SEK", "Swedish kronor (SEK)"],
  ["NOK", "Norwegian kroner (NOK)"],
  ["DKK", "Danish kroner (DKK)"],
  ["PLN", "Polish zloty (PLN)"],
  ["ZAR", "South African rand (ZAR)"],
  ["HKD", "Hong Kong dollars (HKD)"],
  ["SGD", "Singapore dollars (SGD)"],
  ["PHP", "Philippine pesos (PHP)"],
  ["COP", "Colombian pesos (COP)"],
  ["ARS", "Argentine pesos (ARS)"],
  ["CLP", "Chilean pesos (CLP)"],
];
// The shape of a saved budget: starting values, clean-up of loaded data, categories and sample data.
import { addDays, nextMonth, ymd } from "./calc.js";

const CODES = CURRENCIES.map(([code]) => code);

export const BUILT_IN = {
  income: [
    ["paycheck", "Paycheck", "#1f7a55"],
    ["side-hustle", "Side hustle", "#0f766e"],
    ["benefits", "Benefits", "#3f63a0"],
    ["other", "Other", "#6b7f76"],
  ],
  expense: [
    ["housing", "Housing", "#a8324a"],
    ["utilities", "Utilities", "#c98a14"],
    ["food", "Food", "#c9562b"],
    ["transport", "Transport", "#2f7fa3"],
    ["insurance", "Insurance", "#7a56b3"],
    ["subscriptions", "Subscriptions", "#4d5fc0"],
    ["debt", "Debt", "#8c3b2a"],
    ["other", "Other", "#6b7f76"],
    ["eating-out", "Eating out", "#d98324"],
    ["shopping", "Shopping", "#b0478f"],
    ["health", "Health", "#2a8f83"],
    ["fun", "Fun", "#7d6bd1"],
  ],
};
export const SWATCHES = ["#be123c", "#c2410c", "#b45309", "#65a30d", "#15803d", "#0d9488", "#0369a1", "#1d4ed8", "#4338ca", "#6d28d9", "#db2777", "#475569"];

// The suggested colour that looks least like any already in use.
export function freshColor(custom) {
  const rgb = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  const used = [...BUILT_IN.expense.map(([, , color]) => color), ...custom.map((c) => c?.color).filter((c) => /^#[0-9a-f]{6}$/i.test(c))].map(rgb);
  const gap = (hex) => Math.min(...used.map((u) => Math.hypot(...rgb(hex).map((v, i) => v - u[i]))));
  return [...SWATCHES].sort((a, b) => gap(b) - gap(a))[0];
}

const CUSTOM = { income: "customIncomeCategories", expense: "customExpenseCategories" };
const ORDER = { income: "incomeCategoryOrder", expense: "expenseCategoryOrder" };
export const customKey = (type) => CUSTOM[type];
export const orderKey = (type) => ORDER[type];

export function categories(budget, type) {
  const all = [
    ...BUILT_IN[type].map(([id, name, color]) => ({ id, name, color, custom: false })),
    ...budget[CUSTOM[type]].map((item) => ({ ...item, custom: true })),
  ];
  const rank = new Map(budget[ORDER[type]].map((id, i) => [id, i]));
  return all.sort((a, b) => (rank.get(a.id) ?? 99) - (rank.get(b.id) ?? 99));
}
export function category(budget, type, id) {
  return categories(budget, type).find((c) => c.id === id) || { id: "other", name: "Other", color: "#6b7f76" };
}

const money = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.round(Number(v) * 100) / 100 : 0);
const text = (v, max = 80) => String(v ?? "").trim().slice(0, max);
const date = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
const oneOf = (v, allowed, fallback) => (allowed.includes(v) ? v : fallback);
const list = (v) => (Array.isArray(v) ? v : []);
const ids = (v) => list(v).map((x) => text(x, 64)).filter(Boolean).slice(0, 50);
const day = (v, fallback) => (v != null && Number.isInteger(Number(v)) && v >= 0 && v <= 31 ? Number(v) : fallback);
export const newId = () => crypto.randomUUID();

function homeCurrency() {
  try {
    const region = new Intl.Locale(navigator.language).maximize().region;
    if (Intl.DateTimeFormat().resolvedOptions().timeZone === "Asia/Seoul" || region === "KR") return "KRW";
    const euro = "DE FR ES IT NL BE PT IE AT FI GR".split(" ");
    return euro.includes(region) ? "EUR" : CODES.find((c) => c.startsWith(region)) || "USD";
  } catch {
    return "USD";
  }
}

// Bills used to have a category and a group. Now there's only category. A bill keeps its category if it
// has one; if it was only "Other", its group's name becomes its category. Safe to run again and again.
export function groupsToCategories(d) {
  const groups = list(d.billGroups).filter((g) => g?.id && text(g.name, 32));
  if (!groups.length) return d;
  const custom = [...list(d.customExpenseCategories)];
  const order = ids(d.expenseCategoryOrder);
  const becomes = new Map();
  const categoryFor = (group) => {
    if (!becomes.has(group.id)) {
      const same = (name) => String(name ?? "").trim().toLowerCase() === text(group.name).toLowerCase();
      const existing = custom.find((c) => same(c?.name))?.id || BUILT_IN.expense.find(([, name]) => same(name))?.[0];
      if (!existing) {
        custom.push({ id: group.id, name: text(group.name, 32), color: freshColor(custom) });
        order.unshift(group.id);
      }
      becomes.set(group.id, existing || group.id);
    }
    return becomes.get(group.id);
  };
  const move = (rows) => list(rows).map((row) => {
    const group = groups.find((g) => g.id === row?.groupId);
    const unsorted = !row?.category || row.category === "other";
    return { ...row, category: group && unsorted ? categoryFor(group) : row?.category, groupId: "" };
  });
  return { ...d, expenses: move(d.expenses), previewExpenses: move(d.previewExpenses), customExpenseCategories: custom, expenseCategoryOrder: order, billGroups: [], billGroupOrder: [] };
}

// Your payday comes from your pay: the first income in the Paycheck category. One place to set it, not two.
export const payOf = (b) => b.incomes.find((i) => i.category === "paycheck" && i.payDate);
export function syncPayday(b) {
  const pay = payOf(b);
  if (!pay && b.interval > 1) return b; // an old "every 3 weeks" schedule, which one income can't describe
  const repeats = Boolean(pay && pay.recurring !== "none");
  Object.assign(b, {
    scheduleMode: repeats ? "recurring" : "manual",
    manualDate: pay && !repeats ? pay.payDate : "",
    anchorDate: repeats ? pay.payDate : "",
    recurrenceType: repeats ? pay.recurring : "monthly",
    interval: 1,
  });
  return b;
}
// "Next month" used to keep its own pay and one-offs, with no dates. They move into the normal lists,
// dated at the end of that month so they don't change this pay period.
function oneList(b, d, today) {
  const { start, end } = nextMonth(today);
  const lastDay = ymd(addDays(end, -1));
  const typedPay = [...b.previewIncomes];
  const date = b.scheduleMode === "recurring" ? b.anchorDate : b.manualDate;
  if (!payOf(b) && date && b.interval === 1) {
    const at = typedPay.findIndex((i) => i.category === "paycheck" && i.amount);
    const [known] = at >= 0 ? typedPay.splice(at, 1) : [];
    b.incomes = [{ id: newId(), name: known?.name || "Pay", amount: known?.amount || 0, currency: known?.currency || b.displayCurrency, recurring: b.scheduleMode === "recurring" ? b.recurrenceType : "none", payDate: date, category: "paycheck" }, ...b.incomes];
  }
  const dated = (item, field) => (item[field] ? item : { ...item, [field]: lastDay, recurring: "none" });
  b.incomes = [...b.incomes, ...typedPay.map((i) => dated(i, "payDate"))];
  b.expenses = [...b.expenses, ...b.previewExpenses.map((i) => dated(i, "dueDate"))];
  b.previewIncomes = [];
  b.previewExpenses = [];
  b.previewIncludedExpenseIds = [];
  // What you leave out or change is for one month only, so it starts fresh when the month moves on.
  const month = ymd(start).slice(0, 7);
  if (d.previewMonth && d.previewMonth !== month) {
    b.previewExcludedExpenseIds = [];
    b.previewExpenseOverrides = {};
    b.previewLeftover = false;
  } else b.previewLeftover = d.previewLeftover ?? b.previewStartingBalance > 0;
  b.previewStartingBalance = 0;
  b.previewMonth = month;
  return syncPayday(b);
}

// Everything loaded from the server or a file goes through here, so the screens can trust it.
export function cleanBudget(raw, today = new Date()) {
  const d = groupsToCategories(raw && typeof raw === "object" ? raw : {});
  const custom = (value) => list(value).slice(0, 40).map((c) => ({ id: text(c?.id, 64) || newId(), name: text(c?.name, 32), color: /^#[0-9a-f]{6}$/i.test(c?.color) ? c.color : "#475569" })).filter((c) => c.name);
  const untouched = !d.currentBalance && !list(d.incomes).length && !list(d.expenses).length && !d.manualDate && !d.anchorDate;
  const currency = untouched && (!d.displayCurrency || d.displayCurrency === "USD") ? homeCurrency() : oneOf(d.displayCurrency, CODES, "USD");
  const row = (item) => ({
    id: text(item?.id, 64) || newId(),
    name: text(item?.name),
    amount: money(item?.amount),
    recurring: oneOf(item?.recurring, ["none", "weekly", "biweekly", "monthly"], "none"),
    currency: oneOf(item?.currency, CODES, currency),
  });
  const incomes = (value) => list(value).slice(0, 50).map((i) => ({ ...row(i), payDate: date(i?.payDate), category: text(i?.category, 64) || "paycheck" }));
  const expenses = (value) => list(value).slice(0, 50).map((i) => ({ ...row(i), dueDate: date(i?.dueDate), category: text(i?.category, 64) || "other", paidWith: oneOf(i?.paidWith, ["account", "credit"], "account") }));
  const overrides = {};
  for (const [id, entry] of Object.entries(d.previewExpenseOverrides || {})) overrides[id] = { amount: money(entry?.amount) };
  return oneList({
    currentBalance: money(d.currentBalance),
    displayCurrency: currency,
    dailyTargetEnabled: Boolean(d.dailyTargetEnabled),
    dailyTarget: money(d.dailyTarget),
    targetPeriod: oneOf(d.targetPeriod, ["daily", "weekly"], "daily"),
    savingsGoalEnabled: Boolean(d.savingsGoalEnabled),
    savingsGoal: money(d.savingsGoal),
    scheduleMode: oneOf(d.scheduleMode, ["manual", "recurring"], "manual"),
    manualDate: date(d.manualDate),
    recurrenceType: oneOf(d.recurrenceType, ["weekly", "biweekly", "monthly"], "weekly"),
    anchorDate: date(d.anchorDate),
    interval: Math.min(52, Math.max(1, Math.round(Number(d.interval)) || 1)),
    incomes: incomes(d.incomes),
    expenses: expenses(d.expenses),
    previewStartingBalance: money(d.previewStartingBalance),
    previewIncomes: incomes(d.previewIncomes),
    previewExpenses: expenses(d.previewExpenses),
    previewIncludedExpenseIds: ids(d.previewIncludedExpenseIds),
    previewExcludedExpenseIds: ids(d.previewExcludedExpenseIds),
    previewExpenseOverrides: overrides,
    customIncomeCategories: custom(d.customIncomeCategories),
    customExpenseCategories: custom(d.customExpenseCategories),
    incomeCategoryOrder: ids(d.incomeCategoryOrder),
    expenseCategoryOrder: ids(d.expenseCategoryOrder),
    billGroups: [], // empty on purpose: tells the server to clear the old groups
    billGroupOrder: [],
    balanceSetAt: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(d.balanceSetAt) ? d.balanceSetAt : "",
    balancePaidIds: ids(d.balancePaidIds),
    cardPaymentDay: day(d.cardPaymentDay, 0),
    cardClosingDay: day(d.cardClosingDay, 31) || 31,
    cardClosingSameMonth: Boolean(d.cardClosingSameMonth),
    checkCardDigits: text(d.checkCardDigits, 4),
    cardStatements: Object.fromEntries(Object.entries(d.cardStatements && typeof d.cardStatements === "object" ? d.cardStatements : {})
      .filter(([due, s]) => date(due) && s && Number(s.amount) >= 0 && /^\d{4}-\d{2}-\d{2}T/.test(s.at))
      .map(([due, s]) => [due, { amount: money(s.amount), currency: oneOf(s.currency, CODES, currency), at: s.at }])),
    quickButtons: list(d.quickButtons).slice(0, 12).map((b) => ({ id: text(b?.id, 64) || newId(), name: text(b?.name), amount: money(b?.amount), currency: oneOf(b?.currency, CODES, currency), method: oneOf(b?.method, ["account", "credit"], "account") })).filter((b) => b.name),
    hideRepeats: Boolean(d.hideRepeats),
  }, d, today);
}

// Backups come in two shapes: this app's, and the first one-page version's ("balance", "bills").
export function readBackup(jsonText) {
  let file;
  try {
    file = JSON.parse(jsonText);
  } catch {
    throw new Error("That isn't a complete backup file. Choose the .json file, or paste all of its text.");
  }
  const d = file?.data && typeof file.data === "object" ? file.data : file;
  if (d && "currentBalance" in d) return cleanBudget(d);
  if (d && ("balance" in d || "bills" in d || "schedule" in d)) {
    const repeat = d.recurrence || d.schedule || {};
    return cleanBudget({
      ...d,
      currentBalance: d.balance,
      displayCurrency: d.displayCurrency || "USD",
      dailyTarget: d.dailyTarget ?? d.target,
      dailyTargetEnabled: d.dailyTargetEnabled || Number(d.target) > 0,
      scheduleMode: d.scheduleMode === "recurring" || d.schedule?.type ? "recurring" : "manual",
      recurrenceType: repeat.type,
      anchorDate: repeat.anchorDate,
      interval: repeat.interval,
      expenses: d.bills,
    });
  }
  throw new Error("That file isn't a Payday backup.");
}

export function sampleData(today) {
  const at = (n, time) => `${ymd(addDays(today, n))}T${time}:00`;
  const on = (n) => ymd(addDays(today, n));
  const bill = (name, amount, n, cat) => ({ id: newId(), name, amount, dueDate: on(n), recurring: "monthly", currency: "KRW", category: cat });
  const buy = (name, amount, n, time, method = "account", source = "typed") => ({ id: newId(), name, amount, currency: "KRW", spentAt: at(n, time), method, installments: 1, source });
  const main = {
    budget: cleanBudget({
      currentBalance: 1640000, displayCurrency: "KRW", balanceSetAt: at(-4, "09:00"),
      expenses: [
        bill("Rent", 550000, 6, "housing"), bill("Maintenance fee", 92000, 6, "utilities"),
        bill("Gas and electric", 61000, 11, "utilities"), bill("Phone", 45000, 3, "utilities"),
        { ...bill("Health insurance", 78000, 14, "insurance"), paidWith: "credit" }, { ...bill("Netflix", 13500, 2, "subscriptions"), paidWith: "credit" },
      ],
      incomes: [{ name: "Salary", amount: 2700000, payDate: on(19), recurring: "monthly", category: "paycheck", currency: "KRW" }],
      cardPaymentDay: 14, cardClosingDay: 31,
      quickButtons: [{ name: "Bus", amount: 1500, currency: "KRW" }, { name: "Convenience store", amount: 0, currency: "KRW" }],
    }),
    spending: [
      buy("NETFLIX.COM", 13500, 0, "00:02", "credit", "alert"), buy("Coffee", 4500, 0, "00:01"), buy("SKT", 45000, -1, "19:40", "account", "alert"), buy("Emart", 38200, -1, "19:12", "account", "alert"), buy("Lunch", 9000, -1, "12:20"), buy("Bus card top-up", 20000, -1, "08:05"),
      buy("Coupang", 27900, -2, "21:40", "credit", "alert"), buy("Lunch", 9000, -2, "12:31"), buy("GS25", 3400, -3, "22:10", "account", "alert"), buy("Coffee", 4500, -3, "08:40"),
      buy("Hongdae Books", 16500, -3, "18:02", "account", "alert"), buy("Lunch", 9000, -6, "12:25"), { ...buy("Hi-Mart", 360000, -12, "15:20", "credit", "alert"), installments: 3 }, buy("Emart", 52100, -33, "18:30", "account", "alert"), buy("Olive Young", 23800, -36, "17:10", "credit", "alert"), buy("Lunch", 9000, -38, "12:30"),
    ],
  };
  const trip = {
    budget: cleanBudget({
      currentBalance: 900000, displayCurrency: "KRW", balanceSetAt: at(-1, "09:00"), incomes: [{ name: "Trip ends", amount: 0, payDate: on(12), recurring: "none", category: "paycheck", currency: "KRW" }],
      expenses: [{ ...bill("Guesthouse", 240000, 5, "housing"), recurring: "none" }, { ...bill("Rental car", 180000, 5, "transport"), recurring: "none" }],
    }),
    spending: [buy("Flights", 128000, -1, "20:10", "account")],
  };
  return { main, trip };
}

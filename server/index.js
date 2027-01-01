import { AUTH_COLUMNS, AUTH_SCHEMA, fromAnotherSite, getSessionUser, handleAccount, handlePublicAuth, withProtection } from "./auth.js";
import { BUDGETS_SCHEMA, MAIN, findBudget, handleBudgets, keepPaidWith, readExtra, writeExtra } from "./budgets.js";
import { handlePeople } from "./people.js";
import { COPY_OLD_KEYS, TIDY_OLD_ALERTS, SPENDING_SCHEMA, handleAlert, handleAlertKey, handleDismissUnread, handleSpending } from "./spending.js";
var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

function randomId() {
  return crypto.randomUUID();
}

// src/types.ts
var INCOME_CATEGORIES = [
  "paycheck",
  "side-hustle",
  "benefits",
  "other"
];
var EXPENSE_CATEGORIES = [
  "housing",
  "utilities",
  "food",
  "transport",
  "insurance",
  "subscriptions",
  "debt",
  "other",
  "eating-out",
  "shopping",
  "health",
  "fun"
];
var RECURRING = ["none", "weekly", "biweekly", "monthly"];
var SCHEDULE_MODES = ["manual", "recurring"];
var TARGET_PERIODS = ["daily", "weekly"];
var RECURRENCE_TYPES = ["weekly", "biweekly", "monthly"];
var CURRENCIES = [
  "USD",
  "EUR",
  "GBP",
  "CAD",
  "MXN",
  "JPY",
  "AUD",
  "NZD",
  "CHF",
  "INR",
  "BRL",
  "KRW",
  "CNY",
  "SEK",
  "NOK",
  "DKK",
  "PLN",
  "ZAR",
  "HKD",
  "SGD",
  "PHP",
  "COP",
  "ARS",
  "CLP"
];
function json(data, status = 200, extraHeaders) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      ...extraHeaders
    }
  });
}
__name(json, "json");
function errorJson(message, status, extra) {
  return json({ error: message }, status, extra);
}
__name(errorJson, "errorJson");
function isOneOf(value, allowed) {
  return typeof value === "string" && allowed.includes(value);
}
__name(isOneOf, "isOneOf");

// src/budget.ts
var MAX_BILL_GROUPS = 20;
function emptyBudget() {
  return {
    currentBalance: 0,
    displayCurrency: "USD",
    dailyTargetEnabled: false,
    dailyTarget: 0,
    targetPeriod: "daily",
    savingsGoalEnabled: false,
    savingsGoal: 0,
    scheduleMode: "manual",
    manualDate: "",
    recurrenceType: "weekly",
    anchorDate: "",
    interval: 1,
    incomes: [],
    expenses: [],
    previewStartingBalance: 0,
    previewIncomes: [],
    previewExpenses: [],
    previewIncludedExpenseIds: [],
    previewExcludedExpenseIds: [],
    previewExpenseOverrides: {},
    customIncomeCategories: [],
    customExpenseCategories: [],
    incomeCategoryOrder: [],
    expenseCategoryOrder: [],
    billGroups: [],
    billGroupOrder: []
  };
}
__name(emptyBudget, "emptyBudget");
function asCurrency(value, fallback = "USD") {
  return isOneOf(value, CURRENCIES) ? value : fallback;
}
__name(asCurrency, "asCurrency");
async function handleGetBudget(env, user, budgetId) {
  if (budgetId !== MAIN) return json({ ...emptyBudget(), ...await readExtra(env, user.id, budgetId) });
  const budget = await env.DB.prepare("SELECT * FROM budgets WHERE user_id = ?").bind(user.id).first();
  const incomes = await env.DB.prepare(
    "SELECT * FROM incomes WHERE user_id = ? ORDER BY sort_order, id"
  ).bind(user.id).all();
  const expenses = await env.DB.prepare(
    "SELECT * FROM expenses WHERE user_id = ? ORDER BY sort_order, id"
  ).bind(user.id).all();
  const previewIncomes = await env.DB.prepare(
    "SELECT * FROM preview_incomes WHERE user_id = ? ORDER BY sort_order, id"
  ).bind(user.id).all();
  const previewExpenses = await env.DB.prepare(
    "SELECT * FROM preview_expenses WHERE user_id = ? ORDER BY sort_order, id"
  ).bind(user.id).all();
  if (!budget) {
    return json(emptyBudget());
  }
  const displayCurrency = asCurrency(budget.display_currency);
  const customIncomeCategories = parseCustomCategories(budget.custom_income_categories);
  const customExpenseCategories = parseCustomCategories(budget.custom_expense_categories);
  const billGroups = parseBillGroups(budget.bill_groups);
  const billGroupOrder = parseBillGroupOrder(budget.bill_group_order, billGroups);
  const groupIds = new Set(billGroups.map((item) => item.id));
  return json({
    currentBalance: budget.current_balance,
    displayCurrency,
    dailyTargetEnabled: Boolean(budget.daily_target_enabled),
    dailyTarget: budget.daily_target,
    targetPeriod: isOneOf(budget.target_period, TARGET_PERIODS) ? budget.target_period : "daily",
    savingsGoalEnabled: Boolean(budget.savings_goal_enabled),
    savingsGoal: budget.savings_goal,
    scheduleMode: isOneOf(budget.schedule_mode, SCHEDULE_MODES) ? budget.schedule_mode : "manual",
    manualDate: budget.manual_date ?? "",
    recurrenceType: isOneOf(budget.recurrence_type, RECURRENCE_TYPES) ? budget.recurrence_type : "weekly",
    anchorDate: budget.anchor_date ?? "",
    interval: budget.interval_count,
    incomes: (incomes.results ?? []).map(
      (row) => mapIncome(row, displayCurrency, customIncomeCategories)
    ),
    expenses: (expenses.results ?? []).map(
      (row) => mapExpense(row, displayCurrency, customExpenseCategories, groupIds)
    ),
    previewStartingBalance: toMoney(budget.preview_starting_balance),
    previewIncomes: (previewIncomes.results ?? []).map(
      (row) => mapIncome(row, displayCurrency, customIncomeCategories)
    ),
    previewExpenses: (previewExpenses.results ?? []).map(
      (row) => mapExpense(row, displayCurrency, customExpenseCategories, groupIds)
    ),
    previewIncludedExpenseIds: parseIdList(budget.preview_included_ids),
    previewExcludedExpenseIds: parseIdList(budget.preview_excluded_ids),
    previewExpenseOverrides: parseExpenseOverrides(budget.preview_expense_overrides),
    customIncomeCategories,
    customExpenseCategories,
    incomeCategoryOrder: parseCategoryOrder(budget.income_category_order, INCOME_CATEGORIES, customIncomeCategories),
    expenseCategoryOrder: parseCategoryOrder(
      budget.expense_category_order,
      EXPENSE_CATEGORIES,
      customExpenseCategories
    ),
    billGroups,
    billGroupOrder,
    balanceSetAt: budget.balance_set_at ?? "",
    balancePaidIds: parseIdList(budget.balance_paid_ids),
    cardPaymentDay: budget.card_payment_day ?? 0,
    cardClosingDay: budget.card_closing_day ?? 31,
    cardClosingSameMonth: Boolean(budget.card_closing_same_month),
    checkCardDigits: budget.check_card_digits ?? "",
    cardStatements: JSON.parse(budget.card_statements || "{}"),
    quickButtons: JSON.parse(budget.quick_buttons || "[]"),
    hideRepeats: Boolean(budget.hide_repeats),
    previewMonth: budget.preview_month ?? "",
    previewLeftover: budget.preview_leftover == null ? null : Boolean(budget.preview_leftover)
  });
}
__name(handleGetBudget, "handleGetBudget");
async function handlePutBudget(request, env, user, budgetId) {
  let payload;
  try {
    payload = await request.json();
  } catch {
    return errorJson("Send JSON budget data.", 400);
  }
  const parsed = parseBudget(payload);
  if (!parsed.ok) return errorJson(parsed.message, 400);
  if (budgetId !== MAIN) {
    await writeExtra(env, user.id, budgetId, parsed.data);
    return json({ ok: true });
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const extra = parsed.data;
  if (extra.expenses.some((b) => !b.paidWith)) keepPaidWith(extra.expenses, (await env.DB.prepare("SELECT id, paid_with AS paidWith FROM expenses WHERE user_id = ?").bind(user.id).all()).results);
  const statements = [
    env.DB.prepare(
      `INSERT INTO budgets (
        user_id, current_balance, display_currency, daily_target_enabled, daily_target, target_period,
        savings_goal_enabled, savings_goal, schedule_mode, manual_date, recurrence_type,
        anchor_date, interval_count, preview_starting_balance, preview_included_ids,
        preview_excluded_ids, custom_income_categories, custom_expense_categories,
        income_category_order, expense_category_order, preview_expense_overrides,
        bill_groups, bill_group_order, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        current_balance = excluded.current_balance,
        display_currency = excluded.display_currency,
        daily_target_enabled = excluded.daily_target_enabled,
        daily_target = excluded.daily_target,
        target_period = excluded.target_period,
        savings_goal_enabled = excluded.savings_goal_enabled,
        savings_goal = excluded.savings_goal,
        schedule_mode = excluded.schedule_mode,
        manual_date = excluded.manual_date,
        recurrence_type = excluded.recurrence_type,
        anchor_date = excluded.anchor_date,
        interval_count = excluded.interval_count,
        preview_starting_balance = excluded.preview_starting_balance,
        preview_included_ids = excluded.preview_included_ids,
        preview_excluded_ids = excluded.preview_excluded_ids,
        custom_income_categories = excluded.custom_income_categories,
        custom_expense_categories = excluded.custom_expense_categories,
        income_category_order = excluded.income_category_order,
        expense_category_order = excluded.expense_category_order,
        preview_expense_overrides = excluded.preview_expense_overrides,
        bill_groups = excluded.bill_groups,
        bill_group_order = excluded.bill_group_order,
        updated_at = excluded.updated_at`
    ).bind(
      user.id,
      parsed.data.currentBalance,
      parsed.data.displayCurrency,
      parsed.data.dailyTargetEnabled ? 1 : 0,
      parsed.data.dailyTarget,
      parsed.data.targetPeriod,
      parsed.data.savingsGoalEnabled ? 1 : 0,
      parsed.data.savingsGoal,
      parsed.data.scheduleMode,
      parsed.data.manualDate || null,
      parsed.data.recurrenceType,
      parsed.data.anchorDate || null,
      parsed.data.interval,
      parsed.data.previewStartingBalance,
      JSON.stringify(parsed.data.previewIncludedExpenseIds),
      JSON.stringify(parsed.data.previewExcludedExpenseIds),
      JSON.stringify(parsed.data.customIncomeCategories),
      JSON.stringify(parsed.data.customExpenseCategories),
      JSON.stringify(parsed.data.incomeCategoryOrder),
      JSON.stringify(parsed.data.expenseCategoryOrder),
      JSON.stringify(parsed.data.previewExpenseOverrides),
      JSON.stringify(parsed.data.billGroups),
      JSON.stringify(parsed.data.billGroupOrder),
      now
    ),
    // COALESCE keeps the saved value when an older copy of the page doesn't send these settings.
    env.DB.prepare(
      `UPDATE budgets SET
        balance_set_at = COALESCE(?, balance_set_at),
        balance_paid_ids = COALESCE(?, balance_paid_ids),
        card_payment_day = COALESCE(?, card_payment_day),
        card_closing_day = COALESCE(?, card_closing_day),
        card_closing_same_month = COALESCE(?, card_closing_same_month),
        check_card_digits = COALESCE(?, check_card_digits),
        card_statements = COALESCE(?, card_statements),
        quick_buttons = COALESCE(?, quick_buttons),
        hide_repeats = COALESCE(?, hide_repeats),
        preview_month = COALESCE(?, preview_month),
        preview_leftover = COALESCE(?, preview_leftover)
       WHERE user_id = ?`
    ).bind(
      extra.balanceSetAt,
      extra.balancePaidIds,
      extra.cardPaymentDay,
      extra.cardClosingDay,
      extra.cardClosingSameMonth,
      extra.checkCardDigits,
      extra.cardStatements,
      extra.quickButtons,
      extra.hideRepeats,
      extra.previewMonth,
      extra.previewLeftover,
      user.id
    ),
    env.DB.prepare("DELETE FROM incomes WHERE user_id = ?").bind(user.id),
    env.DB.prepare("DELETE FROM expenses WHERE user_id = ?").bind(user.id),
    env.DB.prepare("DELETE FROM preview_incomes WHERE user_id = ?").bind(user.id),
    env.DB.prepare("DELETE FROM preview_expenses WHERE user_id = ?").bind(user.id)
  ];
  parsed.data.incomes.forEach((income, index) => {
    statements.push(
      env.DB.prepare(
        `INSERT INTO incomes (id, user_id, name, amount, pay_date, category, recurring, currency, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        income.id,
        user.id,
        income.name,
        income.amount,
        income.payDate || null,
        income.category,
        income.recurring,
        income.currency,
        index
      )
    );
  });
  parsed.data.expenses.forEach((expense, index) => {
    statements.push(
      env.DB.prepare(
        `INSERT INTO expenses (id, user_id, name, amount, due_date, category, recurring, currency, group_id, paid_with, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        expense.id,
        user.id,
        expense.name,
        expense.amount,
        expense.dueDate || null,
        expense.category,
        expense.recurring,
        expense.currency,
        expense.groupId || "",
        expense.paidWith,
        index
      )
    );
  });
  parsed.data.previewIncomes.forEach((income, index) => {
    statements.push(
      env.DB.prepare(
        `INSERT INTO preview_incomes (id, user_id, name, amount, pay_date, category, recurring, currency, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        income.id,
        user.id,
        income.name,
        income.amount,
        income.payDate || null,
        income.category,
        income.recurring,
        income.currency,
        index
      )
    );
  });
  parsed.data.previewExpenses.forEach((expense, index) => {
    statements.push(
      env.DB.prepare(
        `INSERT INTO preview_expenses (id, user_id, name, amount, due_date, category, recurring, currency, group_id, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        expense.id,
        user.id,
        expense.name,
        expense.amount,
        expense.dueDate || null,
        expense.category,
        expense.recurring,
        expense.currency,
        expense.groupId || "",
        index
      )
    );
  });
  await env.DB.batch(statements);
  return json({ ok: true, budget: parsed.data });
}
__name(handlePutBudget, "handlePutBudget");
function mapIncome(row, fallback, customs) {
  return {
    id: row.id,
    name: row.name,
    amount: row.amount,
    payDate: row.pay_date ?? "",
    category: asCategory(row.category, INCOME_CATEGORIES, customs, "other"),
    recurring: isOneOf(row.recurring, RECURRING) ? row.recurring : "none",
    currency: asCurrency(row.currency, fallback)
  };
}
__name(mapIncome, "mapIncome");
function mapExpense(row, fallback, customs, groupIds) {
  const groupId = String(row.group_id ?? "").trim().slice(0, 64);
  return {
    id: row.id,
    name: row.name,
    amount: row.amount,
    dueDate: row.due_date ?? "",
    category: asCategory(row.category, EXPENSE_CATEGORIES, customs, "other"),
    recurring: isOneOf(row.recurring, RECURRING) ? row.recurring : "none",
    currency: asCurrency(row.currency, fallback),
    groupId: groupId && groupIds.has(groupId) ? groupId : "",
    paidWith: row.paid_with === "credit" ? "credit" : "account"
  };
}
__name(mapExpense, "mapExpense");
function parseBudget(payload) {
  if (!payload || typeof payload !== "object") {
    return { ok: false, message: "Budget data is missing." };
  }
  const raw = payload;
  const currentBalance = toMoney(raw.currentBalance);
  const dailyTarget = toMoney(raw.dailyTarget);
  const savingsGoal = toMoney(raw.savingsGoal);
  const previewStartingBalance = toMoney(raw.previewStartingBalance);
  const interval = Number(raw.interval) || 1;
  if (currentBalance < 0 || dailyTarget < 0 || savingsGoal < 0 || previewStartingBalance < 0) {
    return { ok: false, message: "Money amounts must be 0 or more." };
  }
  if (interval < 1 || interval > 52) {
    return { ok: false, message: "Interval must be between 1 and 52." };
  }
  const displayCurrency = asCurrency(raw.displayCurrency);
  const targetPeriod = isOneOf(raw.targetPeriod, TARGET_PERIODS) ? raw.targetPeriod : "daily";
  const scheduleMode = isOneOf(raw.scheduleMode, SCHEDULE_MODES) ? raw.scheduleMode : "manual";
  const recurrenceType = isOneOf(raw.recurrenceType, RECURRENCE_TYPES) ? raw.recurrenceType : "weekly";
  const customIncomeCategories = parseCustomCategories(raw.customIncomeCategories);
  const customExpenseCategories = parseCustomCategories(raw.customExpenseCategories);
  const billGroups = parseBillGroups(raw.billGroups);
  const billGroupOrder = parseBillGroupOrder(raw.billGroupOrder, billGroups);
  const groupIds = new Set(billGroups.map((item) => item.id));
  const incomeCategoryOrder = parseCategoryOrder(
    raw.incomeCategoryOrder,
    INCOME_CATEGORIES,
    customIncomeCategories
  );
  const expenseCategoryOrder = parseCategoryOrder(
    raw.expenseCategoryOrder,
    EXPENSE_CATEGORIES,
    customExpenseCategories
  );
  const incomesRaw = Array.isArray(raw.incomes) ? raw.incomes : [];
  const expensesRaw = Array.isArray(raw.expenses) ? raw.expenses : [];
  const previewIncomesRaw = Array.isArray(raw.previewIncomes) ? raw.previewIncomes : [];
  const previewExpensesRaw = Array.isArray(raw.previewExpenses) ? raw.previewExpenses : [];
  if (incomesRaw.length > 50) return { ok: false, message: "You can save up to 50 income rows." };
  if (expensesRaw.length > 50) return { ok: false, message: "You can save up to 50 expense rows." };
  if (previewIncomesRaw.length > 50) {
    return { ok: false, message: "You can save up to 50 next-month income rows." };
  }
  if (previewExpensesRaw.length > 50) {
    return { ok: false, message: "You can save up to 50 next-month expense rows." };
  }
  const incomes = [];
  for (const item of incomesRaw) {
    const parsed = parseIncome(item, displayCurrency, customIncomeCategories);
    if (!parsed.ok) return parsed;
    incomes.push(parsed.data);
  }
  const expenses = [];
  for (const item of expensesRaw) {
    const parsed = parseExpense(item, displayCurrency, customExpenseCategories, groupIds);
    if (!parsed.ok) return parsed;
    expenses.push(parsed.data);
  }
  const previewIncomes = [];
  for (const item of previewIncomesRaw) {
    const parsed = parseIncome(item, displayCurrency, customIncomeCategories);
    if (!parsed.ok) return parsed;
    previewIncomes.push(parsed.data);
  }
  const previewExpenses = [];
  for (const item of previewExpensesRaw) {
    const parsed = parseExpense(item, displayCurrency, customExpenseCategories, groupIds);
    if (!parsed.ok) return parsed;
    previewExpenses.push(parsed.data);
  }
  const expenseIds = new Set(expenses.map((item) => item.id));
  const previewExpenseOverrides = parseExpenseOverrides(raw.previewExpenseOverrides, expenseIds);
  return {
    ok: true,
    data: {
      currentBalance,
      displayCurrency,
      dailyTargetEnabled: Boolean(raw.dailyTargetEnabled),
      dailyTarget,
      targetPeriod,
      savingsGoalEnabled: Boolean(raw.savingsGoalEnabled),
      savingsGoal,
      scheduleMode,
      manualDate: toDate(raw.manualDate),
      recurrenceType,
      anchorDate: toDate(raw.anchorDate),
      interval,
      incomes,
      expenses,
      previewStartingBalance,
      previewIncomes,
      previewExpenses,
      previewIncludedExpenseIds: parseIdList(raw.previewIncludedExpenseIds),
      previewExcludedExpenseIds: parseIdList(raw.previewExcludedExpenseIds),
      previewExpenseOverrides,
      customIncomeCategories,
      customExpenseCategories,
      incomeCategoryOrder,
      expenseCategoryOrder,
      billGroups,
      billGroupOrder,
      balanceSetAt: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(raw.balanceSetAt) ? raw.balanceSetAt : null,
      balancePaidIds: Array.isArray(raw.balancePaidIds) ? JSON.stringify(parseIdList(raw.balancePaidIds)) : null,
      cardPaymentDay: dayOrNull(raw.cardPaymentDay, 0),
      cardClosingDay: dayOrNull(raw.cardClosingDay, 1),
      cardClosingSameMonth: typeof raw.cardClosingSameMonth === "boolean" ? Number(raw.cardClosingSameMonth) : null,
      checkCardDigits: typeof raw.checkCardDigits === "string" ? raw.checkCardDigits.replace(/\D/g, "").slice(0, 4) : null,
      cardStatements: raw.cardStatements && typeof raw.cardStatements === "object" ? JSON.stringify(cleanStatements(raw.cardStatements, displayCurrency)) : null,
      quickButtons: Array.isArray(raw.quickButtons) ? JSON.stringify(raw.quickButtons.slice(0, 12).map((b) => ({
        id: toText(b?.id, 64) || randomId(),
        name: toText(b?.name, 80),
        amount: Math.max(0, toMoney(b?.amount)),
        currency: asCurrency(b?.currency, displayCurrency),
        method: b?.method === "credit" ? "credit" : "account"
      })).filter((b) => b.name)) : null,
      hideRepeats: typeof raw.hideRepeats === "boolean" ? Number(raw.hideRepeats) : null,
      previewMonth: /^\d{4}-\d{2}$/.test(raw.previewMonth) ? raw.previewMonth : null,
      previewLeftover: typeof raw.previewLeftover === "boolean" ? Number(raw.previewLeftover) : null
    }
  };
}
// Amounts typed from card statements, by due date. Only the newest 24 are kept.
function cleanStatements(raw, fallback) {
  return Object.fromEntries(Object.entries(raw)
    .filter(([due, s]) => /^\d{4}-\d{2}-\d{2}$/.test(due) && s && Number.isFinite(Number(s.amount)) && Number(s.amount) >= 0 && Number(s.amount) <= 1e12 && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(s.at))
    .sort(([a], [b]) => b.localeCompare(a)).slice(0, 24)
    .map(([due, s]) => [due, { amount: toMoney(s.amount), currency: asCurrency(s.currency, fallback), at: s.at }]));
}
function dayOrNull(value, lowest) {
  const day = Number(value);
  return value != null && Number.isInteger(day) && day >= lowest && day <= 31 ? day : null;
}
__name(parseBudget, "parseBudget");
function parseIncome(item, fallback, customs) {
  if (!item || typeof item !== "object") return { ok: false, message: "Income row is invalid." };
  const raw = item;
  const amount = toMoney(raw.amount);
  if (amount < 0) return { ok: false, message: "Income amounts must be 0 or more." };
  return {
    ok: true,
    data: {
      id: typeof raw.id === "string" && raw.id ? raw.id.slice(0, 64) : randomId(),
      name: toText(raw.name, 80),
      amount,
      payDate: toDate(raw.payDate),
      category: asCategory(raw.category, INCOME_CATEGORIES, customs, "paycheck"),
      recurring: isOneOf(raw.recurring, RECURRING) ? raw.recurring : "none",
      currency: asCurrency(raw.currency, fallback)
    }
  };
}
__name(parseIncome, "parseIncome");
function parseExpense(item, fallback, customs, groupIds) {
  if (!item || typeof item !== "object") return { ok: false, message: "Expense row is invalid." };
  const raw = item;
  const amount = toMoney(raw.amount);
  if (amount < 0) return { ok: false, message: "Expense amounts must be 0 or more." };
  const groupId = toText(raw.groupId, 64);
  return {
    ok: true,
    data: {
      id: typeof raw.id === "string" && raw.id ? raw.id.slice(0, 64) : randomId(),
      name: toText(raw.name, 80),
      amount,
      dueDate: toDate(raw.dueDate),
      category: asCategory(raw.category, EXPENSE_CATEGORIES, customs, "other"),
      recurring: isOneOf(raw.recurring, RECURRING) ? raw.recurring : "none",
      currency: asCurrency(raw.currency, fallback),
      groupId: groupId && groupIds.has(groupId) ? groupId : "",
      paidWith: isOneOf(raw.paidWith, ["account", "credit"]) ? raw.paidWith : undefined
    }
  };
}
__name(parseExpense, "parseExpense");
function parseBillGroups(value) {
  let raw = value;
  if (typeof value === "string") {
    try {
      raw = JSON.parse(value);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(raw)) return [];
  const groups = [];
  const seen = /* @__PURE__ */ new Set();
  for (const item of raw.slice(0, MAX_BILL_GROUPS)) {
    if (!item || typeof item !== "object") continue;
    const row = item;
    const name = toText(row.name, 32);
    if (!name) continue;
    const id = toText(row.id, 64) || randomId();
    if (seen.has(id)) continue;
    seen.add(id);
    groups.push({ id, name });
  }
  return groups;
}
__name(parseBillGroups, "parseBillGroups");
function parseBillGroupOrder(value, groups) {
  let raw = value;
  if (typeof value === "string") {
    try {
      raw = JSON.parse(value);
    } catch {
      raw = [];
    }
  }
  const allowed = new Set(groups.map((item) => item.id));
  const ordered = [];
  const seen = /* @__PURE__ */ new Set();
  if (Array.isArray(raw)) {
    for (const item of raw.slice(0, MAX_BILL_GROUPS)) {
      const id = String(item ?? "").trim().slice(0, 64);
      if (!id || !allowed.has(id) || seen.has(id)) continue;
      seen.add(id);
      ordered.push(id);
    }
  }
  for (const group of groups) {
    if (!seen.has(group.id)) {
      seen.add(group.id);
      ordered.push(group.id);
    }
  }
  return ordered;
}
__name(parseBillGroupOrder, "parseBillGroupOrder");
function asCategory(value, builtins, customs, fallback) {
  if (typeof value !== "string" || !value) return fallback;
  if (isOneOf(value, builtins)) return value;
  if (customs.some((item) => item.id === value)) return value;
  return fallback;
}
__name(asCategory, "asCategory");
function parseCustomCategories(value) {
  let raw = value;
  if (typeof value === "string") {
    try {
      raw = JSON.parse(value);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(raw)) return [];
  const categories = [];
  const seen = /* @__PURE__ */ new Set();
  for (const item of raw.slice(0, 40)) {
    if (!item || typeof item !== "object") continue;
    const row = item;
    const name = toText(row.name, 32);
    if (!name) continue;
    const id = toText(row.id, 64) || randomId();
    if (seen.has(id) || isOneOf(id, INCOME_CATEGORIES) || isOneOf(id, EXPENSE_CATEGORIES)) {
      continue;
    }
    seen.add(id);
    categories.push({ id, name, color: parseColor(row.color) });
  }
  return categories;
}
__name(parseCustomCategories, "parseCustomCategories");
function parseColor(value) {
  const text = String(value ?? "").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(text)) return text.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(text)) {
    return `#${text[1]}${text[1]}${text[2]}${text[2]}${text[3]}${text[3]}`.toLowerCase();
  }
  return "#475569";
}
__name(parseColor, "parseColor");
function parseCategoryOrder(value, builtins, customs) {
  let raw = value;
  if (typeof value === "string") {
    try {
      raw = JSON.parse(value);
    } catch {
      raw = [];
    }
  }
  const allowed = /* @__PURE__ */ new Set([...builtins, ...customs.map((item) => item.id)]);
  const ordered = [];
  const seen = /* @__PURE__ */ new Set();
  if (Array.isArray(raw)) {
    for (const item of raw.slice(0, 60)) {
      const id = String(item ?? "").trim().slice(0, 64);
      if (!id || !allowed.has(id) || seen.has(id)) continue;
      seen.add(id);
      ordered.push(id);
    }
  }
  for (const id of builtins) {
    if (!seen.has(id)) {
      seen.add(id);
      ordered.push(id);
    }
  }
  for (const item of customs) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      ordered.push(item.id);
    }
  }
  return ordered;
}
__name(parseCategoryOrder, "parseCategoryOrder");
function toMoney(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}
__name(toMoney, "toMoney");
function toText(value, max) {
  return String(value ?? "").trim().slice(0, max);
}
__name(toText, "toText");
function toDate(value) {
  const text = String(value ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : "";
}
__name(toDate, "toDate");
function parseIdList(value) {
  let raw = value;
  if (typeof value === "string") {
    try {
      raw = JSON.parse(value);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(raw)) return [];
  const ids = [];
  for (const item of raw.slice(0, 50)) {
    const id = String(item ?? "").trim().slice(0, 64);
    if (id) ids.push(id);
  }
  return ids;
}
__name(parseIdList, "parseIdList");
function parseExpenseOverrides(value, allowedIds) {
  let raw = value;
  if (typeof value === "string") {
    try {
      raw = JSON.parse(value);
    } catch {
      return {};
    }
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out = {};
  for (const [key, entry] of Object.entries(raw).slice(0, 50)) {
    const id = String(key ?? "").trim().slice(0, 64);
    if (!id) continue;
    if (allowedIds && !allowedIds.has(id)) continue;
    if (!entry || typeof entry !== "object") continue;
    const amount = toMoney(entry.amount);
    if (amount < 0) continue;
    out[id] = { amount };
  }
  return out;
}
__name(parseExpenseOverrides, "parseExpenseOverrides");

// src/rates.ts
var RATES_URL = "https://open.er-api.com/v6/latest/USD";
var FALLBACK_URL = "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json";
var CACHE_MS = 60 * 60 * 1e3;
var cached = null;
async function handleGetRates() {
  if (cached && Date.now() - cached.fetchedAt < CACHE_MS) {
    return json(cached.payload);
  }
  try {
    const payload = await fetchPrimaryRates();
    cached = { payload, fetchedAt: Date.now() };
    return json(payload);
  } catch (primaryError) {
    try {
      const payload = await fetchFallbackRates();
      cached = { payload, fetchedAt: Date.now() };
      return json(payload);
    } catch (fallbackError) {
      console.error("rates_error", {
        primary: primaryError instanceof Error ? primaryError.message : String(primaryError),
        fallback: fallbackError instanceof Error ? fallbackError.message : String(fallbackError)
      });
      // Older rates beat no rates: reuse the last good set if this Worker still has one.
      if (cached?.payload) return json({ ...cached.payload, stale: true });
      return errorJson(
        "Couldn't load today's exchange rates. Amounts in other currencies aren't converted yet. Same-currency numbers still work.",
        503
      );
    }
  }
}
__name(handleGetRates, "handleGetRates");
async function fetchPrimaryRates() {
  const response = await fetch(RATES_URL, { cf: { cacheTtl: 3600 } });
  if (!response.ok) throw new Error("Exchange-rate service is unavailable.");
  const body = await response.json();
  if (body.result !== "success" || !body.rates || typeof body.rates !== "object") {
    throw new Error("Exchange-rate service returned unusable data.");
  }
  return {
    base: body.base_code || "USD",
    date: body.time_last_update_utc || (/* @__PURE__ */ new Date()).toISOString(),
    rates: normalizeRates(body.rates),
    source: "open.er-api.com"
  };
}
__name(fetchPrimaryRates, "fetchPrimaryRates");
async function fetchFallbackRates() {
  const response = await fetch(FALLBACK_URL, { cf: { cacheTtl: 3600 } });
  if (!response.ok) throw new Error("Backup exchange-rate service is unavailable.");
  const body = await response.json();
  if (!body.usd || typeof body.usd !== "object") {
    throw new Error("Backup exchange-rate service returned unusable data.");
  }
  const rates = { USD: 1 };
  for (const [code, value] of Object.entries(body.usd)) {
    if (Number.isFinite(value)) rates[code.toUpperCase()] = Number(value);
  }
  return {
    base: "USD",
    date: body.date || (/* @__PURE__ */ new Date()).toISOString(),
    rates,
    source: "fawazahmed0/currency-api"
  };
}
__name(fetchFallbackRates, "fetchFallbackRates");
function normalizeRates(rates) {
  const out = { USD: 1 };
  for (const [code, value] of Object.entries(rates)) {
    if (Number.isFinite(value) && value > 0) out[code.toUpperCase()] = Number(value);
  }
  return out;
}
__name(normalizeRates, "normalizeRates");

// src/schema.ts
var SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS app_info (name TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS budgets (
  user_id TEXT PRIMARY KEY,
  current_balance REAL NOT NULL DEFAULT 0,
  display_currency TEXT NOT NULL DEFAULT 'USD',
  daily_target_enabled INTEGER NOT NULL DEFAULT 0,
  daily_target REAL NOT NULL DEFAULT 0,
  target_period TEXT NOT NULL DEFAULT 'daily',
  savings_goal_enabled INTEGER NOT NULL DEFAULT 0,
  savings_goal REAL NOT NULL DEFAULT 0,
  schedule_mode TEXT NOT NULL DEFAULT 'manual',
  manual_date TEXT,
  recurrence_type TEXT NOT NULL DEFAULT 'weekly',
  anchor_date TEXT,
  interval_count INTEGER NOT NULL DEFAULT 1,
  preview_starting_balance REAL NOT NULL DEFAULT 0,
  preview_included_ids TEXT NOT NULL DEFAULT '[]',
  preview_excluded_ids TEXT NOT NULL DEFAULT '[]',
  custom_income_categories TEXT NOT NULL DEFAULT '[]',
  custom_expense_categories TEXT NOT NULL DEFAULT '[]',
  income_category_order TEXT NOT NULL DEFAULT '[]',
  expense_category_order TEXT NOT NULL DEFAULT '[]',
  preview_expense_overrides TEXT NOT NULL DEFAULT '{}',
  bill_groups TEXT NOT NULL DEFAULT '[]',
  bill_group_order TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS incomes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  amount REAL NOT NULL DEFAULT 0,
  pay_date TEXT,
  category TEXT NOT NULL DEFAULT 'paycheck',
  recurring TEXT NOT NULL DEFAULT 'none',
  currency TEXT NOT NULL DEFAULT 'USD',
  sort_order INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  amount REAL NOT NULL DEFAULT 0,
  due_date TEXT,
  category TEXT NOT NULL DEFAULT 'other',
  recurring TEXT NOT NULL DEFAULT 'none',
  currency TEXT NOT NULL DEFAULT 'USD',
  group_id TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS preview_incomes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  amount REAL NOT NULL DEFAULT 0,
  pay_date TEXT,
  category TEXT NOT NULL DEFAULT 'paycheck',
  recurring TEXT NOT NULL DEFAULT 'none',
  currency TEXT NOT NULL DEFAULT 'USD',
  sort_order INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS preview_expenses (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  amount REAL NOT NULL DEFAULT 0,
  due_date TEXT,
  category TEXT NOT NULL DEFAULT 'other',
  recurring TEXT NOT NULL DEFAULT 'none',
  currency TEXT NOT NULL DEFAULT 'USD',
  group_id TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_incomes_user ON incomes(user_id);
CREATE INDEX IF NOT EXISTS idx_expenses_user ON expenses(user_id);
CREATE INDEX IF NOT EXISTS idx_preview_incomes_user ON preview_incomes(user_id);
CREATE INDEX IF NOT EXISTS idx_preview_expenses_user ON preview_expenses(user_id);
`;
// Raise this number whenever the tables or columns below change. It makes the setup run once more.
var SCHEMA_VERSION = "13";
var databaseReady = false;
// Every column added since the first version: table, column, type.
var ADDED_COLUMNS = [
  ["budgets", "display_currency", "TEXT NOT NULL DEFAULT 'USD'"],
  ["incomes", "currency", "TEXT NOT NULL DEFAULT 'USD'"],
  ["expenses", "currency", "TEXT NOT NULL DEFAULT 'USD'"],
  ["budgets", "preview_starting_balance", "REAL NOT NULL DEFAULT 0"],
  ["budgets", "preview_included_ids", "TEXT NOT NULL DEFAULT '[]'"],
  ["budgets", "preview_excluded_ids", "TEXT NOT NULL DEFAULT '[]'"],
  ["budgets", "custom_income_categories", "TEXT NOT NULL DEFAULT '[]'"],
  ["budgets", "custom_expense_categories", "TEXT NOT NULL DEFAULT '[]'"],
  ["budgets", "income_category_order", "TEXT NOT NULL DEFAULT '[]'"],
  ["budgets", "expense_category_order", "TEXT NOT NULL DEFAULT '[]'"],
  ["budgets", "preview_expense_overrides", "TEXT NOT NULL DEFAULT '{}'"],
  ["budgets", "bill_groups", "TEXT NOT NULL DEFAULT '[]'"],
  ["budgets", "bill_group_order", "TEXT NOT NULL DEFAULT '[]'"],
  ["expenses", "group_id", "TEXT NOT NULL DEFAULT ''"],
  ["expenses", "paid_with", "TEXT NOT NULL DEFAULT 'account'"], // or 'credit': charged to the credit card
  ["preview_expenses", "group_id", "TEXT NOT NULL DEFAULT ''"],
  ["spending", "category", "TEXT NOT NULL DEFAULT ''"],
  ["budgets", "balance_set_at", "TEXT"],
  ["budgets", "balance_paid_ids", "TEXT NOT NULL DEFAULT '[]'"],
  ["budgets", "card_payment_day", "INTEGER NOT NULL DEFAULT 0"],
  ["budgets", "card_closing_day", "INTEGER NOT NULL DEFAULT 31"],
  ["budgets", "card_closing_same_month", "INTEGER NOT NULL DEFAULT 0"],
  ["budgets", "check_card_digits", "TEXT NOT NULL DEFAULT ''"],
  ["spending", "bill_id", "TEXT NOT NULL DEFAULT ''"],
  ["spending", "covers", "TEXT NOT NULL DEFAULT '[]'"], // which purchases an early card payment was for
  ["spending", "note", "TEXT NOT NULL DEFAULT ''"],
  ["spending", "other_budget", "TEXT NOT NULL DEFAULT ''"], // for a transfer between your budgets: the other one
  ["unread_alerts", "reason", "TEXT NOT NULL DEFAULT ''"], // why an alert was skipped. Empty: it couldn't be read
  ["spending", "budget_id", "TEXT NOT NULL DEFAULT 'main'"],
  ["alert_keys", "budget_id", "TEXT NOT NULL DEFAULT 'main'"],
  ["unread_alerts", "budget_id", "TEXT NOT NULL DEFAULT 'main'"],
  ["budgets", "name", "TEXT NOT NULL DEFAULT ''"],
  ["budgets", "quick_buttons", "TEXT NOT NULL DEFAULT '[]'"],
  ["budgets", "card_statements", "TEXT NOT NULL DEFAULT '{}'"],
  ["budgets", "hide_repeats", "INTEGER NOT NULL DEFAULT 0"],
  ["budgets", "preview_month", "TEXT NOT NULL DEFAULT ''"],
  ["budgets", "preview_leftover", "INTEGER"],
  ...AUTH_COLUMNS
];
async function applySchema(db, from) {
  // A batch is one trip to the database, however many statements are in it.
  await db.batch(`${SCHEMA_SQL};${SPENDING_SCHEMA};${BUDGETS_SCHEMA};${AUTH_SCHEMA}`.split(";").map((part) => part.trim()).filter(Boolean).map((sql) => db.prepare(sql)));
  const tables = [...new Set(ADDED_COLUMNS.map(([table]) => table))];
  // One query for every table. (Joining them with UNION breaks: Cloudflare allows only five at a time.)
  const found = await db.prepare(
    "SELECT t.value AS t, c.name AS name FROM json_each(?) AS t JOIN pragma_table_info(t.value) AS c"
  ).bind(JSON.stringify(tables)).all();
  const have = new Set(found.results.map((row) => `${row.t}.${row.name}`));
  for (const [table, column, definition] of ADDED_COLUMNS) {
    if (!have.has(`${table}.${column}`)) await addColumnIfMissing(db, table, column, definition);
  }
  if (from < 10) await db.batch(COPY_OLD_KEYS.map((sql) => db.prepare(sql)));
  if (from < 12) await db.batch(TIDY_OLD_ALERTS.map((sql) => db.prepare(sql)));
}
__name(applySchema, "applySchema");
async function addColumnIfMissing(db, table, column, definition) {
  try {
    await db.prepare(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`).run();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/duplicate column/i.test(message)) throw error;
  }
}
__name(addColumnIfMissing, "addColumnIfMissing");
async function prepareDatabase(env) {
  if (databaseReady) return;
  // One quick look-up instead of 38 setup steps. Before this, every fresh copy of the Worker re-ran
  // the whole setup during someone's login, and one hiccup in any step made the login fail.
  const saved = await savedSchemaVersion(env.DB);
  if (saved !== SCHEMA_VERSION) {
    await applySchema(env.DB, Number(saved));
    // Written last, so a setup that stops halfway is run again next time.
    await env.DB.prepare(
      "INSERT INTO app_info (name, value) VALUES ('schema', ?) ON CONFLICT(name) DO UPDATE SET value = excluded.value"
    ).bind(SCHEMA_VERSION).run();
  }
  databaseReady = true;
}
async function savedSchemaVersion(db) {
  try {
    const row = await db.prepare("SELECT value FROM app_info WHERE name = 'schema'").first();
    return row?.value ?? "";
  } catch (error) {
    // The very first run: the table that holds the marker doesn't exist yet.
    if (/no such table/i.test(String(error?.message))) return "";
    throw error;
  }
}
__name(prepareDatabase, "prepareDatabase");

// src/index.ts
var MAX_BODY = 512 * 1024;
async function route(request, env) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/")) return errorJson("Not found.", 404);
  // Phones sending alerts have no page. Their key is checked instead.
  const isAlert = url.pathname === "/api/alerts" && request.method === "POST";
  if (!isAlert && fromAnotherSite(request)) return errorJson("That request didn't come from Payday.", 403);
  if (Number(request.headers.get("content-length")) > MAX_BODY) return errorJson("That's too much data to save.", 413);
  await prepareDatabase(env);
  if (isAlert) return handleAlert(request, env);
  if (url.pathname === "/api/rates" && request.method === "GET") return handleGetRates();
  const open = await handlePublicAuth(request, env);
  if (open) return open;

  const user = await getSessionUser(request, env);
  if (!user) return errorJson("Please log in.", 401);
  const account = (await handleAccount(request, env, user)) || (await handlePeople(request, env, user));
  if (account) return account;
  if (url.pathname === "/api/budgets" || url.pathname.startsWith("/api/budgets/")) {
    return handleBudgets(request, env, user);
  }
  const budgetId = await findBudget(request, env, user.id);
  if (!budgetId) return errorJson("That budget was deleted.", 404);
  if (url.pathname === "/api/budget" && request.method === "GET") return handleGetBudget(env, user, budgetId);
  if (url.pathname === "/api/budget" && request.method === "PUT") return handlePutBudget(request, env, user, budgetId);
  if (url.pathname === "/api/spending" || url.pathname.startsWith("/api/spending/")) {
    return handleSpending(request, env, user, CURRENCIES, budgetId);
  }
  if (url.pathname === "/api/alert-key" && ["POST", "DELETE"].includes(request.method)) {
    return handleAlertKey(request, env, user, budgetId);
  }
  if (url.pathname.startsWith("/api/unread/") && request.method === "DELETE") {
    return handleDismissUnread(env, user, url.pathname.slice("/api/unread/".length));
  }
  return errorJson("Not found.", 404);
}
var index_default = {
  async fetch(request, env) {
    try {
      return withProtection(await route(request, env));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Server error.";
      console.error("worker_error", { path: new URL(request.url).pathname, message });
      return withProtection(errorJson(message === "SESSION_SECRET is missing" ? "Server is missing SESSION_SECRET." : "Something went wrong. Try again.", 500));
    }
  }
};
export {
  index_default as default
};
//# sourceMappingURL=index.js.map

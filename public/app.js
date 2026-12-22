const INCOME_CATEGORIES = [
  ["paycheck", "Paycheck"],
  ["side-hustle", "Side hustle"],
  ["benefits", "Benefits"],
  ["other", "Other"],
];

const EXPENSE_CATEGORIES = [
  ["housing", "Housing"],
  ["utilities", "Utilities"],
  ["food", "Food"],
  ["transport", "Transport"],
  ["insurance", "Insurance"],
  ["subscriptions", "Subscriptions"],
  ["debt", "Debt"],
  ["other", "Other"],
];

const RECURRING_OPTIONS = [
  ["none", "None"],
  ["weekly", "Weekly"],
  ["biweekly", "Biweekly"],
  ["monthly", "Monthly"],
];

const CURRENCIES = [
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

const CURRENCY_CODES = CURRENCIES.map(([code]) => code);

const CATEGORY_SWATCHES = [
  "#be123c",
  "#c2410c",
  "#b45309",
  "#15803d",
  "#0f766e",
  "#0369a1",
  "#1d4ed8",
  "#6d28d9",
  "#4338ca",
  "#db2777",
  "#0d9488",
  "#65a30d",
  "#ea580c",
  "#475569",
];

const MAX_CUSTOM_CATEGORIES = 20;
const MAX_BILL_GROUPS = 20;

const REGION_CURRENCY = {
  US: "USD",
  GB: "GBP",
  CA: "CAD",
  MX: "MXN",
  JP: "JPY",
  AU: "AUD",
  NZ: "NZD",
  CH: "CHF",
  IN: "INR",
  BR: "BRL",
  KR: "KRW",
  CN: "CNY",
  SE: "SEK",
  NO: "NOK",
  DK: "DKK",
  PL: "PLN",
  ZA: "ZAR",
  HK: "HKD",
  SG: "SGD",
  PH: "PHP",
  CO: "COP",
  AR: "ARS",
  CL: "CLP",
  DE: "EUR",
  FR: "EUR",
  ES: "EUR",
  IT: "EUR",
  NL: "EUR",
  BE: "EUR",
  PT: "EUR",
  IE: "EUR",
  AT: "EUR",
  FI: "EUR",
  GR: "EUR",
};

const App = (() => {
  const els = {
    authScreen: document.getElementById("auth-screen"),
    appScreen: document.getElementById("app-screen"),
    authForm: document.getElementById("auth-form"),
    authEmail: document.getElementById("auth-email"),
    authPassword: document.getElementById("auth-password"),
    authSubmit: document.getElementById("auth-submit"),
    authError: document.getElementById("auth-error"),
    showLogin: document.getElementById("show-login"),
    showRegister: document.getElementById("show-register"),
    authSwitch: document.querySelector(".auth-switch"),
    authHeading: document.getElementById("auth-heading"),
    authPasswordHint: document.getElementById("auth-password-hint"),
    authTogglePassword: document.getElementById("auth-toggle-password"),
    authDemo: document.getElementById("auth-demo"),
    userEmail: document.getElementById("user-email"),
    saveStatus: document.getElementById("save-status"),
    saveNow: document.getElementById("save-now"),
    logout: document.getElementById("logout"),
    appError: document.getElementById("app-error"),
    appLoading: document.getElementById("app-loading"),
    paydayNudge: document.getElementById("payday-nudge"),
    emptyAddIncome: document.getElementById("empty-add-income"),
    emptyAddExpense: document.getElementById("empty-add-expense"),
    emptyAddPreviewIncome: document.getElementById("empty-add-preview-income"),
    usePaydayLeftover: document.getElementById("use-payday-leftover"),
    exportBudget: document.getElementById("export-budget"),
    helpCard: document.getElementById("help-card"),
    resultSavingsBox: document.querySelector(".result-savings"),
    resultAfterBox: document.querySelector(".result-after"),
    displayCurrency: document.getElementById("display-currency"),
    currentBalance: document.getElementById("current-balance"),
    dailyTargetEnabled: document.getElementById("daily-target-enabled"),
    dailyTarget: document.getElementById("daily-target"),
    targetPeriod: document.getElementById("target-period"),
    savingsGoalEnabled: document.getElementById("savings-goal-enabled"),
    savingsGoal: document.getElementById("savings-goal"),
    scheduleMode: document.getElementById("schedule-mode"),
    manualDate: document.getElementById("manual-date"),
    recurrenceType: document.getElementById("recurrence-type"),
    anchorDate: document.getElementById("anchor-date"),
    interval: document.getElementById("interval"),
    addIncome: document.getElementById("add-income"),
    addExpense: document.getElementById("add-expense"),
    incomesBody: document.getElementById("incomes-body"),
    expensesBody: document.getElementById("expenses-body"),
    incomesEmpty: document.getElementById("incomes-empty"),
    expensesEmpty: document.getElementById("expenses-empty"),
    daysRemaining: document.getElementById("days-remaining"),
    paydayLabel: document.getElementById("payday-label"),
    paydayIn: document.getElementById("payday-in"),
    leftover: document.getElementById("leftover"),
    leftoverBox: document.getElementById("leftover-box"),
    dailyAllowance: document.getElementById("daily-allowance"),
    weeklyAllowance: document.getElementById("weekly-allowance"),
    savingsPerDay: document.getElementById("savings-per-day"),
    afterSavings: document.getElementById("after-savings"),
    compactLabel: document.getElementById("compact-label"),
    compactValue: document.getElementById("compact-value"),
    resultsCurrency: document.getElementById("results-currency"),
    resultsToggle: document.getElementById("results-toggle"),
    resultsBody: document.getElementById("results-body"),
    warnings: document.getElementById("warnings"),
    ratesStatus: document.getElementById("rates-status"),
    importFile: document.getElementById("import-file"),
    importText: document.getElementById("import-text"),
    importPreview: document.getElementById("import-preview"),
    importApply: document.getElementById("import-apply"),
    importStatus: document.getElementById("import-status"),
    importPreviewBox: document.getElementById("import-preview-box"),
    resetBudget: document.getElementById("reset-budget"),
    tabPayday: document.getElementById("tab-payday"),
    tabPreview: document.getElementById("tab-preview"),
    previewMonthCopy: document.getElementById("preview-month-copy"),
    previewDisplayCurrency: document.getElementById("preview-display-currency"),
    previewStartingBalance: document.getElementById("preview-starting-balance"),
    addPreviewIncome: document.getElementById("add-preview-income"),
    previewIncomesBody: document.getElementById("preview-incomes-body"),
    previewIncomesEmpty: document.getElementById("preview-incomes-empty"),
    previewBillsBody: document.getElementById("preview-bills-body"),
    previewBillsEmpty: document.getElementById("preview-bills-empty"),
    addPreviewExpense: document.getElementById("add-preview-expense"),
    previewExpensesBody: document.getElementById("preview-expenses-body"),
    previewExpensesEmpty: document.getElementById("preview-expenses-empty"),
    emptyAddPreviewExpense: document.getElementById("empty-add-preview-expense"),
    previewCategorySpend: document.getElementById("preview-category-spend"),
    previewCategorySpendBody: document.getElementById("preview-category-spend-body"),
    daysRemainingLabel: document.getElementById("days-remaining-label"),
    paydayBoxLabel: document.getElementById("payday-box-label"),
    addIncomeCategory: document.getElementById("add-income-category"),
    addExpenseCategory: document.getElementById("add-expense-category"),
    colorLegend: document.getElementById("color-legend"),
    categoryDialog: document.getElementById("category-dialog"),
    categoryForm: document.getElementById("category-form"),
    categoryDialogTitle: document.getElementById("category-dialog-title"),
    categoryName: document.getElementById("category-name"),
    categoryColor: document.getElementById("category-color"),
    categorySwatches: document.getElementById("category-swatches"),
    categoryDialogError: document.getElementById("category-dialog-error"),
    categorySave: document.getElementById("category-save"),
    categoryDelete: document.getElementById("category-delete"),
    categoryCancel: document.getElementById("category-cancel"),
    arrangeIncomeCategories: document.getElementById("arrange-income-categories"),
    arrangeExpenseCategories: document.getElementById("arrange-expense-categories"),
    arrangeBillGroups: document.getElementById("arrange-bill-groups"),
    arrangePreviewBillGroups: document.getElementById("arrange-preview-bill-groups"),
    arrangeDialog: document.getElementById("arrange-dialog"),
    arrangeDialogTitle: document.getElementById("arrange-dialog-title"),
    arrangeList: document.getElementById("arrange-list"),
    arrangeDone: document.getElementById("arrange-done"),
    groupsDialog: document.getElementById("groups-dialog"),
    groupsList: document.getElementById("groups-list"),
    groupsAdd: document.getElementById("groups-add"),
    groupsDone: document.getElementById("groups-done"),
  };

  let mode = "login";
  let viewMode = "payday";
  let saveTimer = null;
  let budget = emptyBudget();
  let pendingImport = null;
  let ratesState = {
    status: "idle",
    rates: null,
    date: "",
    source: "",
    error: "",
  };
  let categoryDialogContext = {
    type: "expense",
    editId: null,
    rowKind: null,
    rowIndex: null,
  };
  let arrangeType = "expense";
  let arrangeDragId = null;
  let groupsDragKind = null;
  let groupsDragId = null;
  let saveState = "idle";
  let lastSavedAt = null;
  let saveErrorActive = false;

  function detectDefaultCurrency() {
    try {
      const locale = new Intl.Locale(navigator.language || "en-US").maximize();
      const region = locale.region;
      const mapped = REGION_CURRENCY[region];
      if (mapped && CURRENCY_CODES.includes(mapped)) return mapped;
    } catch {
      // Keep USD if the browser cannot tell us a region.
    }
    return "USD";
  }

  function asCurrency(value, fallback) {
    return CURRENCY_CODES.includes(value) ? value : fallback || detectDefaultCurrency();
  }

  function themeChoice() {
    const marked = document.documentElement.dataset.themeChoice;
    if (marked === "light" || marked === "dark" || marked === "system") return marked;
    try {
      const saved = localStorage.getItem("paydayTheme");
      if (saved === "light" || saved === "dark" || saved === "system") return saved;
    } catch {
      // Use system if storage is blocked.
    }
    return "system";
  }

  function resolvedTheme(choice) {
    if (choice === "light") return "light";
    if (choice === "dark") return "dark";
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  function applyThemeChoice(choice) {
    const next = choice === "light" || choice === "dark" ? choice : "system";
    document.documentElement.dataset.themeChoice = next;
    document.documentElement.dataset.theme = resolvedTheme(next);
    try {
      localStorage.setItem("paydayTheme", next);
    } catch {
      // Theme still applies for this visit.
    }
    document.querySelectorAll("[data-theme-choice]").forEach((button) => {
      button.setAttribute("aria-pressed", button.dataset.themeChoice === next ? "true" : "false");
    });
  }

  function watchSystemTheme() {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (themeChoice() === "system") applyThemeChoice("system");
    };
    if (media.addEventListener) media.addEventListener("change", onChange);
    else media.addListener(onChange);
  }

  function emptyBudget() {
    const currency = detectDefaultCurrency();
    return {
      currentBalance: 0,
      displayCurrency: currency,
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
      billGroupOrder: [],
    };
  }

  function newId() {
    return crypto.randomUUID();
  }

  function asBillGroups(value) {
    if (!Array.isArray(value)) return [];
    const seen = new Set();
    const list = [];
    for (const item of value.slice(0, MAX_BILL_GROUPS)) {
      const name = String(item?.name ?? "").trim().slice(0, 32);
      if (!name) continue;
      const id = String(item?.id ?? "").trim().slice(0, 64) || newId();
      if (seen.has(id)) continue;
      seen.add(id);
      list.push({ id, name });
    }
    return list;
  }

  function normalizeBillGroupOrder(preferred, groups) {
    const allowed = new Set((groups || []).map((item) => item.id));
    const ordered = [];
    const seen = new Set();
    for (const id of preferred || []) {
      if (!allowed.has(id) || seen.has(id)) continue;
      seen.add(id);
      ordered.push(id);
    }
    for (const group of groups || []) {
      if (!seen.has(group.id)) {
        seen.add(group.id);
        ordered.push(group.id);
      }
    }
    return ordered;
  }

  function ensureBillGroups() {
    if (!Array.isArray(budget.billGroups)) budget.billGroups = [];
    budget.billGroupOrder = normalizeBillGroupOrder(budget.billGroupOrder, budget.billGroups);
    return budget.billGroups;
  }

  function billGroupName(groupId) {
    if (!groupId) return "Ungrouped";
    const found = ensureBillGroups().find((item) => item.id === groupId);
    return found?.name || "Ungrouped";
  }

  function asGroupId(value, groups) {
    const id = String(value ?? "").trim().slice(0, 64);
    if (!id) return "";
    return (groups || ensureBillGroups()).some((item) => item.id === id) ? id : "";
  }

  function partitionExpenses(kind) {
    const items = listForKind(kind);
    const groups = ensureBillGroups();
    const order = budget.billGroupOrder || [];
    const buckets = order.map((id) => {
      const group = groups.find((item) => item.id === id);
      return {
        id,
        name: group?.name || "Group",
        entries: [],
      };
    });
    const byId = new Map(buckets.map((bucket) => [bucket.id, bucket]));
    const ungrouped = { id: "", name: "Ungrouped", entries: [] };
    items.forEach((item, index) => {
      const gid = asGroupId(item.groupId, groups);
      const entry = { item, index };
      if (gid && byId.has(gid)) byId.get(gid).entries.push(entry);
      else ungrouped.entries.push(entry);
    });
    return { buckets, ungrouped };
  }

  function flattenExpensePartitions(kind, buckets, ungrouped) {
    const next = [];
    for (const bucket of buckets) {
      for (const entry of bucket.entries) next.push(entry.item);
    }
    for (const entry of ungrouped.entries) next.push(entry.item);
    if (kind === "preview-expense") budget.previewExpenses = next;
    else budget.expenses = next;
  }

  function moveExpenseInGroup(kind, index, direction) {
    const { buckets, ungrouped } = partitionExpenses(kind);
    const all = [...buckets, ungrouped];
    for (const bucket of all) {
      const pos = bucket.entries.findIndex((entry) => entry.index === index);
      if (pos < 0) continue;
      const target = direction === "up" ? pos - 1 : pos + 1;
      if (target < 0 || target >= bucket.entries.length) return false;
      const copy = [...bucket.entries];
      const [row] = copy.splice(pos, 1);
      copy.splice(target, 0, row);
      bucket.entries = copy;
      flattenExpensePartitions(kind, buckets, ungrouped);
      return true;
    }
    return false;
  }

  function moveBillGroup(id, direction) {
    ensureBillGroups();
    const order = [...budget.billGroupOrder];
    const index = order.indexOf(id);
    if (index < 0) return;
    const target = direction === "up" ? index - 1 : index + 1;
    if (target < 0 || target >= order.length) return;
    const next = [...order];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    budget.billGroupOrder = next;
  }

  function placeBillGroup(id, beforeId) {
    ensureBillGroups();
    const order = budget.billGroupOrder.filter((item) => item !== id);
    if (!beforeId) order.push(id);
    else {
      const index = order.indexOf(beforeId);
      if (index < 0) order.push(id);
      else order.splice(index, 0, id);
    }
    budget.billGroupOrder = order;
  }

  function addBillGroup(name) {
    ensureBillGroups();
    if (budget.billGroups.length >= MAX_BILL_GROUPS) return null;
    const trimmed = String(name || "").trim().slice(0, 32);
    if (!trimmed) return null;
    const created = { id: `g_${newId().replaceAll("-", "").slice(0, 16)}`, name: trimmed };
    budget.billGroups = [...budget.billGroups, created];
    budget.billGroupOrder = [...budget.billGroupOrder, created.id];
    return created;
  }

  function renameBillGroup(id, name) {
    const trimmed = String(name || "").trim().slice(0, 32);
    if (!trimmed) return false;
    ensureBillGroups();
    const index = budget.billGroups.findIndex((item) => item.id === id);
    if (index < 0) return false;
    budget.billGroups = budget.billGroups.map((item, i) =>
      i === index ? { ...item, name: trimmed } : item,
    );
    return true;
  }

  function deleteBillGroup(id) {
    ensureBillGroups();
    if (!budget.billGroups.some((item) => item.id === id)) return;
    budget.billGroups = budget.billGroups.filter((item) => item.id !== id);
    budget.billGroupOrder = budget.billGroupOrder.filter((item) => item !== id);
    for (const list of [budget.expenses, budget.previewExpenses]) {
      (list || []).forEach((item, index) => {
        if (item.groupId === id) list[index] = { ...item, groupId: "" };
      });
    }
  }

  function asExpenseOverrides(value, expenseIds) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    const allowed = expenseIds ? new Set(expenseIds) : null;
    const out = {};
    for (const [key, entry] of Object.entries(value).slice(0, 50)) {
      const id = String(key ?? "").trim().slice(0, 64);
      if (!id) continue;
      if (allowed && !allowed.has(id)) continue;
      if (!entry || typeof entry !== "object") continue;
      const amount = money(entry.amount);
      out[id] = { amount };
    }
    return out;
  }

  function previewAmountForExpense(expense, state) {
    const override = (state.previewExpenseOverrides || {})[expense.id];
    if (override && Number.isFinite(Number(override.amount))) {
      return money(override.amount);
    }
    return money(expense.amount);
  }

  function setPreviewOverride(expenseId, amount) {
    const next = { ...(budget.previewExpenseOverrides || {}) };
    const base = (budget.expenses || []).find((item) => item.id === expenseId);
    if (!base) return;
    const value = money(amount);
    if (value === money(base.amount)) {
      delete next[expenseId];
    } else {
      next[expenseId] = { amount: value };
    }
    budget.previewExpenseOverrides = next;
  }

  function money(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.round(n * 100) / 100;
  }

  function asDate(value) {
    const text = String(value ?? "").trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : "";
  }

  function asRecurring(value) {
    return ["none", "weekly", "biweekly", "monthly"].includes(value) ? value : "none";
  }

  function isIncomeKind(kind) {
    return kind === "income" || kind === "preview-income";
  }

  function customListForType(type) {
    return type === "income" ? budget.customIncomeCategories || [] : budget.customExpenseCategories || [];
  }

  function setCustomListForType(type, list) {
    if (type === "income") budget.customIncomeCategories = list;
    else budget.customExpenseCategories = list;
  }

  function orderListForType(type) {
    return type === "income" ? budget.incomeCategoryOrder || [] : budget.expenseCategoryOrder || [];
  }

  function setOrderListForType(type, list) {
    if (type === "income") budget.incomeCategoryOrder = list;
    else budget.expenseCategoryOrder = list;
  }

  function defaultCategoryIds(type, customs) {
    const builtins = type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    const custom = customs || customListForType(type);
    return [...builtins.map(([id]) => id), ...custom.map((item) => item.id)];
  }

  function normalizeCategoryOrder(type, preferred, customs) {
    const defaults = defaultCategoryIds(type, customs);
    const allowed = new Set(defaults);
    const ordered = [];
    const seen = new Set();
    for (const id of preferred || []) {
      if (!allowed.has(id) || seen.has(id)) continue;
      seen.add(id);
      ordered.push(id);
    }
    for (const id of defaults) {
      if (!seen.has(id)) {
        seen.add(id);
        ordered.push(id);
      }
    }
    return ordered;
  }

  function ensureCategoryOrder(type) {
    const next = normalizeCategoryOrder(type, orderListForType(type), customListForType(type));
    setOrderListForType(type, next);
    return next;
  }

  function moveCategoryInOrder(type, id, direction) {
    const order = ensureCategoryOrder(type);
    const index = order.indexOf(id);
    if (index < 0) return;
    const target = direction === "up" ? index - 1 : index + 1;
    if (target < 0 || target >= order.length) return;
    const next = [...order];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    setOrderListForType(type, next);
  }

  function placeCategoryInOrder(type, id, beforeId) {
    const order = ensureCategoryOrder(type).filter((item) => item !== id);
    if (!beforeId) {
      order.push(id);
    } else {
      const index = order.indexOf(beforeId);
      if (index < 0) order.push(id);
      else order.splice(index, 0, id);
    }
    setOrderListForType(type, order);
  }

  function parseColor(value, fallback) {
    const text = String(value ?? "").trim();
    if (/^#[0-9a-fA-F]{6}$/.test(text)) return text.toLowerCase();
    if (/^#[0-9a-fA-F]{3}$/.test(text)) {
      return `#${text[1]}${text[1]}${text[2]}${text[2]}${text[3]}${text[3]}`.toLowerCase();
    }
    return fallback || "#475569";
  }

  function builtinCategoryIds() {
    return [...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES].map(([id]) => id);
  }

  function asCustomCategories(value) {
    if (!Array.isArray(value)) return [];
    const seen = new Set();
    const list = [];
    for (const item of value.slice(0, MAX_CUSTOM_CATEGORIES)) {
      const name = String(item?.name ?? "").trim().slice(0, 32);
      if (!name) continue;
      const id = String(item?.id ?? "").trim().slice(0, 64) || newId();
      if (seen.has(id) || builtinCategoryIds().includes(id)) continue;
      seen.add(id);
      list.push({ id, name, color: parseColor(item?.color) });
    }
    return list;
  }

  function asCategory(value, builtins, customs, fallback) {
    if (typeof value !== "string" || !value) return fallback;
    if (builtins.some(([id]) => id === value)) return value;
    if ((customs || []).some((item) => item.id === value)) return value;
    return fallback;
  }

  function nextSwatchColor(type) {
    const used = new Set(customListForType(type).map((item) => item.color));
    return CATEGORY_SWATCHES.find((color) => !used.has(color)) || CATEGORY_SWATCHES[0];
  }

  function categoryMeta(kind, id) {
    const income = isIncomeKind(kind);
    const builtins = income ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    const found = builtins.find(([value]) => value === id);
    if (found) return { id: found[0], name: found[1], color: null, custom: false };
    const custom = customListForType(income ? "income" : "expense").find((item) => item.id === id);
    if (custom) return { id: custom.id, name: custom.name, color: custom.color, custom: true };
    return { id: id || "other", name: "Other", color: null, custom: false };
  }

  function allCategoryOptions(kind) {
    const type = isIncomeKind(kind) ? "income" : "expense";
    return ensureCategoryOrder(type).map((id) => categoryMeta(kind, id));
  }

  function categoryChipClass(meta) {
    return meta.custom ? "cat-chip cat-custom" : `cat-chip cat-${meta.id}`;
  }

  function categoryStyle(meta) {
    return meta.color ? `style="--cat:${escapeHtml(meta.color)}"` : "";
  }

  function looksLikeOldBudget(value) {
    if (!value || typeof value !== "object") return false;
    return (
      "balance" in value ||
      "scheduleMode" in value ||
      "bills" in value ||
      "recurrence" in value ||
      "schedule" in value
    );
  }

  function looksLikeNewBudget(value) {
    if (!value || typeof value !== "object") return false;
    return (
      "currentBalance" in value ||
      "incomes" in value ||
      "expenses" in value ||
      "manualDate" in value
    );
  }

  function mapOldBills(bills, currency) {
    if (!Array.isArray(bills)) return [];
    return bills.slice(0, 50).map((bill) => ({
      id: newId(),
      name: String(bill?.name ?? "").trim().slice(0, 80),
      amount: money(bill?.amount),
      dueDate: asDate(bill?.dueDate),
      category: "other",
      recurring: asRecurring(bill?.recurring || "none"),
      currency,
      groupId: "",
    }));
  }

  function mapOldBudget(data) {
    const schedule = data.schedule && typeof data.schedule === "object" ? data.schedule : {};
    const recurrence = data.recurrence && typeof data.recurrence === "object" ? data.recurrence : {};
    const legacyTarget = money(data.target);
    const dailyTarget = money(data.dailyTarget ?? legacyTarget);
    const currency = asCurrency(data.displayCurrency, "USD");
    return {
      currentBalance: money(data.balance),
      displayCurrency: currency,
      dailyTargetEnabled: Boolean(data.dailyTargetEnabled) || legacyTarget > 0,
      dailyTarget,
      targetPeriod: data.targetPeriod === "weekly" ? "weekly" : "daily",
      savingsGoalEnabled: Boolean(data.savingsGoalEnabled),
      savingsGoal: money(data.savingsGoal),
      scheduleMode: data.scheduleMode === "recurring" || schedule.type ? "recurring" : "manual",
      manualDate: asDate(data.manualDate),
      recurrenceType: ["weekly", "biweekly", "monthly"].includes(recurrence.type || schedule.type)
        ? recurrence.type || schedule.type
        : "weekly",
      anchorDate: asDate(recurrence.anchorDate || schedule.anchorDate),
      interval: Math.max(1, Number(recurrence.interval ?? schedule.interval) || 1),
      incomes: [],
      expenses: mapOldBills(data.bills, currency),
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
      billGroupOrder: [],
    };
  }

  function mapNewBudget(data) {
    const incomes = Array.isArray(data.incomes) ? data.incomes : [];
    const expenses = Array.isArray(data.expenses) ? data.expenses : [];
    const displayCurrency = asCurrency(data.displayCurrency, detectDefaultCurrency());
    const customIncomeCategories = asCustomCategories(data.customIncomeCategories);
    const customExpenseCategories = asCustomCategories(data.customExpenseCategories);
    const billGroups = asBillGroups(data.billGroups);
    const billGroupOrder = normalizeBillGroupOrder(
      Array.isArray(data.billGroupOrder) ? data.billGroupOrder : [],
      billGroups,
    );
    const incomeCategoryOrder = normalizeCategoryOrder(
      "income",
      Array.isArray(data.incomeCategoryOrder) ? data.incomeCategoryOrder : [],
      customIncomeCategories,
    );
    const expenseCategoryOrder = normalizeCategoryOrder(
      "expense",
      Array.isArray(data.expenseCategoryOrder) ? data.expenseCategoryOrder : [],
      customExpenseCategories,
    );
    return {
      currentBalance: money(data.currentBalance),
      displayCurrency,
      dailyTargetEnabled: Boolean(data.dailyTargetEnabled),
      dailyTarget: money(data.dailyTarget),
      targetPeriod: data.targetPeriod === "weekly" ? "weekly" : "daily",
      savingsGoalEnabled: Boolean(data.savingsGoalEnabled),
      savingsGoal: money(data.savingsGoal),
      scheduleMode: data.scheduleMode === "recurring" ? "recurring" : "manual",
      manualDate: asDate(data.manualDate),
      recurrenceType: ["weekly", "biweekly", "monthly"].includes(data.recurrenceType)
        ? data.recurrenceType
        : "weekly",
      anchorDate: asDate(data.anchorDate),
      interval: Math.max(1, Number(data.interval) || 1),
      incomes: incomes.slice(0, 50).map((item) => ({
        id: item?.id ? String(item.id).slice(0, 64) : newId(),
        name: String(item?.name ?? "").trim().slice(0, 80),
        amount: money(item?.amount),
        payDate: asDate(item?.payDate),
        category: asCategory(item?.category, INCOME_CATEGORIES, customIncomeCategories, "paycheck"),
        recurring: asRecurring(item?.recurring),
        currency: asCurrency(item?.currency, displayCurrency),
      })),
      expenses: expenses.slice(0, 50).map((item) => ({
        id: item?.id ? String(item.id).slice(0, 64) : newId(),
        name: String(item?.name ?? "").trim().slice(0, 80),
        amount: money(item?.amount),
        dueDate: asDate(item?.dueDate),
        category: asCategory(item?.category, EXPENSE_CATEGORIES, customExpenseCategories, "other"),
        recurring: asRecurring(item?.recurring),
        currency: asCurrency(item?.currency, displayCurrency),
        groupId: asGroupId(item?.groupId, billGroups),
      })),
      previewStartingBalance: money(data.previewStartingBalance),
      previewIncomes: mapIncomeList(data.previewIncomes, displayCurrency, customIncomeCategories),
      previewExpenses: mapExpenseList(
        data.previewExpenses,
        displayCurrency,
        customExpenseCategories,
        billGroups,
      ),
      previewIncludedExpenseIds: asIdList(data.previewIncludedExpenseIds),
      previewExcludedExpenseIds: asIdList(data.previewExcludedExpenseIds),
      previewExpenseOverrides: asExpenseOverrides(
        data.previewExpenseOverrides,
        expenses.slice(0, 50).map((item) => (item?.id ? String(item.id).slice(0, 64) : "")).filter(Boolean),
      ),
      customIncomeCategories,
      customExpenseCategories,
      incomeCategoryOrder,
      expenseCategoryOrder,
      billGroups,
      billGroupOrder,
    };
  }

  function mapIncomeList(items, displayCurrency, customs) {
    if (!Array.isArray(items)) return [];
    return items.slice(0, 50).map((item) => ({
      id: item?.id ? String(item.id).slice(0, 64) : newId(),
      name: String(item?.name ?? "").trim().slice(0, 80),
      amount: money(item?.amount),
      payDate: asDate(item?.payDate),
      category: asCategory(item?.category, INCOME_CATEGORIES, customs || [], "paycheck"),
      recurring: asRecurring(item?.recurring),
      currency: asCurrency(item?.currency, displayCurrency),
    }));
  }

  function mapExpenseList(items, displayCurrency, customs, groups) {
    if (!Array.isArray(items)) return [];
    return items.slice(0, 50).map((item) => ({
      id: item?.id ? String(item.id).slice(0, 64) : newId(),
      name: String(item?.name ?? "").trim().slice(0, 80),
      amount: money(item?.amount),
      dueDate: asDate(item?.dueDate),
      category: asCategory(item?.category, EXPENSE_CATEGORIES, customs || [], "other"),
      recurring: asRecurring(item?.recurring),
      currency: asCurrency(item?.currency, displayCurrency),
      groupId: asGroupId(item?.groupId, groups || []),
    }));
  }

  function asIdList(value) {
    if (!Array.isArray(value)) return [];
    return value
      .map((item) => String(item ?? "").trim().slice(0, 64))
      .filter(Boolean)
      .slice(0, 50);
  }

  function parseImportedBudget(payload) {
    if (payload == null || typeof payload !== "object") {
      return { ok: false, message: "This file has no budget data." };
    }
    let data = payload;
    if (payload.version === 1 && payload.data && typeof payload.data === "object") {
      data = payload.data;
    }
    if (looksLikeNewBudget(data) && !looksLikeOldBudget(data)) {
      return { ok: true, budget: mapNewBudget(data), source: "new" };
    }
    if (looksLikeOldBudget(data) || looksLikeOldBudget(payload)) {
      const oldData = looksLikeOldBudget(data) ? data : payload;
      return { ok: true, budget: mapOldBudget(oldData), source: "old" };
    }
    return {
      ok: false,
      message:
        "This JSON is not from the old Payday Calculator. Use the Export button on the old site. The file is usually named payday-session.json.",
    };
  }

  function formatMoneyPreview(value, currency) {
    return formatMoney(Number(value), currency || "USD");
  }

  function showImportStatus(message, kind) {
    els.importStatus.hidden = !message;
    els.importStatus.textContent = message || "";
    els.importStatus.className = kind || "muted";
  }

  function clearImportPreview() {
    pendingImport = null;
    els.importApply.disabled = true;
    els.importPreviewBox.hidden = true;
    els.importPreviewBox.replaceChildren();
  }

  function renderImportPreview(mapped, source) {
    pendingImport = mapped;
    els.importApply.disabled = false;
    els.importPreviewBox.hidden = false;
    const payday =
      mapped.scheduleMode === "manual"
        ? mapped.manualDate || "no date yet"
        : `${mapped.recurrenceType} from ${mapped.anchorDate || "no anchor date"}`;
    const expenseLines =
      mapped.expenses.length === 0
        ? "<li>No bills in this file.</li>"
        : mapped.expenses
            .map(
              (item) =>
                `<li>${escapeHtml(item.name || "Unnamed")} — ${formatMoneyPreview(item.amount, item.currency)}${item.dueDate ? ` due ${item.dueDate}` : ""}</li>`,
            )
            .join("");
    els.importPreviewBox.innerHTML = `
      <p><strong>This looks like a ${source === "old" ? "Payday Calculator" : "budget"} file.</strong> Nothing has been saved yet.</p>
      <p>Cash on hand: <strong>${formatMoneyPreview(mapped.currentBalance, mapped.displayCurrency)}</strong><br />
      Leftover currency: <strong>${escapeHtml(mapped.displayCurrency)}</strong><br />
      Payday: <strong>${escapeHtml(payday)}</strong><br />
      Bills to import: <strong>${mapped.expenses.length}</strong></p>
      <ul>${expenseLines}</ul>
      <p class="muted">If you continue, this will replace the budget currently saved on your account. You can still edit after that. Old files are treated as US dollars unless they already include a currency.</p>
    `;
  }

  function escapeHtml(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function previewImportText(raw) {
    clearImportPreview();
    if (!raw || !String(raw).trim()) {
      showImportStatus("Paste JSON or choose a file first.", "warning");
      return;
    }
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      showImportStatus("That is not valid JSON. Open payday-session.json and copy all of it.", "danger");
      return;
    }
    const result = parseImportedBudget(parsed);
    if (!result.ok) {
      showImportStatus(result.message, "danger");
      return;
    }
    showImportStatus("Preview ready. Check the list below, then confirm if it looks right.", "success");
    renderImportPreview(result.budget, result.source);
  }

  async function api(path, options = {}) {
    const response = await fetch(path, {
      credentials: "same-origin",
      headers: { "content-type": "application/json", ...(options.headers || {}) },
      ...options,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.error || "Request failed.");
      error.status = response.status;
      throw error;
    }
    return data;
  }

  const DEMO_LOGIN = { email: "demo@local.test", password: "payday-demo" };

  function setAuthMode(next) {
    mode = next === "register" ? "register" : "login";
    const isLogin = mode === "login";
    // The switch at the top only picks the mode; the one real submit button is below the form.
    els.authSwitch.dataset.mode = mode;
    els.showLogin.classList.toggle("is-active", isLogin);
    els.showRegister.classList.toggle("is-active", !isLogin);
    els.showLogin.setAttribute("aria-selected", String(isLogin));
    els.showRegister.setAttribute("aria-selected", String(!isLogin));
    els.authHeading.textContent = isLogin ? "Welcome back" : "Create your account";
    els.authSubmit.textContent = isLogin ? "Log in" : "Create account";
    els.authPassword.autocomplete = isLogin ? "current-password" : "new-password";
    els.authPasswordHint.hidden = isLogin;
    els.authError.hidden = true;
  }

  function showAuthError(message) {
    els.authError.hidden = !message;
    els.authError.textContent = message || "";
  }

  function authProblem(email, password) {
    if (!email.trim()) return "Enter your email.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return "That email doesn't look right.";
    if (!password) return "Enter your password.";
    if (mode === "register" && password.length < 8) return "Use at least 8 characters for your password.";
    return "";
  }

  async function submitAuth(path, email, password) {
    showAuthError("");
    els.authSubmit.disabled = true;
    els.authDemo.disabled = true;
    const label = els.authSubmit.textContent;
    els.authSubmit.textContent = mode === "login" ? "Logging in…" : "Creating account…";
    try {
      const data = await api(path, {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), password }),
      });
      els.authPassword.value = "";
      await loadPlanner(data.user.email);
    } catch (error) {
      showAuthError(error.message);
    } finally {
      els.authSubmit.disabled = false;
      els.authDemo.disabled = false;
      els.authSubmit.textContent = label;
    }
  }

  function showAuth() {
    els.authScreen.hidden = false;
    els.appScreen.hidden = true;
  }

  function showApp(email) {
    els.authScreen.hidden = true;
    els.appScreen.hidden = false;
    els.userEmail.textContent = email;
  }

  function formatSavedTime(date) {
    try {
      return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    } catch {
      return date.toTimeString().slice(0, 5);
    }
  }

  function setStatus(text, kind) {
    els.saveStatus.textContent = text;
    els.saveStatus.className = `save-status ${kind || "muted"}`;
  }

  function showSaveIdle() {
    if (saveErrorActive) return;
    if (lastSavedAt) {
      setStatus(`Saved · ${formatSavedTime(lastSavedAt)}`, "success");
      return;
    }
    setStatus("Not saved yet", "muted");
  }

  function showSaveSaving() {
    saveState = "saving";
    setStatus("Saving…", "muted");
  }

  function showSaveSuccess() {
    saveState = "saved";
    saveErrorActive = false;
    els.saveNow.hidden = true;
    lastSavedAt = new Date();
    setStatus(`Saved · ${formatSavedTime(lastSavedAt)}`, "success");
  }

  function showSaveError(message) {
    saveState = "error";
    saveErrorActive = true;
    els.saveNow.hidden = false;
    setStatus(message || "Could not save", "danger");
  }

  function syncScheduleFields() {
    const mode = els.scheduleMode.value === "recurring" ? "recurring" : "manual";
    document.querySelectorAll("[data-schedule-fields]").forEach((node) => {
      node.hidden = node.dataset.scheduleFields !== mode;
    });
  }

  function syncGoalFields() {
    const targetOn = els.dailyTargetEnabled.checked;
    const savingsOn = els.savingsGoalEnabled.checked;
    document.querySelectorAll('[data-goal-fields="daily-target"]').forEach((node) => {
      node.classList.toggle("is-disabled", !targetOn);
      node.querySelectorAll("input, select").forEach((input) => {
        input.disabled = !targetOn;
      });
    });
    document.querySelectorAll('[data-goal-fields="savings-goal"]').forEach((node) => {
      node.classList.toggle("is-disabled", !savingsOn);
      node.querySelectorAll("input, select").forEach((input) => {
        input.disabled = !savingsOn;
      });
    });
  }

  function syncPaydayNudge() {
    if (!els.paydayNudge) return;
    if (viewMode !== "payday") {
      els.paydayNudge.hidden = true;
      return;
    }
    const payday = getNextPayday(budget);
    els.paydayNudge.hidden = Boolean(payday);
  }

  function focusNewRowName(kind) {
    const body =
      kind === "preview-income"
        ? els.previewIncomesBody
        : kind === "preview-expense"
          ? els.previewExpensesBody
          : kind === "income"
            ? els.incomesBody
            : els.expensesBody;
    const names = body.querySelectorAll('[data-field="name"]');
    const last = names[names.length - 1];
    if (last instanceof HTMLElement) last.focus();
  }

  function addIncomeRow() {
    budget.incomes.push({
      id: newId(),
      name: "",
      amount: 0,
      payDate: "",
      category: "paycheck",
      recurring: "none",
      currency: budget.displayCurrency || detectDefaultCurrency(),
    });
    renderList("income");
    focusNewRowName("income");
    scheduleSave();
  }

  function addExpenseRow() {
    budget.expenses.push({
      id: newId(),
      name: "",
      amount: 0,
      dueDate: "",
      category: "other",
      recurring: "none",
      currency: budget.displayCurrency || detectDefaultCurrency(),
      groupId: "",
    });
    renderList("expense");
    renderPreviewBills();
    focusNewRowName("expense");
    scheduleSave();
  }

  function addPreviewIncomeRow() {
    budget.previewIncomes.push({
      id: newId(),
      name: "",
      amount: 0,
      payDate: "",
      category: "paycheck",
      recurring: "none",
      currency: budget.displayCurrency || detectDefaultCurrency(),
    });
    renderList("preview-income");
    focusNewRowName("preview-income");
    scheduleSave();
  }

  function addPreviewExpenseRow() {
    if (!Array.isArray(budget.previewExpenses)) budget.previewExpenses = [];
    budget.previewExpenses.push({
      id: newId(),
      name: "",
      amount: 0,
      dueDate: "",
      category: "other",
      recurring: "none",
      currency: budget.displayCurrency || detectDefaultCurrency(),
      groupId: "",
    });
    renderList("preview-expense");
    focusNewRowName("preview-expense");
    renderResults();
    scheduleSave();
  }

  function usePaydayLeftoverAsStarting() {
    const result = calculate(budget);
    if (result.leftover == null || !Number.isFinite(result.leftover)) {
      showAppError("This payday leftover is not ready yet. Set a future payday first.");
      return;
    }
    const amount = Math.max(0, Math.round(result.leftover * 100) / 100);
    els.previewStartingBalance.value = String(amount);
    budget.previewStartingBalance = amount;
    showAppError("");
    renderResults();
    scheduleSave();
  }

  function exportBudgetJson() {
    readForm();
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      data: budget,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "payday-session.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function setupHelpCard() {
    if (!els.helpCard) return;
    // Help starts closed so the planner gets the space; it remembers if you open it.
    try {
      els.helpCard.open = localStorage.getItem("paydayHelpOpen") === "1";
    } catch {
      els.helpCard.open = false;
    }
    els.helpCard.addEventListener("toggle", () => {
      try {
        localStorage.setItem("paydayHelpOpen", els.helpCard.open ? "1" : "0");
      } catch {
        // Fine if storage is blocked.
      }
    });
  }

  function showAppError(message) {
    els.appError.hidden = !message;
    els.appError.textContent = message || "";
  }

  function toLocalMidnight(date) {
    const local = new Date(date);
    local.setHours(0, 0, 0, 0);
    return local;
  }

  function parseYMD(value) {
    if (!value) return null;
    const parsed = new Date(`${value}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return null;
    return toLocalMidnight(parsed);
  }

  function formatYMD(date) {
    if (!date) return "";
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function formatFriendlyDate(date) {
    try {
      const sameYear = date.getFullYear() === new Date().getFullYear();
      return date.toLocaleDateString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
        ...(sameYear ? {} : { year: "numeric" }),
      });
    } catch {
      return formatYMD(date);
    }
  }

  function daysBetween(start, end) {
    // Round, not floor: a day that is 23 or 25 hours long still counts as one day.
    return Math.round((end.getTime() - start.getTime()) / 86400000);
  }

  function clampDay(year, monthIndex, day) {
    const lastDay = new Date(year, monthIndex + 1, 0).getDate();
    return Math.min(day, lastDay);
  }

  function addMonthsClamped(date, months) {
    const year = date.getFullYear();
    const monthIndex = date.getMonth() + months;
    const day = date.getDate();
    const target = new Date(year, monthIndex, 1);
    const clampedDay = clampDay(target.getFullYear(), target.getMonth(), day);
    return new Date(target.getFullYear(), target.getMonth(), clampedDay);
  }

  function addDays(date, days) {
    // Calendar days, not 24-hour blocks, so clock changes never shift the date.
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  }

  // The nth repeat is always counted from the original date. Stepping from the last result
  // made a 31st payday turn into the 28th after February and stay there.
  function nthOccurrence(start, type, step, n) {
    if (type === "monthly") return addMonthsClamped(start, step * n);
    const weeks = type === "biweekly" ? step * 2 : step;
    return addDays(start, weeks * 7 * n);
  }

  function resolveRecurringDate(anchorDate, type, interval, afterDate) {
    if (!anchorDate) return null;
    const anchor = parseYMD(anchorDate);
    if (!anchor) return null;
    const baseInterval = Math.max(1, Number(interval) || 1);
    for (let n = 0; n < 5000; n += 1) {
      const current = nthOccurrence(anchor, type, baseInterval, n);
      if (current > afterDate) return current;
    }
    return null;
  }

  function getNextPayday(state) {
    const today = toLocalMidnight(new Date());
    if (state.scheduleMode === "manual") {
      const manual = parseYMD(state.manualDate);
      if (!manual) return null;
      return manual > today ? manual : null;
    }
    return resolveRecurringDate(state.anchorDate, state.recurrenceType, state.interval, today);
  }

  function getOccurrences(itemDate, recurring, rangeStart, rangeEnd) {
    const occurrences = [];
    const due = parseYMD(itemDate);
    if (!due) return occurrences;
    if (recurring === "none") {
      if (due >= rangeStart && due < rangeEnd) occurrences.push(due);
      return occurrences;
    }
    for (let n = 0; n < 5000; n += 1) {
      const current = nthOccurrence(due, recurring, 1, n);
      if (current >= rangeEnd) break;
      if (current >= rangeStart) occurrences.push(current);
    }
    return occurrences;
  }

  function nextCalendarMonth() {
    const today = toLocalMidnight(new Date());
    const start = new Date(today.getFullYear(), today.getMonth() + 1, 1);
    const end = new Date(today.getFullYear(), today.getMonth() + 2, 1);
    return { start, end, days: daysBetween(start, end), label: start.toLocaleDateString(undefined, { month: "long", year: "numeric" }) };
  }

  function isMonthlyBill(expense) {
    return expense.recurring === "monthly";
  }

  function isPreviewBillIncluded(expense, state) {
    const included = state.previewIncludedExpenseIds || [];
    const excluded = state.previewExcludedExpenseIds || [];
    if (isMonthlyBill(expense)) return !excluded.includes(expense.id);
    return included.includes(expense.id);
  }

  function includedPreviewExpenses(state) {
    return (state.expenses || []).filter((expense) => isPreviewBillIncluded(expense, state));
  }

  function previewOccurrenceCount(item, rangeStart, rangeEnd) {
    if (item.recurring === "monthly") {
      if (item.dueDate) {
        return getOccurrences(item.dueDate, "monthly", rangeStart, rangeEnd).length;
      }
      return 1;
    }
    if (item.recurring === "weekly" || item.recurring === "biweekly") {
      return getOccurrences(item.dueDate, item.recurring, rangeStart, rangeEnd).length;
    }
    return 1;
  }

  function sumPreviewItems(items, displayCurrency, dateField, rangeStart, rangeEnd, countFn) {
    let total = 0;
    let missingRates = false;
    let missingCode = "";
    for (const item of items) {
      const amount = Number(item.amount) || 0;
      if (amount < 0) continue;
      const count = countFn
        ? countFn(item, rangeStart, rangeEnd)
        : getOccurrences(item[dateField], item.recurring, rangeStart, rangeEnd).length;
      if (!count) continue;
      const converted = convertAmount(amount * count, item.currency, displayCurrency);
      if (!converted.ok) {
        missingRates = true;
        missingCode = item.currency || displayCurrency;
        continue;
      }
      total += converted.value;
    }
    return { total, missingRates, missingCode };
  }

  function needsRates(state) {
    const display = state.displayCurrency || "USD";
    const rows = [
      ...(state.incomes || []),
      ...(state.expenses || []),
      ...(state.previewIncomes || []),
      ...(state.previewExpenses || []),
    ];
    return rows.some((item) => (item.currency || display) !== display);
  }

  function convertAmount(amount, fromCurrency, displayCurrency) {
    const from = fromCurrency || displayCurrency;
    if (from === displayCurrency) {
      return { ok: true, value: amount, same: true };
    }
    if (ratesState.status !== "ready" || !ratesState.rates) {
      return { ok: false, value: null, same: false };
    }
    const fromRate = ratesState.rates[from];
    const toRate = ratesState.rates[displayCurrency];
    if (!Number.isFinite(fromRate) || fromRate <= 0 || !Number.isFinite(toRate) || toRate <= 0) {
      return { ok: false, value: null, same: false };
    }
    return { ok: true, value: amount * (toRate / fromRate), same: false };
  }

  function sumItems(items, dateField, rangeStart, rangeEnd, displayCurrency) {
    let total = 0;
    let missingRates = false;
    let missingCode = "";
    for (const item of items) {
      const amount = Number(item.amount) || 0;
      if (amount < 0) continue;
      const count = getOccurrences(item[dateField], item.recurring, rangeStart, rangeEnd).length;
      if (!count) continue;
      const converted = convertAmount(amount * count, item.currency, displayCurrency);
      if (!converted.ok) {
        missingRates = true;
        missingCode = item.currency || displayCurrency;
        continue;
      }
      total += converted.value;
    }
    return { total, missingRates, missingCode };
  }

  function negativeAmountWarning() {
    const bad = [...document.querySelectorAll('#app-screen input[type="number"]')].some(
      (input) => !input.closest("[hidden]") && Number(input.value) < 0,
    );
    return bad ? "An amount has a minus sign, so it's counted as 0. Remove the minus to use it." : "";
  }

  function calculate(state) {
    const today = toLocalMidnight(new Date());
    const payday = getNextPayday(state);
    const displayCurrency = state.displayCurrency || "USD";
    const errors = [];
    const negativeNote = negativeAmountWarning();
    if (negativeNote) errors.push(negativeNote);
    if (Number(state.currentBalance) < 0) errors.push("Cash on hand must be 0 or more.");
    if (Number(state.savingsGoal) < 0) errors.push("Savings goal must be 0 or more.");
    for (const item of state.incomes) {
      if (Number(item.amount) < 0) errors.push(`Income "${item.name || "Unnamed"}" must be 0 or more.`);
    }
    for (const item of state.expenses) {
      if (Number(item.amount) < 0) errors.push(`Bill "${item.name || "Unnamed"}" must be 0 or more.`);
    }
    if (!payday) errors.push("Payday must be in the future.");
    const daysRemaining = payday ? daysBetween(today, payday) : 0;
    if (payday && daysRemaining <= 0) errors.push("Days until payday must be more than 0.");
    const mixed = needsRates(state);
    if (mixed && ratesState.status === "loading") {
      errors.push("Loading today’s exchange rates so leftover can mix currencies…");
    }
    if (mixed && ratesState.status === "error") {
      errors.push(
        ratesState.error ||
          "Could not load today’s exchange rates. Amounts in other currencies are not converted. Same-currency numbers still work.",
      );
    }
    const incomeSum = payday
      ? sumItems(state.incomes, "payDate", today, payday, displayCurrency)
      : { total: 0, missingRates: false, missingCode: "" };
    const expenseSum = payday
      ? sumItems(state.expenses, "dueDate", today, payday, displayCurrency)
      : { total: 0, missingRates: false, missingCode: "" };
    const conversionBlocked = mixed && (incomeSum.missingRates || expenseSum.missingRates);
    if (conversionBlocked && ratesState.status === "ready") {
      errors.push(
        `No rate for ${incomeSum.missingCode || expenseSum.missingCode}. That amount is left out of leftover until a rate is available.`,
      );
    }
    const leftover = conversionBlocked
      ? null
      : Number(state.currentBalance) + incomeSum.total - expenseSum.total;
    const safeDays = Math.max(daysRemaining, 1);
    const daily = leftover == null ? null : leftover / safeDays;
    const goalAmount = state.savingsGoalEnabled ? Number(state.savingsGoal) || 0 : 0;
    const savingsPerDay = leftover == null ? null : goalAmount / safeDays;
    const afterSavings = leftover == null ? null : (leftover - goalAmount) / safeDays;
    return {
      payday,
      daysRemaining,
      leftover,
      daily,
      savingsPerDay,
      afterSavings,
      goalAmount,
      conversionBlocked,
      errors,
    };
  }

  function calculatePreview(state) {
    const month = nextCalendarMonth();
    const displayCurrency = state.displayCurrency || "USD";
    const errors = [];
    const negativeNote = negativeAmountWarning();
    if (negativeNote) errors.push(negativeNote);
    const previewIncomes = state.previewIncomes || [];
    const previewExpenses = state.previewExpenses || [];
    const bills = includedPreviewExpenses(state).map((expense) => ({
      ...expense,
      amount: previewAmountForExpense(expense, state),
    }));
    const spendRows = [...bills, ...previewExpenses];
    if (Number(state.previewStartingBalance) < 0) errors.push("Starting money must be 0 or more.");
    for (const item of previewIncomes) {
      if (Number(item.amount) < 0) errors.push(`Income "${item.name || "Unnamed"}" must be 0 or more.`);
    }
    for (const item of previewExpenses) {
      if (Number(item.amount) < 0) errors.push(`Expense "${item.name || "Unnamed"}" must be 0 or more.`);
    }
    if (previewIncomes.length === 0 || previewIncomes.every((item) => !(Number(item.amount) > 0))) {
      errors.push("Add next month’s pay so leftover is meaningful.");
    }
    const mixed = [...previewIncomes, ...spendRows].some(
      (item) => (item.currency || displayCurrency) !== displayCurrency,
    );
    if (mixed && ratesState.status === "loading") {
      errors.push("Loading today’s exchange rates so leftover can mix currencies…");
    }
    if (mixed && ratesState.status === "error") {
      errors.push(
        ratesState.error ||
          "Could not load today’s exchange rates. Amounts in other currencies are not converted. Same-currency numbers still work.",
      );
    }
    const incomeSum = sumPreviewItems(
      previewIncomes,
      displayCurrency,
      "payDate",
      month.start,
      month.end,
      (item, start, end) => {
        if (item.recurring === "none") return Number(item.amount) > 0 || item.payDate ? 1 : 1;
        return Math.max(1, getOccurrences(item.payDate, item.recurring, start, end).length || (item.payDate ? 0 : 1));
      },
    );
    const billSum = sumPreviewItems(
      bills,
      displayCurrency,
      "dueDate",
      month.start,
      month.end,
      previewOccurrenceCount,
    );
    const extraSum = sumPreviewItems(
      previewExpenses,
      displayCurrency,
      "dueDate",
      month.start,
      month.end,
      previewOccurrenceCount,
    );
    const conversionBlocked =
      mixed && (incomeSum.missingRates || billSum.missingRates || extraSum.missingRates);
    if (conversionBlocked && ratesState.status === "ready") {
      errors.push(
        `No rate for ${incomeSum.missingCode || billSum.missingCode || extraSum.missingCode}. That amount is left out of leftover until a rate is available.`,
      );
    }
    const spendTotal = billSum.total + extraSum.total;
    const leftover = conversionBlocked
      ? null
      : Number(state.previewStartingBalance) + incomeSum.total - spendTotal;
    const daysRemaining = month.days;
    const safeDays = Math.max(daysRemaining, 1);
    const daily = leftover == null ? null : leftover / safeDays;
    const categorySpend = buildPreviewCategorySpend(spendRows, displayCurrency, month.start, month.end);
    return {
      payday: month.start,
      monthLabel: month.label,
      daysRemaining,
      leftover,
      daily,
      savingsPerDay: null,
      afterSavings: null,
      goalAmount: 0,
      conversionBlocked,
      errors,
      previewOnly: true,
      categorySpend,
    };
  }

  function buildPreviewCategorySpend(spendRows, displayCurrency, rangeStart, rangeEnd) {
    const totals = new Map();
    for (const item of spendRows) {
      const amount = Number(item.amount) || 0;
      if (amount < 0) continue;
      const count = previewOccurrenceCount(item, rangeStart, rangeEnd);
      if (!count) continue;
      const converted = convertAmount(amount * count, item.currency, displayCurrency);
      if (!converted.ok) continue;
      const cat = item.category || "other";
      totals.set(cat, (totals.get(cat) || 0) + converted.value);
    }
    const order = ensureCategoryOrder("expense");
    const rows = [];
    for (const id of order) {
      if (!totals.has(id)) continue;
      const meta = categoryMeta("expense", id);
      rows.push({ id, name: meta.name, amount: totals.get(id), meta });
      totals.delete(id);
    }
    for (const [id, amount] of totals) {
      const meta = categoryMeta("expense", id);
      rows.push({ id, name: meta.name, amount, meta });
    }
    return rows;
  }

  function formatMoney(value, currency) {
    const code = currency || budget.displayCurrency || "USD";
    if (!Number.isFinite(value)) return "--";
    try {
      return value.toLocaleString(undefined, { style: "currency", currency: code });
    } catch {
      return `${value.toFixed(2)} ${code}`;
    }
  }

  function categoryPickerHtml(kind, index, selected, labelledBy) {
    const current = categoryMeta(kind, selected);
    const options = allCategoryOptions(kind);
    const labelled = labelledBy ? ` aria-labelledby="${labelledBy}"` : "";
    return `
      <div class="cat-picker" data-kind="${kind}" data-index="${index}">
        <button type="button" class="cat-picker-button" aria-haspopup="listbox" aria-expanded="false"${labelled}>
          <span class="${categoryChipClass(current)}" ${categoryStyle(current)}>${escapeHtml(current.name)}</span>
        </button>
        <div class="cat-picker-panel" hidden>
          <ul class="cat-picker-menu" role="listbox" aria-label="Category">
            ${options
              .map((option) => {
                const selectedAttr = option.id === current.id ? "true" : "false";
                const edit = option.custom
                  ? `<button type="button" class="cat-option-edit" data-action="edit-category" data-cat-id="${escapeHtml(option.id)}" aria-label="Edit ${escapeHtml(option.name)} color">✎</button>`
                  : "";
                return `<li role="option" tabindex="-1" data-value="${escapeHtml(option.id)}" aria-selected="${selectedAttr}">
                  <span class="${categoryChipClass(option)}" ${categoryStyle(option)}></span>
                  <span>${escapeHtml(option.name)}</span>
                  ${edit}
                </li>`;
              })
              .join("")}
          </ul>
          <button type="button" class="cat-picker-add" data-action="add-category">Add category…</button>
          <button type="button" class="cat-picker-add" data-action="arrange-categories">Arrange order…</button>
        </div>
      </div>
    `;
  }

  function optionHtml(options, selected) {
    return options
      .map(([value, label]) => `<option value="${value}" ${value === selected ? "selected" : ""}>${label}</option>`)
      .join("");
  }

  function fillCurrencySelect(select, selected) {
    if (!select) return;
    select.innerHTML = optionHtml(CURRENCIES, asCurrency(selected, budget.displayCurrency));
  }

  function syncCurrencyPickers(selected) {
    const code = asCurrency(selected, budget.displayCurrency);
    fillCurrencySelect(els.resultsCurrency, code);
    fillCurrencySelect(els.displayCurrency, code);
    fillCurrencySelect(els.previewDisplayCurrency, code);
  }

  function listForKind(kind) {
    if (kind === "preview-income") {
      if (!Array.isArray(budget.previewIncomes)) budget.previewIncomes = [];
      return budget.previewIncomes;
    }
    if (kind === "preview-expense") {
      if (!Array.isArray(budget.previewExpenses)) budget.previewExpenses = [];
      return budget.previewExpenses;
    }
    if (kind === "income") return budget.incomes;
    return budget.expenses;
  }

  function groupSelectHtml(kind, index, selected, selectId) {
    const groups = ensureBillGroups();
    const options = [
      ["", "Ungrouped"],
      ...groups.map((group) => [escapeHtml(group.id), escapeHtml(group.name)]),
    ];
    const idAttr = selectId ? ` id="${escapeHtml(selectId)}"` : "";
    return `<select${idAttr} data-kind="${kind}" data-field="groupId" data-index="${index}">${optionHtml(options, selected || "")}</select>`;
  }

  function buildBillCard(kind, item, index, orderMeta) {
    const isIncome = kind === "income" || kind === "preview-income";
    const card = document.createElement("div");
    const cat = item.category || (isIncome ? "paycheck" : "other");
    const meta = categoryMeta(kind, cat);
    card.className = `bill-card ${meta.custom ? "cat-custom" : `cat-${meta.id}`}${isIncome ? " is-income" : ""}`;
    if (meta.color) card.style.setProperty("--cat", meta.color);
    const idBase = `${kind}-${index}-${item.id || index}`;
    const nameId = `${idBase}-name`;
    const amountId = `${idBase}-amount`;
    const currencyId = `${idBase}-currency`;
    const dateId = `${idBase}-date`;
    const recurringId = `${idBase}-recurring`;
    const groupId = `${idBase}-group`;
    const dateField = isIncome ? "payDate" : "dueDate";
    const dateLabel = isIncome ? "Pay date" : "Due date";
    const showGroups = kind === "expense" || kind === "preview-expense";
    const orderButtons = showGroups
      ? `<button type="button" class="drag-handle bill-drag-handle" aria-label="Drag to reorder" title="Drag to reorder">⋮⋮</button>`
      : "";
    if (showGroups) card.dataset.billId = item.id;
    card.innerHTML = `
      <div class="bill-header">
        <label class="sr-only" for="${nameId}">${isIncome ? "Income name" : "Bill name"}</label>
        <input id="${nameId}" data-kind="${kind}" data-field="name" data-index="${index}" value="" placeholder="${isIncome ? "Income name" : "Bill name"}" />
        ${orderButtons}
        <button class="icon-danger" data-action="remove" data-kind="${kind}" data-index="${index}" type="button" aria-label="Remove">×</button>
      </div>
      <div class="bill-fields">
        <div class="amount-field">
          <label for="${amountId}">Amount</label>
          <input id="${amountId}" class="amount-input" data-kind="${kind}" data-field="amount" data-index="${index}" type="number" min="0" step="0.01" inputmode="decimal" />
        </div>
        <div>
          <label for="${currencyId}">Currency</label>
          <select id="${currencyId}" data-kind="${kind}" data-field="currency" data-index="${index}">${optionHtml(CURRENCIES, asCurrency(item.currency, budget.displayCurrency))}</select>
        </div>
        <div>
          <label for="${dateId}">${dateLabel}</label>
          <input id="${dateId}" data-kind="${kind}" data-field="${dateField}" data-index="${index}" type="date" />
        </div>
        <div>
          <span class="field-label" id="${idBase}-category-label">Category</span>
          ${categoryPickerHtml(kind, index, cat, `${idBase}-category-label`)}
        </div>
        ${
          showGroups
            ? `<div>
          <label for="${groupId}">Group</label>
          ${groupSelectHtml(kind, index, item.groupId || "", groupId)}
        </div>`
            : ""
        }
        <div class="full">
          <label for="${recurringId}">Repeats</label>
          <select id="${recurringId}" data-kind="${kind}" data-field="recurring" data-index="${index}">${optionHtml(RECURRING_OPTIONS, item.recurring)}</select>
        </div>
        <div class="full converted-hint muted" data-role="converted" data-kind="${kind}" data-index="${index}"></div>
      </div>
    `;
    card.querySelector('[data-field="name"]').value = item.name || "";
    card.querySelector('[data-field="amount"]').value = item.amount ?? 0;
    card.querySelector(`[data-field="${dateField}"]`).value = item[dateField] || "";
    return card;
  }

  function appendGroupedExpenseCards(kind, body) {
    const { buckets, ungrouped } = partitionExpenses(kind);
    // Always show named groups (even empty); show Ungrouped only if it has bills or there are no groups
    const show = [];
    for (const bucket of buckets) show.push(bucket);
    if (ungrouped.entries.length > 0 || buckets.length === 0) show.push(ungrouped);
    show.forEach((section) => {
      const block = document.createElement("div");
      block.className = "bill-group-block";
      const header = document.createElement("div");
      header.className = "bill-group-header";
      header.innerHTML = `<h3 class="bill-group-title">${escapeHtml(section.name)}</h3>`;
      block.appendChild(header);
      const grid = document.createElement("div");
      grid.className = "bills-grid";
      grid.dataset.groupId = section.id || "";
      grid.dataset.kind = kind;
      if (section.entries.length === 0) {
        const empty = document.createElement("div");
        empty.className = "bill-group-empty";
        empty.textContent = "No bills in this group yet. Drag one here, or pick this group on a bill card.";
        grid.appendChild(empty);
      }
      section.entries.forEach((entry) => {
        grid.appendChild(buildBillCard(kind, entry.item, entry.index));
      });
      block.appendChild(grid);
      body.appendChild(block);
    });
  }

  function renderList(kind) {
    const isIncome = kind === "income" || kind === "preview-income";
    const items = listForKind(kind);
    const body =
      kind === "preview-income"
        ? els.previewIncomesBody
        : kind === "preview-expense"
          ? els.previewExpensesBody
          : isIncome
            ? els.incomesBody
            : els.expensesBody;
    const empty =
      kind === "preview-income"
        ? els.previewIncomesEmpty
        : kind === "preview-expense"
          ? els.previewExpensesEmpty
          : isIncome
            ? els.incomesEmpty
            : els.expensesEmpty;
    body.replaceChildren();
    if (kind === "expense" || kind === "preview-expense") {
      const hasGroups = ensureBillGroups().length > 0;
      empty.hidden = items.length > 0 || hasGroups;
      if (items.length > 0 || hasGroups) appendGroupedExpenseCards(kind, body);
      return;
    }
    empty.hidden = items.length > 0;
    items.forEach((item, index) => {
      body.appendChild(buildBillCard(kind, item, index, null));
    });
  }

  function updateConvertedHints() {
    document.querySelectorAll('[data-role="converted"]').forEach((node) => {
      const kind = node.dataset.kind;
      const index = Number(node.dataset.index);
      const list = listForKind(kind);
      const item = list[index];
      if (!item) {
        node.textContent = "";
        return;
      }
      const display = budget.displayCurrency || "USD";
      const from = item.currency || display;
      if (from === display) {
        node.textContent = "";
        return;
      }
      const converted = convertAmount(Number(item.amount) || 0, from, display);
      if (converted.ok) {
        node.textContent = `Counts as ${formatMoney(converted.value, display)} in leftover.`;
        return;
      }
      if (ratesState.status === "loading") {
        node.textContent = "Waiting for today’s exchange rate…";
        return;
      }
      node.textContent = "Not converted — today’s rate is missing.";
    });
  }

  function renderRatesStatus() {
    const mixed = needsRates(budget);
    if (!mixed) {
      els.ratesStatus.hidden = true;
      els.ratesStatus.textContent = "";
      return;
    }
    els.ratesStatus.hidden = false;
    els.ratesStatus.className = "rates-status muted";
    if (ratesState.status === "loading") {
      els.ratesStatus.textContent = "Loading today’s exchange rates…";
      return;
    }
    if (ratesState.status === "ready") {
      els.ratesStatus.className = "rates-status muted";
      const when = ratesState.date ? ` Updated ${ratesState.date}.` : "";
      els.ratesStatus.textContent = `Using live rates from ${ratesState.source || "the exchange-rate service"}.${when}`;
      return;
    }
    if (ratesState.status === "error") {
      els.ratesStatus.className = "rates-status danger";
      els.ratesStatus.textContent =
        ratesState.error ||
        "Could not load today’s exchange rates. Amounts in other currencies are not converted. Nothing is treated as 1:1.";
      return;
    }
    els.ratesStatus.hidden = true;
  }

  function readForm(currencySource) {
    const leftoverCurrency = asCurrency(
      (currencySource && currencySource.value) ||
        els.resultsCurrency.value ||
        (viewMode === "preview" ? els.previewDisplayCurrency.value : els.displayCurrency.value),
      budget.displayCurrency,
    );
    budget = {
      ...budget,
      displayCurrency: leftoverCurrency,
      previewStartingBalance: Number(els.previewStartingBalance.value) || 0,
      currentBalance: Number(els.currentBalance.value) || 0,
      dailyTargetEnabled: els.dailyTargetEnabled.checked,
      dailyTarget: Number(els.dailyTarget.value) || 0,
      targetPeriod: els.targetPeriod.value,
      savingsGoalEnabled: els.savingsGoalEnabled.checked,
      savingsGoal: Number(els.savingsGoal.value) || 0,
      scheduleMode: els.scheduleMode.value,
      manualDate: els.manualDate.value,
      recurrenceType: els.recurrenceType.value,
      anchorDate: els.anchorDate.value,
      interval: Number(els.interval.value) || 1,
    };
  }

  function writeForm() {
    syncCurrencyPickers(budget.displayCurrency);
    els.previewStartingBalance.value = budget.previewStartingBalance ?? 0;
    els.currentBalance.value = budget.currentBalance;
    els.dailyTargetEnabled.checked = budget.dailyTargetEnabled;
    els.dailyTarget.value = budget.dailyTarget;
    els.targetPeriod.value = budget.targetPeriod || "daily";
    els.savingsGoalEnabled.checked = budget.savingsGoalEnabled;
    els.savingsGoal.value = budget.savingsGoal;
    els.scheduleMode.value = budget.scheduleMode;
    els.manualDate.value = budget.manualDate;
    els.recurrenceType.value = budget.recurrenceType;
    els.anchorDate.value = budget.anchorDate;
    els.interval.value = budget.interval;
    syncScheduleFields();
    syncGoalFields();
    renderList("income");
    renderList("expense");
    renderList("preview-income");
    renderList("preview-expense");
    renderPreviewBills();
    renderColorLegend();
    updatePreviewCopy();
    renderResults();
  }

  function renderColorLegend() {
    if (!els.colorLegend) return;
    const chips = [
      ...ensureCategoryOrder("expense").map((id) => categoryMeta("expense", id)),
      ...ensureCategoryOrder("income")
        .filter((id) => id !== "other")
        .map((id) => categoryMeta("income", id)),
    ];
    els.colorLegend.innerHTML = chips
      .map((item) => `<span class="${categoryChipClass(item)}" ${categoryStyle(item)}>${escapeHtml(item.name)}</span>`)
      .join("");
  }

  function updatePreviewCopy() {
    const month = nextCalendarMonth();
    els.previewMonthCopy.textContent = `${month.label} preview. Leftover starts from the pay you type here, in ${budget.displayCurrency || "USD"}. Starting money is 0 unless you add leftover from this payday.`;
  }

  function buildPreviewBillRow(expense) {
    const checked = isPreviewBillIncluded(expense, budget);
    const monthly = isMonthlyBill(expense);
    const amount = previewAmountForExpense(expense, budget);
    const overridden = amount !== money(expense.amount);
    const row = document.createElement("div");
    const meta = categoryMeta("expense", expense.category || "other");
    row.className = `preview-bill ${meta.custom ? "cat-custom" : `cat-${meta.id}`}`;
    if (meta.color) row.style.setProperty("--cat", meta.color);
    const converted = convertAmount(amount, expense.currency, budget.displayCurrency);
    const convertedText =
      (expense.currency || budget.displayCurrency) === budget.displayCurrency
        ? ""
        : converted.ok
          ? ` Counts as ${formatMoney(converted.value, budget.displayCurrency)} in leftover.`
          : " Not converted — today’s rate is missing.";
    const amountId = `preview-amt-${expense.id}`;
    row.innerHTML = `
      <label class="preview-bill-check">
        <input type="checkbox" data-preview-bill="${escapeHtml(expense.id)}" ${checked ? "checked" : ""} />
        <span>
          <span class="preview-bill-title">${escapeHtml(expense.name || "Unnamed bill")}</span>
          <span class="${categoryChipClass(meta)}" ${categoryStyle(meta)}>${escapeHtml(meta.name)}</span>
          <div class="preview-bill-meta">
            This payday: ${formatMoney(expense.amount, expense.currency || budget.displayCurrency)}
            · ${monthly ? "Monthly (copied automatically)" : expense.recurring === "none" ? "One-time — tick to include" : `${expense.recurring} — tick to include`}
            ${expense.dueDate ? ` · due ${expense.dueDate}` : ""}${convertedText}
            ${overridden ? " · next-month amount differs" : ""}
          </div>
        </span>
      </label>
      <div class="preview-bill-amount${checked ? "" : " is-disabled"}">
        <label for="${amountId}">Amount</label>
        <input id="${amountId}" class="amount-input" type="number" min="0" step="0.01" inputmode="decimal" data-preview-override="${escapeHtml(expense.id)}" value="${amount}" ${checked ? "" : "disabled"} />
        <div class="muted">Change here for next month only</div>
      </div>
    `;
    return row;
  }

  function renderPreviewBills() {
    const expenses = budget.expenses || [];
    els.previewBillsEmpty.hidden = expenses.length > 0;
    els.previewBillsBody.replaceChildren();
    if (!expenses.length) return;
    const { buckets, ungrouped } = partitionExpenses("expense");
    const sections = [...buckets];
    if (ungrouped.entries.length > 0 || buckets.length === 0) sections.push(ungrouped);
    sections.forEach((section) => {
      if (!section.entries.length && section.id === "" && buckets.length > 0) return;
      const block = document.createElement("div");
      block.className = "bill-group-block";
      const header = document.createElement("div");
      header.className = "bill-group-header";
      header.innerHTML = `<h3 class="bill-group-title">${escapeHtml(section.name)}</h3>`;
      block.appendChild(header);
      if (!section.entries.length) {
        const empty = document.createElement("div");
        empty.className = "bill-group-empty";
        empty.textContent = "No bills in this group on This payday.";
        block.appendChild(empty);
      } else {
        section.entries.forEach((entry) => {
          block.appendChild(buildPreviewBillRow(entry.item));
        });
      }
      els.previewBillsBody.appendChild(block);
    });
  }

  function renderPreviewCategorySpend(categorySpend) {
    if (!els.previewCategorySpend || !els.previewCategorySpendBody) return;
    if (viewMode !== "preview") {
      els.previewCategorySpend.hidden = true;
      return;
    }
    const rows = categorySpend || [];
    els.previewCategorySpend.hidden = rows.length === 0;
    els.previewCategorySpendBody.replaceChildren();
    rows.forEach((row) => {
      const line = document.createElement("div");
      line.className = "preview-category-row";
      line.innerHTML = `
        <span>
          <span class="${categoryChipClass(row.meta)}" ${categoryStyle(row.meta)}></span>
          ${escapeHtml(row.name)}
        </span>
        <strong>${formatMoney(row.amount, budget.displayCurrency)}</strong>
      `;
      els.previewCategorySpendBody.appendChild(line);
    });
  }

  function renderResults() {
    const result = viewMode === "preview" ? calculatePreview(budget) : calculate(budget);
    const display = budget.displayCurrency || "USD";
    const previewOnly = viewMode === "preview" || result.previewOnly;
    if (els.resultSavingsBox) els.resultSavingsBox.hidden = previewOnly;
    if (els.resultAfterBox) els.resultAfterBox.hidden = previewOnly;
    if (viewMode === "preview") {
      els.daysRemainingLabel.textContent = "Days in month";
      els.paydayBoxLabel.textContent = "Calendar month";
      els.daysRemaining.textContent = String(result.daysRemaining);
      els.paydayLabel.textContent = result.monthLabel || "--";
      els.paydayIn.textContent = "Next-month preview (not payday leftover)";
    } else {
      els.daysRemainingLabel.textContent = "Days remaining";
      els.paydayBoxLabel.textContent = "Next payday";
      els.daysRemaining.textContent = result.payday ? String(result.daysRemaining) : "--";
      els.paydayLabel.textContent = result.payday ? formatFriendlyDate(result.payday) : "--";
      els.paydayLabel.title = result.payday ? formatYMD(result.payday) : "";
      els.paydayIn.textContent = result.payday
        ? `Payday in ${result.daysRemaining} day${result.daysRemaining === 1 ? "" : "s"}`
        : "";
    }
    els.leftover.textContent = formatMoney(result.leftover, display);
    if (els.leftoverBox) {
      els.leftoverBox.classList.toggle("is-negative", result.leftover != null && result.leftover < 0);
      els.leftoverBox.classList.toggle("is-positive", result.leftover != null && result.leftover >= 0);
    }
    els.dailyAllowance.textContent = formatMoney(result.daily, display);
    els.savingsPerDay.textContent = previewOnly ? "--" : formatMoney(result.savingsPerDay, display);
    els.afterSavings.textContent = previewOnly ? "--" : formatMoney(result.afterSavings, display);
    const compareDaily =
      !previewOnly && budget.savingsGoalEnabled ? result.afterSavings : result.daily;
    const today = toLocalMidnight(new Date());
    const daysLeftInWeek = Math.max(0, 6 - today.getDay());
    const weeklyAllowance =
      compareDaily == null || !Number.isFinite(compareDaily) ? null : compareDaily * daysLeftInWeek;
    els.weeklyAllowance.textContent = formatMoney(weeklyAllowance, display);
    const compactIsWeekly = !previewOnly && budget.targetPeriod === "weekly";
    els.compactLabel.textContent = compactIsWeekly ? "Weekly budget" : "Daily budget";
    els.compactValue.textContent = formatMoney(compactIsWeekly ? weeklyAllowance : compareDaily, display);
    els.compactValue.classList.remove("budget-good", "budget-bad");
    if (
      !previewOnly &&
      budget.dailyTargetEnabled &&
      Number(budget.dailyTarget) > 0 &&
      Number.isFinite(compareDaily)
    ) {
      const compactValue = compactIsWeekly ? weeklyAllowance : compareDaily;
      if (compactValue != null) {
        els.compactValue.classList.add(compactValue >= Number(budget.dailyTarget) ? "budget-good" : "budget-bad");
      }
    }
    const warnings = [...result.errors];
    if (result.leftover != null && result.leftover < 0) {
      warnings.push(viewMode === "preview" ? "Next-month leftover is negative." : "Leftover until payday is negative.");
    }
    if (
      !previewOnly &&
      budget.savingsGoalEnabled &&
      result.leftover != null &&
      result.goalAmount > result.leftover
    ) {
      warnings.push("Savings goal is larger than leftover.");
    }
    let compareTarget = compareDaily;
    let targetWarning = "Allowance is below your target.";
    if (!previewOnly && budget.targetPeriod === "weekly") {
      compareTarget = weeklyAllowance;
      targetWarning = "Weekly allowance is below your target.";
    }
    if (
      !previewOnly &&
      budget.dailyTargetEnabled &&
      Number(budget.dailyTarget) > 0 &&
      compareTarget != null &&
      Number.isFinite(compareTarget)
    ) {
      if (compareTarget < Number(budget.dailyTarget)) warnings.push(targetWarning);
      else warnings.push(`${budget.targetPeriod === "weekly" ? "Weekly" : "Daily"} budget meets or exceeds your target.`);
    }
    els.warnings.replaceChildren();
    warnings.forEach((text) => {
      const p = document.createElement("p");
      const isGood = text.includes("meets or exceeds");
      const isRate = /exchange rate|not converted|Loading today’s/i.test(text);
      p.className = isGood ? "success" : isRate ? "danger" : "warning";
      p.textContent = text;
      els.warnings.appendChild(p);
    });
    syncPaydayNudge();
    renderRatesStatus();
    updateConvertedHints();
    renderPreviewCategorySpend(result.categorySpend);
  }

  let saveInFlight = false;
  let saveQueued = false;
  let unsavedChanges = false;

  function scheduleSave() {
    unsavedChanges = true;
    if (!saveErrorActive) showSaveSaving();
    else setStatus("Saving…", "muted");
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      void saveBudget();
    }, 700);
  }

  async function saveBudget() {
    // One save at a time, so an older save can never land after a newer one and undo it.
    if (saveInFlight) {
      saveQueued = true;
      return;
    }
    clearTimeout(saveTimer);
    readForm();
    renderResults();
    if (!saveErrorActive) showSaveSaving();
    saveInFlight = true;
    unsavedChanges = false;
    try {
      await api("/api/budget", { method: "PUT", body: JSON.stringify(budget) });
      showSaveSuccess();
      showAppError("");
    } catch (error) {
      unsavedChanges = true;
      showSaveError("Could not save");
      showAppError(error.message);
    } finally {
      saveInFlight = false;
      if (saveQueued) {
        saveQueued = false;
        void saveBudget();
      }
    }
  }

  // If the tab is closed or hidden before the 0.7 s save timer fires, send the save anyway.
  function flushSaveOnLeave() {
    if (!unsavedChanges || els.appScreen.hidden) return;
    clearTimeout(saveTimer);
    try {
      readForm();
      unsavedChanges = false;
      fetch("/api/budget", {
        method: "PUT",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(budget),
        keepalive: true,
      }).catch(() => {
        unsavedChanges = true;
      });
    } catch {
      unsavedChanges = true;
    }
  }

  async function loadRates() {
    if (ratesState.status === "loading") return;
    ratesState = { ...ratesState, status: "loading", error: "" };
    renderResults();
    try {
      const data = await api("/api/rates");
      ratesState = {
        status: "ready",
        rates: data.rates || {},
        date: data.date || "",
        source: data.source || "open.er-api.com",
        error: "",
      };
    } catch (error) {
      ratesState = {
        status: "error",
        rates: null,
        date: "",
        source: "",
        error:
          error.message ||
          "Could not load today’s exchange rates. Amounts in other currencies are not converted.",
      };
    }
    renderResults();
  }

  function applyLoadedBudget(data) {
    const mapped = mapNewBudget(data || {});
    const loadedIsEmpty =
      mapped.currentBalance === 0 &&
      mapped.incomes.length === 0 &&
      mapped.expenses.length === 0 &&
      !mapped.manualDate &&
      !mapped.anchorDate;
    if (loadedIsEmpty && (!data?.displayCurrency || data.displayCurrency === "USD")) {
      mapped.displayCurrency = detectDefaultCurrency();
    }
    budget = mapped;
  }

  function closeAllCategoryMenus() {
    document.querySelectorAll(".cat-picker-panel").forEach((panel) => {
      panel.hidden = true;
      panel.classList.remove("is-up");
    });
    document.querySelectorAll(".cat-picker-button").forEach((button) => {
      button.setAttribute("aria-expanded", "false");
    });
  }

  function openCategoryMenu(picker) {
    const panel = picker.querySelector(".cat-picker-panel");
    const button = picker.querySelector(".cat-picker-button");
    if (!panel || !button) return;
    closeAllCategoryMenus();
    button.setAttribute("aria-expanded", "true");
    panel.hidden = false;
    panel.classList.remove("is-up");
    const spaceBelow = window.innerHeight - button.getBoundingClientRect().bottom;
    if (spaceBelow < panel.offsetHeight + 12 && button.getBoundingClientRect().top > panel.offsetHeight + 12) {
      panel.classList.add("is-up");
    }
    const selected = panel.querySelector('[aria-selected="true"]') || panel.querySelector("[role='option']");
    if (selected instanceof HTMLElement) selected.focus();
  }

  function setRowCategory(kind, index, categoryId) {
    const list = listForKind(kind);
    if (!list[index]) return;
    list[index] = { ...list[index], category: categoryId };
    renderList(kind);
    if (kind === "expense") renderPreviewBills();
    renderColorLegend();
    renderResults();
    scheduleSave();
  }

  function showCategoryDialogError(message) {
    els.categoryDialogError.hidden = !message;
    els.categoryDialogError.textContent = message || "";
  }

  function paintSwatches(selectedColor) {
    els.categorySwatches.replaceChildren();
    CATEGORY_SWATCHES.forEach((color) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `color-swatch${color === selectedColor ? " is-selected" : ""}`;
      button.style.background = color;
      button.dataset.color = color;
      button.setAttribute("aria-label", `Use color ${color}`);
      button.setAttribute("aria-pressed", color === selectedColor ? "true" : "false");
      els.categorySwatches.appendChild(button);
    });
  }

  function openCategoryDialog(type, editId, rowKind, rowIndex) {
    categoryDialogContext = {
      type: type === "income" ? "income" : "expense",
      editId: editId || null,
      rowKind: rowKind || null,
      rowIndex: Number.isFinite(rowIndex) ? rowIndex : null,
    };
    const existing = editId
      ? customListForType(categoryDialogContext.type).find((item) => item.id === editId)
      : null;
    els.categoryDialogTitle.textContent = existing ? "Edit category" : "Add category";
    els.categoryName.value = existing?.name || "";
    const color = existing?.color || nextSwatchColor(categoryDialogContext.type);
    els.categoryColor.value = color;
    paintSwatches(color);
    els.categoryDelete.hidden = !existing;
    showCategoryDialogError("");
    if (typeof els.categoryDialog.showModal === "function") els.categoryDialog.showModal();
    else els.categoryDialog.setAttribute("open", "");
    els.categoryName.focus();
  }

  function closeCategoryDialog() {
    if (typeof els.categoryDialog.close === "function") els.categoryDialog.close();
    else els.categoryDialog.removeAttribute("open");
  }

  function saveCategoryFromDialog() {
    const name = String(els.categoryName.value || "").trim().slice(0, 32);
    const color = parseColor(els.categoryColor.value);
    if (!name) {
      showCategoryDialogError("Type a category name.");
      return false;
    }
    const type = categoryDialogContext.type;
    const list = [...customListForType(type)];
    const duplicate = list.find(
      (item) => item.name.toLowerCase() === name.toLowerCase() && item.id !== categoryDialogContext.editId,
    );
    if (duplicate) {
      showCategoryDialogError("You already have a category with that name.");
      return false;
    }
    if (categoryDialogContext.editId) {
      const index = list.findIndex((item) => item.id === categoryDialogContext.editId);
      if (index === -1) {
        showCategoryDialogError("That category is gone. Add it again.");
        return false;
      }
      list[index] = { ...list[index], name, color };
      setCustomListForType(type, list);
    } else {
      if (list.length >= MAX_CUSTOM_CATEGORIES) {
        showCategoryDialogError(`You can add up to ${MAX_CUSTOM_CATEGORIES} custom categories.`);
        return false;
      }
      const created = { id: `c_${newId().replaceAll("-", "").slice(0, 16)}`, name, color };
      list.push(created);
      setCustomListForType(type, list);
      const order = ensureCategoryOrder(type);
      if (!order.includes(created.id)) {
        setOrderListForType(type, [...order, created.id]);
      }
      if (categoryDialogContext.rowKind && categoryDialogContext.rowIndex != null) {
        const rows = listForKind(categoryDialogContext.rowKind);
        if (rows[categoryDialogContext.rowIndex]) {
          rows[categoryDialogContext.rowIndex] = {
            ...rows[categoryDialogContext.rowIndex],
            category: created.id,
          };
        }
      }
    }
    renderList("income");
    renderList("expense");
    renderList("preview-income");
    renderList("preview-expense");
    renderPreviewBills();
    renderColorLegend();
    renderResults();
    scheduleSave();
    return true;
  }

  function deleteCategoryFromDialog() {
    const type = categoryDialogContext.type;
    const editId = categoryDialogContext.editId;
    if (!editId) return;
    const fallback = type === "income" ? "paycheck" : "other";
    const ok = window.confirm(
      `Delete this category? Rows using it will switch to ${fallback === "paycheck" ? "Paycheck" : "Other"}.`,
    );
    if (!ok) return;
    setCustomListForType(
      type,
      customListForType(type).filter((item) => item.id !== editId),
    );
    setOrderListForType(
      type,
      ensureCategoryOrder(type).filter((id) => id !== editId),
    );
    const lists =
      type === "income"
        ? [budget.incomes, budget.previewIncomes]
        : [budget.expenses, budget.previewExpenses];
    lists.forEach((rows) => {
      rows.forEach((item, index) => {
        if (item.category === editId) rows[index] = { ...item, category: fallback };
      });
    });
    closeCategoryDialog();
    renderList("income");
    renderList("expense");
    renderList("preview-income");
    renderList("preview-expense");
    renderPreviewBills();
    renderColorLegend();
    renderResults();
    scheduleSave();
  }

  function openArrangeDialog(type) {
    arrangeType = type === "income" ? "income" : "expense";
    els.arrangeDialogTitle.textContent =
      arrangeType === "income" ? "Arrange income categories" : "Arrange bill categories";
    renderArrangeList();
    if (typeof els.arrangeDialog.showModal === "function") els.arrangeDialog.showModal();
    else els.arrangeDialog.setAttribute("open", "");
  }

  function closeArrangeDialog() {
    if (typeof els.arrangeDialog.close === "function") els.arrangeDialog.close();
    else {
      els.arrangeDialog.removeAttribute("open");
      renderList("income");
      renderList("expense");
      renderList("preview-income");
      renderList("preview-expense");
      renderPreviewBills();
      renderColorLegend();
      scheduleSave();
    }
  }

  function openGroupsDialog() {
    ensureBillGroups();
    renderGroupsList();
    if (typeof els.groupsDialog.showModal === "function") els.groupsDialog.showModal();
    else els.groupsDialog.setAttribute("open", "");
  }

  function closeGroupsDialog() {
    if (typeof els.groupsDialog.close === "function") els.groupsDialog.close();
    else els.groupsDialog.removeAttribute("open");
    renderList("expense");
    renderList("preview-expense");
    renderPreviewBills();
    scheduleSave();
  }

  function renderGroupsList() {
    if (!els.groupsList) return;
    ensureBillGroups();
    const { buckets, ungrouped } = partitionExpenses("expense");
    const previewParts = partitionExpenses("preview-expense");
    els.groupsList.replaceChildren();
    budget.billGroupOrder.forEach((id, index) => {
      const group = budget.billGroups.find((item) => item.id === id);
      if (!group) return;
      const bucket = buckets.find((item) => item.id === id) || {
        id,
        name: group.name,
        entries: [],
      };
      const previewBucket = previewParts.buckets.find((item) => item.id === id);
      const item = document.createElement("li");
      item.className = "arrange-item";
      item.dataset.groupId = id;
      item.dataset.sort = "group";
      const billCount = bucket.entries.length + (previewBucket?.entries.length || 0);
      item.innerHTML = `
        <button type="button" class="arrange-handle drag-handle" aria-label="Drag to reorder" title="Drag to reorder">⋮⋮</button>
        <span class="arrange-item-main">
          <span class="arrange-item-name">
            <input type="text" maxlength="32" data-action="rename-group" data-group-id="${escapeHtml(id)}" value="${escapeHtml(group.name)}" aria-label="Group name" />
          </span>
          <span class="muted">${billCount} bill${billCount === 1 ? "" : "s"}</span>
        </span>
        <span class="arrange-item-actions">
          <button type="button" class="ghost" data-action="delete-group" data-group-id="${escapeHtml(id)}" aria-label="Delete group">Delete</button>
        </span>
      `;
      const nested = document.createElement("ul");
      nested.className = "groups-nested";
      nested.dataset.groupId = id;
      if (!bucket.entries.length) {
        const note = document.createElement("li");
        note.className = "group-empty-note";
        note.textContent = "Empty — drag a bill here.";
        nested.appendChild(note);
        item.appendChild(nested);
      } else {
        bucket.entries.forEach((entry, pos) => {
          const bill = document.createElement("li");
          bill.className = "arrange-item";
          bill.dataset.billId = entry.item.id;
          bill.dataset.billIndex = String(entry.index);
          bill.dataset.groupId = id;
          bill.innerHTML = `
            <button type="button" class="arrange-handle drag-handle" aria-label="Drag to reorder" title="Drag to reorder">⋮⋮</button>
            <span class="arrange-item-main">
              <span class="arrange-item-name">${escapeHtml(entry.item.name || "Unnamed bill")}</span>
            </span>
          `;
          nested.appendChild(bill);
        });
        item.appendChild(nested);
      }
      els.groupsList.appendChild(item);
    });
    if (ungrouped.entries.length) {
      const item = document.createElement("li");
      item.className = "arrange-item";
      item.dataset.groupId = "";
      item.innerHTML = `
        <span class="arrange-handle" aria-hidden="true"></span>
        <span class="arrange-item-main">
          <span class="arrange-item-name">Ungrouped</span>
          <span class="muted">${ungrouped.entries.length} bill${ungrouped.entries.length === 1 ? "" : "s"}</span>
        </span>
      `;
      const nested = document.createElement("ul");
      nested.className = "groups-nested";
      nested.dataset.groupId = "";
      ungrouped.entries.forEach((entry, pos) => {
        const bill = document.createElement("li");
        bill.className = "arrange-item";
        bill.dataset.billId = entry.item.id;
        bill.dataset.billIndex = String(entry.index);
        bill.dataset.groupId = "";
        bill.innerHTML = `
          <button type="button" class="arrange-handle drag-handle" aria-label="Drag to reorder" title="Drag to reorder">⋮⋮</button>
          <span class="arrange-item-main">
            <span class="arrange-item-name">${escapeHtml(entry.item.name || "Unnamed bill")}</span>
          </span>
        `;
        nested.appendChild(bill);
      });
      item.appendChild(nested);
      els.groupsList.appendChild(item);
    }
    if (!budget.billGroups.length && !ungrouped.entries.length) {
      const empty = document.createElement("li");
      empty.className = "muted";
      empty.textContent = "No groups yet. Click Add group to make one (for example Home or Subscriptions).";
      els.groupsList.appendChild(empty);
    }
  }

  function handleGroupsListClick(event) {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const action = button.dataset.action;
    if (action === "move-group-up" || action === "move-group-down") {
      moveBillGroup(button.dataset.groupId, action === "move-group-up" ? "up" : "down");
      renderGroupsList();
      scheduleSave();
      return;
    }
    if (action === "delete-group") {
      const id = button.dataset.groupId;
      const name = billGroupName(id);
      const ok = window.confirm(
        `Delete group “${name}”? Bills in it move to Ungrouped. Categories stay the same.`,
      );
      if (!ok) return;
      deleteBillGroup(id);
      renderGroupsList();
      scheduleSave();
      return;
    }
    if (action === "move-bill-up" || action === "move-bill-down") {
      const kind = button.dataset.kind || "expense";
      const index = Number(button.dataset.index);
      if (Number.isNaN(index)) return;
      if (moveExpenseInGroup(kind, index, action === "move-bill-up" ? "up" : "down")) {
        renderGroupsList();
        scheduleSave();
      }
    }
  }

  function handleGroupsListInput(event) {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || target.dataset.action !== "rename-group") return;
    renameBillGroup(target.dataset.groupId, target.value);
    scheduleSave();
  }

  function handleGroupsListChange(event) {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || target.dataset.action !== "rename-group") return;
    if (!renameBillGroup(target.dataset.groupId, target.value)) {
      renderGroupsList();
      return;
    }
    renderGroupsList();
    scheduleSave();
  }

  function handleGroupsDragStart(event) {
    const bill = event.target.closest(".groups-nested .arrange-item");
    const group = event.target.closest("#groups-list > .arrange-item");
    if (bill && bill.dataset.billId) {
      groupsDragKind = "bill";
      groupsDragId = bill.dataset.billId;
      bill.classList.add("is-dragging");
    } else if (group && group.dataset.groupId) {
      groupsDragKind = "group";
      groupsDragId = group.dataset.groupId;
      group.classList.add("is-dragging");
    } else {
      return;
    }
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", groupsDragId || "");
    }
  }

  function handleGroupsDragOver(event) {
    if (!groupsDragId) return;
    event.preventDefault();
    if (groupsDragKind === "group") {
      const item = event.target.closest("#groups-list > .arrange-item[data-group-id]");
      els.groupsList.querySelectorAll("#groups-list > .arrange-item").forEach((node) => {
        node.classList.toggle(
          "is-drop-target",
          Boolean(item) && node === item && node.dataset.groupId !== groupsDragId,
        );
      });
    } else if (groupsDragKind === "bill") {
      const item = event.target.closest(".groups-nested .arrange-item");
      els.groupsList.querySelectorAll(".groups-nested .arrange-item").forEach((node) => {
        node.classList.toggle(
          "is-drop-target",
          Boolean(item) && node === item && node.dataset.billId !== groupsDragId,
        );
      });
    }
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
  }

  function handleGroupsDrop(event) {
    if (!groupsDragId) return;
    event.preventDefault();
    if (groupsDragKind === "group") {
      const item = event.target.closest("#groups-list > .arrange-item[data-group-id]");
      if (item?.dataset.groupId && item.dataset.groupId !== groupsDragId) {
        placeBillGroup(groupsDragId, item.dataset.groupId);
      }
    } else if (groupsDragKind === "bill") {
      const item = event.target.closest(".groups-nested .arrange-item");
      if (item?.dataset.billId && item.dataset.billId !== groupsDragId) {
        const list = budget.expenses;
        const from = list.findIndex((row) => row.id === groupsDragId);
        const to = list.findIndex((row) => row.id === item.dataset.billId);
        if (from >= 0 && to >= 0) {
          const targetGroup = item.dataset.groupId || "";
          const [row] = list.splice(from, 1);
          row.groupId = targetGroup;
          const insertAt = list.findIndex((entry) => entry.id === item.dataset.billId);
          list.splice(insertAt < 0 ? list.length : insertAt, 0, row);
          budget.expenses = list;
        }
      }
    }
    groupsDragKind = null;
    groupsDragId = null;
    els.groupsList.querySelectorAll(".arrange-item").forEach((node) => {
      node.classList.remove("is-dragging", "is-drop-target");
    });
    renderGroupsList();
    scheduleSave();
  }

  function handleGroupsDragEnd() {
    groupsDragKind = null;
    groupsDragId = null;
    els.groupsList?.querySelectorAll(".arrange-item").forEach((node) => {
      node.classList.remove("is-dragging", "is-drop-target");
    });
  }

  // Drag-to-reorder for mouse and touch. Press the handle, the item floats under the pointer,
  // the others slide out of the way, and onDrop gets the new order once you let go.
  function makeSortable(root, options) {
    const { itemSelector, listSelector, handleSelector = ".drag-handle", keyOf, onDrop, makeGhost } = options;
    let drag = null;

    function scrollParentOf(node) {
      let el = node.parentElement;
      while (el && el !== document.body) {
        const style = getComputedStyle(el);
        if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight) return el;
        el = el.parentElement;
      }
      return null;
    }

    function rectsOf(list) {
      const map = new Map();
      list.querySelectorAll(":scope > " + itemSelector).forEach((node) => {
        map.set(node, node.getBoundingClientRect());
      });
      return map;
    }

    function animateFrom(before) {
      before.forEach((oldRect, node) => {
        if (node === drag.item) return;
        const newRect = node.getBoundingClientRect();
        const dx = oldRect.left - newRect.left;
        const dy = oldRect.top - newRect.top;
        if (!dx && !dy) return;
        node.style.transition = "none";
        node.style.transform = `translate(${dx}px, ${dy}px)`;
        requestAnimationFrame(() => {
          node.style.transition = "transform 180ms ease";
          node.style.transform = "";
        });
      });
    }

    function placeholderMove(clientX, clientY) {
      drag.ghost.style.visibility = "hidden";
      const under = document.elementFromPoint(clientX, clientY);
      drag.ghost.style.visibility = "";
      const list = under?.closest(listSelector);
      if (!list || !root.contains(list)) return;
      const siblings = [...list.querySelectorAll(":scope > " + itemSelector)].filter((n) => n !== drag.item);
      let before = null;
      for (const node of siblings) {
        const rect = node.getBoundingClientRect();
        const sameRow = clientY >= rect.top && clientY <= rect.bottom;
        const isBefore = sameRow ? clientX < rect.left + rect.width / 2 : clientY < rect.top + rect.height / 2;
        if (isBefore) {
          before = node;
          break;
        }
      }
      if (drag.item.parentElement === list && drag.item.nextElementSibling === before) return;
      if (!before && drag.item.parentElement === list && !siblings.some((n) => n.compareDocumentPosition(drag.item) & Node.DOCUMENT_POSITION_PRECEDING)) {
        return;
      }
      const lists = new Set([list, drag.item.parentElement]);
      const snapshots = [...lists].map(rectsOf);
      list.insertBefore(drag.item, before);
      snapshots.forEach(animateFrom);
    }

    function onMove(event) {
      if (!drag || event.pointerId !== drag.pointerId) return;
      event.preventDefault();
      drag.lastX = event.clientX;
      drag.lastY = event.clientY;
      drag.ghost.style.transform = `translate(${event.clientX - drag.offsetX}px, ${event.clientY - drag.offsetY}px)`;
      placeholderMove(event.clientX, event.clientY);
    }

    function autoScroll() {
      if (!drag) return;
      const edge = 56;
      const y = drag.lastY;
      const box = drag.scroller ? drag.scroller.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
      let step = 0;
      if (y < box.top + edge) step = -Math.ceil((box.top + edge - y) / 4);
      else if (y > box.bottom - edge) step = Math.ceil((y - (box.bottom - edge)) / 4);
      if (step) {
        if (drag.scroller) drag.scroller.scrollTop += step;
        else window.scrollBy(0, step);
        placeholderMove(drag.lastX, drag.lastY);
      }
      drag.frame = requestAnimationFrame(autoScroll);
    }

    function finish(event) {
      if (!drag || (event && event.pointerId !== drag.pointerId)) return;
      const { item, ghost, startParent, startNext } = drag;
      cancelAnimationFrame(drag.frame);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", cancel);
      const target = item.getBoundingClientRect();
      ghost.style.transition = "transform 160ms ease, box-shadow 160ms ease";
      ghost.style.transform = `translate(${target.left}px, ${target.top}px)`;
      ghost.classList.remove("is-lifted");
      const moved = item.parentElement !== startParent || item.nextElementSibling !== startNext;
      const list = item.parentElement;
      const key = keyOf(item);
      drag = null;
      setTimeout(() => {
        ghost.remove();
        item.classList.remove("is-drag-placeholder", "is-compact-placeholder");
        document.body.classList.remove("is-sorting");
        if (moved) onDrop({ key, list, root });
      }, 170);
    }

    function cancel(event) {
      if (!drag || (event && event.pointerId !== drag.pointerId)) return;
      drag.startParent.insertBefore(drag.item, drag.startNext);
      finish(event);
    }

    root.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || drag) return;
      const handle = event.target.closest(handleSelector);
      if (!handle || !root.contains(handle)) return;
      const item = handle.closest(itemSelector);
      if (!item || !root.contains(item) || !item.parentElement?.matches(listSelector)) return;
      if (handle.closest(itemSelector) !== item) return;
      event.preventDefault();
      let rect = item.getBoundingClientRect();
      let ghost;
      let offsetX = event.clientX - rect.left;
      let offsetY = event.clientY - rect.top;
      if (makeGhost) {
        // Big cards get a small floating chip instead of a full copy.
        ghost = makeGhost(item);
        ghost.classList.add("drag-ghost", "is-lifted");
        (item.closest("dialog") || document.body).appendChild(ghost);
        const box = ghost.getBoundingClientRect();
        offsetX = Math.min(offsetX, 24);
        offsetY = box.height / 2;
        item.classList.add("is-drag-placeholder", "is-compact-placeholder");
        rect = { left: event.clientX - offsetX, top: event.clientY - offsetY };
      } else {
        ghost = item.cloneNode(true);
        ghost.classList.add("drag-ghost", "is-lifted");
        ghost.removeAttribute("id");
        ghost.querySelectorAll("[id]").forEach((node) => node.removeAttribute("id"));
        ghost.style.width = `${rect.width}px`;
        ghost.style.height = `${rect.height}px`;
        (item.closest("dialog") || document.body).appendChild(ghost);
        item.classList.add("is-drag-placeholder");
      }
      ghost.style.transform = `translate(${rect.left}px, ${rect.top}px)`;
      document.body.classList.add("is-sorting");
      drag = {
        item,
        ghost,
        pointerId: event.pointerId,
        offsetX,
        offsetY,
        lastX: event.clientX,
        lastY: event.clientY,
        startParent: item.parentElement,
        startNext: item.nextElementSibling,
        scroller: scrollParentOf(item),
        frame: 0,
      };
      window.addEventListener("pointermove", onMove, { passive: false });
      window.addEventListener("pointerup", finish);
      window.addEventListener("pointercancel", cancel);
      drag.frame = requestAnimationFrame(autoScroll);
    });
  }

  // Read the new bill order (and group) straight from the lists on screen after a drag.
  function applyBillOrderFromDom(kind, lists) {
    const list = listForKind(kind);
    const byId = new Map(list.map((row) => [row.id, row]));
    const next = [];
    const seen = new Set();
    lists.forEach((listEl) => {
      const groupId = listEl.dataset.groupId || "";
      listEl.querySelectorAll(":scope > [data-bill-id]").forEach((node) => {
        const row = byId.get(node.dataset.billId);
        if (!row || seen.has(row.id)) return;
        seen.add(row.id);
        next.push({ ...row, groupId });
      });
    });
    list.forEach((row) => {
      if (!seen.has(row.id)) next.push(row);
    });
    if (kind === "preview-expense") budget.previewExpenses = next;
    else budget.expenses = next;
  }

  function renderArrangeList() {
    const order = ensureCategoryOrder(arrangeType);
    const kind = arrangeType === "income" ? "income" : "expense";
    els.arrangeList.replaceChildren();
    order.forEach((id, index) => {
      const meta = categoryMeta(kind, id);
      const item = document.createElement("li");
      item.className = "arrange-item";
      item.dataset.catId = id;
      item.innerHTML = `
        <button type="button" class="arrange-handle drag-handle" aria-label="Drag to reorder" title="Drag to reorder">⋮⋮</button>
        <span class="arrange-item-main">
          <span class="${categoryChipClass(meta)}" ${categoryStyle(meta)}></span>
          <span class="arrange-item-name">${escapeHtml(meta.name)}</span>
        </span>
      `;
      els.arrangeList.appendChild(item);
    });
  }

  function handleArrangeListClick(event) {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const id = button.dataset.catId;
    if (!id) return;
    if (button.dataset.action === "move-up") moveCategoryInOrder(arrangeType, id, "up");
    if (button.dataset.action === "move-down") moveCategoryInOrder(arrangeType, id, "down");
    renderArrangeList();
    scheduleSave();
  }

  function handleArrangeDragStart(event) {
    const item = event.target.closest(".arrange-item");
    if (!item || !(event instanceof DragEvent)) return;
    arrangeDragId = item.dataset.catId || null;
    item.classList.add("is-dragging");
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", arrangeDragId || "");
    }
  }

  function handleArrangeDragOver(event) {
    const item = event.target.closest(".arrange-item");
    if (!item || !arrangeDragId) return;
    event.preventDefault();
    els.arrangeList.querySelectorAll(".arrange-item").forEach((node) => {
      node.classList.toggle("is-drop-target", node === item && node.dataset.catId !== arrangeDragId);
    });
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
  }

  function handleArrangeDrop(event) {
    const item = event.target.closest(".arrange-item");
    if (!item || !arrangeDragId) return;
    event.preventDefault();
    const beforeId = item.dataset.catId === arrangeDragId ? null : item.dataset.catId;
    if (beforeId) placeCategoryInOrder(arrangeType, arrangeDragId, beforeId);
    arrangeDragId = null;
    els.arrangeList.querySelectorAll(".arrange-item").forEach((node) => {
      node.classList.remove("is-dragging", "is-drop-target");
    });
    renderArrangeList();
    scheduleSave();
  }

  function handleArrangeDragEnd() {
    arrangeDragId = null;
    els.arrangeList.querySelectorAll(".arrange-item").forEach((node) => {
      node.classList.remove("is-dragging", "is-drop-target");
    });
  }

  function handleCategoryPickerEvent(event) {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return false;
    const picker = target.closest(".cat-picker");
    if (!picker) return false;
    const type = isIncomeKind(picker.dataset.kind) ? "income" : "expense";
    const editButton = target.closest("[data-action='edit-category']");
    if (editButton) {
      event.preventDefault();
      event.stopPropagation();
      openCategoryDialog(type, editButton.dataset.catId, picker.dataset.kind, Number(picker.dataset.index));
      closeAllCategoryMenus();
      return true;
    }
    const addButton = target.closest("[data-action='add-category']");
    if (addButton) {
      event.preventDefault();
      event.stopPropagation();
      openCategoryDialog(type, null, picker.dataset.kind, Number(picker.dataset.index));
      closeAllCategoryMenus();
      return true;
    }
    const arrangeButton = target.closest("[data-action='arrange-categories']");
    if (arrangeButton) {
      event.preventDefault();
      event.stopPropagation();
      closeAllCategoryMenus();
      openArrangeDialog(type);
      return true;
    }
    const option = target.closest("[role='option']");
    if (option && option.dataset.value) {
      event.preventDefault();
      setRowCategory(picker.dataset.kind, Number(picker.dataset.index), option.dataset.value);
      closeAllCategoryMenus();
      return true;
    }
    const button = target.closest(".cat-picker-button");
    if (button) {
      event.preventDefault();
      const panel = picker.querySelector(".cat-picker-panel");
      const wasOpen = panel && !panel.hidden;
      closeAllCategoryMenus();
      if (!wasOpen) openCategoryMenu(picker);
      return true;
    }
    return true;
  }

  function handleCategoryPickerKeydown(event) {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const picker = target.closest(".cat-picker");
    if (!picker) return;
    const panel = picker.querySelector(".cat-picker-panel");
    const options = panel ? [...panel.querySelectorAll("[role='option']")] : [];
    if (event.key === "Escape") {
      closeAllCategoryMenus();
      picker.querySelector(".cat-picker-button")?.focus();
      return;
    }
    if (target.classList.contains("cat-picker-button") && ["ArrowDown", "Enter", " "].includes(event.key)) {
      event.preventDefault();
      openCategoryMenu(picker);
      return;
    }
    if (!panel || panel.hidden) return;
    const current = options.indexOf(document.activeElement);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      options[Math.min(options.length - 1, current + 1)]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      options[Math.max(0, current - 1)]?.focus();
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (document.activeElement instanceof HTMLElement) document.activeElement.click();
    }
  }

  function handleItemEvent(event) {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    if (target.closest(".cat-picker")) {
      if (event.type === "click") handleCategoryPickerEvent(event);
      return;
    }
    if (target.dataset.action === "move-bill-up" || target.dataset.action === "move-bill-down") {
      const kind = target.dataset.kind;
      const index = Number(target.dataset.index);
      if (!kind || Number.isNaN(index)) return;
      if (
        moveExpenseInGroup(
          kind,
          index,
          target.dataset.action === "move-bill-up" ? "up" : "down",
        )
      ) {
        renderList(kind);
        if (kind === "expense") renderPreviewBills();
        renderResults();
        scheduleSave();
      }
      return;
    }
    if (target.dataset.action === "remove") {
      const kind = target.dataset.kind;
      const index = Number(target.dataset.index);
      if (kind === "income") budget.incomes = budget.incomes.filter((_, i) => i !== index);
      else if (kind === "preview-income") {
        budget.previewIncomes = budget.previewIncomes.filter((_, i) => i !== index);
      } else if (kind === "preview-expense") {
        budget.previewExpenses = budget.previewExpenses.filter((_, i) => i !== index);
      } else {
        const removed = budget.expenses[index];
        budget.expenses = budget.expenses.filter((_, i) => i !== index);
        if (removed?.id && budget.previewExpenseOverrides?.[removed.id]) {
          const next = { ...budget.previewExpenseOverrides };
          delete next[removed.id];
          budget.previewExpenseOverrides = next;
        }
      }
      renderList(kind);
      if (kind === "expense") renderPreviewBills();
      readForm();
      renderResults();
      scheduleSave();
      return;
    }
    const field = target.dataset.field;
    const kind = target.dataset.kind;
    const index = Number(target.dataset.index);
    if (!field || Number.isNaN(index) || !kind) return;
    const list = listForKind(kind);
    const item = { ...list[index] };
    if (field === "amount") item[field] = Number(target.value) || 0;
    else if (field === "groupId") item.groupId = asGroupId(target.value, ensureBillGroups());
    else item[field] = target.value;
    list[index] = item;
    if (field === "groupId") {
      // Keep relative order: rebuild partitions so the bill sits with its group
      const { buckets, ungrouped } = partitionExpenses(kind);
      flattenExpensePartitions(kind, buckets, ungrouped);
      renderList(kind);
      if (kind === "expense") renderPreviewBills();
    } else {
      readForm();
      if (field === "category") renderList(kind);
      if (kind === "expense") renderPreviewBills();
    }
    renderResults();
    if (field === "currency") void loadRates();
    scheduleSave();
  }

  function setView(next) {
    viewMode = next === "preview" ? "preview" : "payday";
    const viewSwitch = els.tabPayday.closest(".seg-switch");
    if (viewSwitch) viewSwitch.dataset.mode = viewMode;
    els.tabPayday.classList.toggle("is-active", viewMode === "payday");
    els.tabPreview.classList.toggle("is-active", viewMode === "preview");
    els.tabPayday.setAttribute("aria-selected", viewMode === "payday" ? "true" : "false");
    els.tabPreview.setAttribute("aria-selected", viewMode === "preview" ? "true" : "false");
    document.querySelectorAll("[data-payday-view]").forEach((node) => {
      node.hidden = viewMode !== "payday";
    });
    document.querySelectorAll("[data-preview-view]").forEach((node) => {
      node.hidden = viewMode !== "preview";
    });
    if (viewMode === "preview") {
      document.querySelectorAll("[data-preview-view]").forEach((section, index) => {
        if ("open" in section) section.open = index < 2;
      });
      syncCurrencyPickers(budget.displayCurrency);
      renderList("preview-income");
      renderList("preview-expense");
      renderPreviewBills();
      updatePreviewCopy();
    }
    renderResults();
    syncPaydayNudge();
  }

  function handlePreviewBillToggle(event) {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || !target.dataset.previewBill) return;
    const id = target.dataset.previewBill;
    const expense = (budget.expenses || []).find((item) => item.id === id);
    if (!expense) return;
    const included = new Set(budget.previewIncludedExpenseIds || []);
    const excluded = new Set(budget.previewExcludedExpenseIds || []);
    if (isMonthlyBill(expense)) {
      if (target.checked) excluded.delete(id);
      else excluded.add(id);
    } else if (target.checked) {
      included.add(id);
    } else {
      included.delete(id);
    }
    budget.previewIncludedExpenseIds = [...included];
    budget.previewExcludedExpenseIds = [...excluded];
    renderPreviewBills();
    renderResults();
    scheduleSave();
  }

  function handlePreviewOverrideInput(event) {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || !target.dataset.previewOverride) return;
    setPreviewOverride(target.dataset.previewOverride, target.value);
    renderResults();
    scheduleSave();
  }

  function setupSections() {
    const desktop = window.matchMedia("(min-width: 900px)").matches;
    document.querySelectorAll("[data-section][data-payday-view]").forEach((section, index) => {
      section.open = desktop && index < 2;
    });
    setResultsOpen(desktop);
  }

  function setResultsOpen(open) {
    if (!els.resultsBody || !els.resultsToggle) return;
    els.resultsBody.hidden = !open;
    els.resultsToggle.setAttribute("aria-expanded", open ? "true" : "false");
  }

  async function loadPlanner(email) {
    showApp(email);
    els.appLoading.hidden = false;
    try {
      applyLoadedBudget(await api("/api/budget"));
      writeForm();
      showSaveSuccess();
      void loadRates();
    } catch (loadError) {
      showAppError(loadError.message || "Could not load your budget.");
      writeForm();
      showSaveIdle();
    }
    els.appLoading.hidden = true;
  }

  async function loadSession() {
    try {
      const me = await api("/api/me");
      await loadPlanner(me.user.email);
    } catch (error) {
      if (error.status === 401) {
        showAuth();
        return;
      }
      showAuth();
      els.authError.hidden = false;
      els.authError.textContent = error.message;
    }
  }

  function bind() {
    applyThemeChoice(themeChoice());
    watchSystemTheme();
    document.querySelectorAll("[data-theme-choice]").forEach((button) => {
      button.addEventListener("click", () => applyThemeChoice(button.dataset.themeChoice));
    });
    syncCurrencyPickers(detectDefaultCurrency());
    setupSections();
    setupHelpCard();
    showSaveIdle();
    syncScheduleFields();
    syncGoalFields();
    els.resultsToggle.addEventListener("click", () => {
      setResultsOpen(els.resultsBody.hidden);
    });
    setView("payday");
    els.tabPayday.addEventListener("click", () => setView("payday"));
    els.tabPreview.addEventListener("click", () => setView("preview"));
    els.showLogin.addEventListener("click", () => setAuthMode("login"));
    els.showRegister.addEventListener("click", () => setAuthMode("register"));
    document.getElementById("go-to-schedule")?.addEventListener("click", () => {
      const section = document.getElementById("schedule-section");
      if (!section) return;
      section.open = true;
      section.scrollIntoView({ behavior: "smooth", block: "start" });
      const field = section.querySelector("input, select");
      setTimeout(() => field?.focus({ preventScroll: true }), 350);
    });
    window.addEventListener("pagehide", flushSaveOnLeave);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flushSaveOnLeave();
    });
    els.authForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const email = els.authEmail.value;
      const password = els.authPassword.value;
      const problem = authProblem(email, password);
      if (problem) {
        showAuthError(problem);
        return;
      }
      void submitAuth(mode === "login" ? "/api/login" : "/api/register", email, password);
    });
    els.authTogglePassword.addEventListener("click", () => {
      const show = els.authPassword.type === "password";
      els.authPassword.type = show ? "text" : "password";
      els.authTogglePassword.textContent = show ? "Hide" : "Show";
      els.authTogglePassword.setAttribute("aria-pressed", String(show));
      els.authTogglePassword.setAttribute("aria-label", show ? "Hide password" : "Show password");
    });
    els.authDemo.addEventListener("click", () => {
      setAuthMode("login");
      void submitAuth("/api/login", DEMO_LOGIN.email, DEMO_LOGIN.password);
    });

    [
      els.resultsCurrency,
      els.displayCurrency,
      els.previewDisplayCurrency,
      els.previewStartingBalance,
      els.currentBalance,
      els.dailyTargetEnabled,
      els.dailyTarget,
      els.targetPeriod,
      els.savingsGoalEnabled,
      els.savingsGoal,
      els.scheduleMode,
      els.manualDate,
      els.recurrenceType,
      els.anchorDate,
      els.interval,
    ].forEach((input) => {
      input.addEventListener("input", () => {
        readForm(input);
        if (input === els.scheduleMode) syncScheduleFields();
        if (input === els.dailyTargetEnabled || input === els.savingsGoalEnabled) syncGoalFields();
        renderResults();
        if (
          input === els.resultsCurrency ||
          input === els.displayCurrency ||
          input === els.previewDisplayCurrency
        ) {
          void loadRates();
        }
        scheduleSave();
      });
      input.addEventListener("change", () => {
        readForm(input);
        if (input === els.scheduleMode) syncScheduleFields();
        if (input === els.dailyTargetEnabled || input === els.savingsGoalEnabled) syncGoalFields();
        renderResults();
        if (
          input === els.resultsCurrency ||
          input === els.displayCurrency ||
          input === els.previewDisplayCurrency
        ) {
          syncCurrencyPickers(budget.displayCurrency);
          renderList("income");
          renderList("expense");
          renderList("preview-income");
          renderList("preview-expense");
          renderPreviewBills();
          updatePreviewCopy();
          void loadRates();
        }
        scheduleSave();
      });
    });
    ["click", "mousedown", "pointerdown"].forEach((eventName) => {
      els.resultsCurrency.addEventListener(eventName, (event) => {
        event.stopPropagation();
      });
    });

    els.addIncomeCategory.addEventListener("click", () => openCategoryDialog("income"));
    els.addExpenseCategory.addEventListener("click", () => openCategoryDialog("expense"));
    els.arrangeIncomeCategories.addEventListener("click", () => openArrangeDialog("income"));
    els.arrangeExpenseCategories.addEventListener("click", () => openArrangeDialog("expense"));
    if (els.arrangeBillGroups) {
      els.arrangeBillGroups.addEventListener("click", () => openGroupsDialog());
    }
    if (els.arrangePreviewBillGroups) {
      els.arrangePreviewBillGroups.addEventListener("click", () => openGroupsDialog());
    }
    els.arrangeDone.addEventListener("click", () => closeArrangeDialog());
    els.arrangeDialog.addEventListener("close", () => {
      renderList("income");
      renderList("expense");
      renderList("preview-income");
      renderList("preview-expense");
      renderPreviewBills();
      renderColorLegend();
      scheduleSave();
    });
    els.arrangeList.addEventListener("click", handleArrangeListClick);
    makeSortable(els.arrangeList, {
      itemSelector: ".arrange-item[data-cat-id]",
      listSelector: "#arrange-list",
      keyOf: (node) => node.dataset.catId,
      onDrop: () => {
        const order = [...els.arrangeList.querySelectorAll(":scope > [data-cat-id]")].map((n) => n.dataset.catId);
        setOrderListForType(arrangeType, normalizeCategoryOrder(arrangeType, order, customListForType(arrangeType)));
        renderArrangeList();
        scheduleSave();
      },
    });
    if (els.groupsAdd) {
      els.groupsAdd.addEventListener("click", () => {
        const name = window.prompt("Group name", "Home");
        if (name == null) return;
        const created = addBillGroup(name);
        if (!created) {
          window.alert(`You can add up to ${MAX_BILL_GROUPS} groups.`);
          return;
        }
        renderGroupsList();
        scheduleSave();
      });
    }
    if (els.groupsDone) els.groupsDone.addEventListener("click", () => closeGroupsDialog());
    if (els.groupsDialog) {
      els.groupsDialog.addEventListener("close", () => {
        renderList("expense");
        renderList("preview-expense");
        renderPreviewBills();
        scheduleSave();
      });
    }
    if (els.groupsList) {
      els.groupsList.addEventListener("click", handleGroupsListClick);
      els.groupsList.addEventListener("input", handleGroupsListInput);
      els.groupsList.addEventListener("change", handleGroupsListChange);
      makeSortable(els.groupsList, {
        itemSelector: '.arrange-item[data-sort="group"]',
        listSelector: "#groups-list",
        keyOf: (node) => node.dataset.groupId,
        onDrop: () => {
          const order = [...els.groupsList.querySelectorAll(':scope > [data-sort="group"]')].map((n) => n.dataset.groupId);
          budget.billGroupOrder = normalizeBillGroupOrder(order, ensureBillGroups());
          renderGroupsList();
          scheduleSave();
        },
      });
      makeSortable(els.groupsList, {
        itemSelector: ".arrange-item[data-bill-id]",
        listSelector: ".groups-nested",
        keyOf: (node) => node.dataset.billId,
        onDrop: () => {
          applyBillOrderFromDom("expense", els.groupsList.querySelectorAll(".groups-nested"));
          renderGroupsList();
          scheduleSave();
        },
      });
    }
    els.categoryForm.addEventListener("submit", (event) => {
      event.preventDefault();
      if (saveCategoryFromDialog()) closeCategoryDialog();
    });
    els.categoryCancel.addEventListener("click", () => closeCategoryDialog());
    els.categoryDelete.addEventListener("click", () => deleteCategoryFromDialog());
    els.categorySwatches.addEventListener("click", (event) => {
      const swatch = event.target.closest("[data-color]");
      if (!swatch) return;
      els.categoryColor.value = swatch.dataset.color;
      paintSwatches(swatch.dataset.color);
    });
    els.categoryColor.addEventListener("input", () => {
      paintSwatches(parseColor(els.categoryColor.value));
    });
    document.addEventListener("click", (event) => {
      if (!(event.target instanceof HTMLElement) || !event.target.closest(".cat-picker")) {
        closeAllCategoryMenus();
      }
    });
    document.addEventListener("keydown", handleCategoryPickerKeydown);
    document.addEventListener("keydown", (event) => {
      if ((event.ctrlKey || event.metaKey) && String(event.key).toLowerCase() === "s") {
        event.preventDefault();
        void saveBudget();
      }
    });
    els.addIncome.addEventListener("click", () => addIncomeRow());
    els.addPreviewIncome.addEventListener("click", () => addPreviewIncomeRow());
    els.addExpense.addEventListener("click", () => addExpenseRow());
    if (els.addPreviewExpense) {
      els.addPreviewExpense.addEventListener("click", () => addPreviewExpenseRow());
    }
    if (els.emptyAddIncome) els.emptyAddIncome.addEventListener("click", () => addIncomeRow());
    if (els.emptyAddExpense) els.emptyAddExpense.addEventListener("click", () => addExpenseRow());
    if (els.emptyAddPreviewIncome) {
      els.emptyAddPreviewIncome.addEventListener("click", () => addPreviewIncomeRow());
    }
    if (els.emptyAddPreviewExpense) {
      els.emptyAddPreviewExpense.addEventListener("click", () => addPreviewExpenseRow());
    }
    if (els.usePaydayLeftover) {
      els.usePaydayLeftover.addEventListener("click", () => usePaydayLeftoverAsStarting());
    }
    if (els.exportBudget) els.exportBudget.addEventListener("click", () => exportBudgetJson());
    els.incomesBody.addEventListener("input", handleItemEvent);
    els.incomesBody.addEventListener("change", handleItemEvent);
    els.incomesBody.addEventListener("click", handleItemEvent);
    [
      ["expense", els.expensesBody],
      ["preview-expense", els.previewExpensesBody],
    ].forEach(([kind, body]) => {
      if (!body) return;
      makeSortable(body, {
        itemSelector: ".bill-card[data-bill-id]",
        listSelector: ".bills-grid",
        makeGhost: (card) => {
          const row = listForKind(kind).find((entry) => entry.id === card.dataset.billId);
          const chip = document.createElement("div");
          chip.className = "drag-chip";
          chip.style.setProperty("--cat", getComputedStyle(card).borderLeftColor);
          const name = document.createElement("strong");
          name.textContent = row?.name || "Unnamed bill";
          const amount = document.createElement("span");
          amount.textContent = row ? formatMoney(Number(row.amount) || 0, row.currency || budget.displayCurrency) : "";
          chip.append(name, amount);
          return chip;
        },
        keyOf: (node) => node.dataset.billId,
        onDrop: () => {
          applyBillOrderFromDom(kind, body.querySelectorAll(".bills-grid"));
          renderList(kind);
          if (kind === "expense") renderPreviewBills();
          renderResults();
          scheduleSave();
        },
      });
    });
    els.expensesBody.addEventListener("input", handleItemEvent);
    els.expensesBody.addEventListener("change", handleItemEvent);
    els.expensesBody.addEventListener("click", handleItemEvent);
    els.previewIncomesBody.addEventListener("input", handleItemEvent);
    els.previewIncomesBody.addEventListener("change", handleItemEvent);
    els.previewIncomesBody.addEventListener("click", handleItemEvent);
    if (els.previewExpensesBody) {
      els.previewExpensesBody.addEventListener("input", handleItemEvent);
      els.previewExpensesBody.addEventListener("change", handleItemEvent);
      els.previewExpensesBody.addEventListener("click", handleItemEvent);
    }
    els.previewBillsBody.addEventListener("change", handlePreviewBillToggle);
    els.previewBillsBody.addEventListener("input", handlePreviewOverrideInput);
    els.previewBillsBody.addEventListener("change", (event) => {
      if (event.target instanceof HTMLInputElement && event.target.dataset.previewOverride) {
        handlePreviewOverrideInput(event);
      }
    });
    els.saveNow.addEventListener("click", () => {
      void saveBudget();
    });
    els.resetBudget.addEventListener("click", async () => {
      const ok = window.confirm("Clear this form and the budget saved on your account?");
      if (!ok) return;
      budget = emptyBudget();
      writeForm();
      clearImportPreview();
      showImportStatus("");
      await saveBudget();
    });
    els.importPreview.addEventListener("click", () => {
      previewImportText(els.importText.value);
    });
    els.importFile.addEventListener("change", (event) => {
      const file = event.target.files && event.target.files[0];
      if (!file) return;
      if (file.size === 0) {
        clearImportPreview();
        showImportStatus("That file is empty. Export again from the old site.", "danger");
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        els.importText.value = String(reader.result || "");
        previewImportText(els.importText.value);
      };
      reader.onerror = () => {
        clearImportPreview();
        showImportStatus("Could not read that file. Try pasting the JSON instead.", "danger");
      };
      reader.readAsText(file);
    });
    els.importApply.addEventListener("click", async () => {
      if (!pendingImport) return;
      els.importApply.disabled = true;
      budget = pendingImport;
      writeForm();
      await saveBudget();
      void loadRates();
      showImportStatus("Imported and saved to your account.", "success");
      pendingImport = null;
    });
    els.logout.addEventListener("click", async () => {
      clearTimeout(saveTimer);
      await api("/api/logout", { method: "POST", body: "{}" });
      budget = emptyBudget();
      writeForm();
      clearImportPreview();
      showImportStatus("");
      els.importText.value = "";
      els.authPassword.value = "";
      showAuth();
    });
  }

  return {
    init() {
      bind();
      void loadSession();
    },
  };
})();

App.init();

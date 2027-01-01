// All the money and date maths, with no screen code, so it can be tested on its own.
// "today" is always passed in, which lets the tests pretend it is any day.

export const round2 = (n) => Math.round(n * 100) / 100;

// ---------- dates ----------
export function parseYMD(value) {
  if (!/^\d{4}-\d{2}-\d{2}/.test(value || "")) return null;
  const [y, m, d] = value.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
}
export function ymd(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function daysBetween(a, b) {
  return Math.round((b - a) / 86400000);
}
export function addDays(date, n) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);
}
function dayInMonth(year, month, day) {
  // "31" means the last day in shorter months.
  const last = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(day, last));
}
function nth(start, type, step, n) {
  // Count every repeat from the first date, so the 31st doesn't get stuck on the 28th after February.
  if (type === "monthly") {
    const first = new Date(start.getFullYear(), start.getMonth() + step * n, 1);
    return dayInMonth(first.getFullYear(), first.getMonth(), start.getDate());
  }
  return addDays(start, (type === "biweekly" ? 14 : 7) * step * n);
}
export function occurrences(dateText, recurring, from, until) {
  const start = parseYMD(dateText);
  if (!start) return [];
  if (!recurring || recurring === "none") return start >= from && start < until ? [start] : [];
  const found = [];
  for (let n = 0; n < 5000; n += 1) {
    const day = nth(start, recurring, 1, n);
    if (day >= until) break;
    if (day >= from) found.push(day);
  }
  return found;
}
export function nextOccurrence(dateText, recurring, from) {
  return occurrences(dateText, recurring, from, addDays(from, 400))[0] || null;
}

// ---------- payday ----------
export function paydays(budget, today) {
  if (budget.scheduleMode !== "recurring") {
    const date = parseYMD(budget.manualDate);
    return { next: date && date > today ? date : null, last: date && date <= today ? date : null };
  }
  const anchor = parseYMD(budget.anchorDate);
  if (!anchor) return { next: null, last: null };
  let last = null;
  for (let n = 0; n < 5000; n += 1) {
    const day = nth(anchor, budget.recurrenceType, Math.max(1, budget.interval || 1), n);
    if (day > today) return { next: day, last };
    last = day;
  }
  return { next: null, last };
}

// ---------- credit card ----------
export function cardIsSet(budget) {
  return Number(budget.cardPaymentDay) > 0;
}
// A bill charged to the card leaves your account with the card bill, not on its own date.
export const isOnCard = (budget, bill) => bill.paidWith === "credit" && cardIsSet(budget);
// Which card bill a purchase lands on: find the bill period it falls in, then that period's payment day.
export function cardDueDate(budget, spentAt, monthsLater = 0) {
  const day = parseYMD(spentAt);
  let year = day.getFullYear();
  let month = day.getMonth();
  if (day > dayInMonth(year, month, budget.cardClosingDay)) month += 1;
  month += (budget.cardClosingSameMonth ? 0 : 1) + monthsLater;
  const first = new Date(year, month, 1);
  return dayInMonth(first.getFullYear(), first.getMonth(), budget.cardPaymentDay);
}
// The days one bill covers: from the day after the last closing day, up to this one.
export function cardPeriod(budget, due) {
  const month = due.getMonth() - (budget.cardClosingSameMonth ? 0 : 1);
  return {
    from: addDays(dayInMonth(due.getFullYear(), month - 1, budget.cardClosingDay), 1),
    closes: dayInMonth(due.getFullYear(), month, budget.cardClosingDay),
  };
}
// The first bill due on or after a day.
export function nextCardDue(budget, day) {
  const due = dayInMonth(day.getFullYear(), day.getMonth(), budget.cardPaymentDay);
  return due >= day ? due : dayInMonth(day.getFullYear(), day.getMonth() + 1, budget.cardPaymentDay);
}
// A holiday can push the payment back, so one that arrives up to a week late still belongs to that bill.
export const CARD_LATE_DAYS = 7;

// One entry per card bill: what's on it, what your statement says, and what's been paid.
// Installments put an equal share on each bill. With "today", the bills still to come are always included.
// Listed bills that are paid by card are "expected" until the real charge arrives and replaces them.
export function cardBills(budget, spending, convert, today = null, until = null) {
  const bills = new Map();
  if (!cardIsSet(budget)) return bills;
  const statements = budget.cardStatements || {};
  const get = (due) => {
    const key = ymd(due);
    if (!bills.has(key)) {
      const s = statements[key];
      const typed = s ? convert(s.amount, s.currency) : null;
      bills.set(key, { key, due, ...cardPeriod(budget, due), statement: typed == null ? null : { amount: typed, at: s.at }, tracked: 0, after: 0, inBills: 0, items: [], expected: [], toCome: 0, payments: [], paid: 0, paidSince: 0, covered: new Set(), settled: false });
    }
    return bills.get(key);
  };
  if (today) {
    const last = cardDueDate(budget, ymd(today));
    for (let due = nextCardDue(budget, today); ; due = nextCardDue(budget, addDays(due, 1))) {
      get(due);
      if (due >= last) break;
    }
  }
  for (const key of Object.keys(statements)) if (parseYMD(key)) get(parseYMD(key));
  for (const item of spending) {
    if (item.method !== "credit" && item.paidWith !== "credit") continue;
    const share = convert(item.amount / item.installments, item.currency);
    if (share == null) continue;
    for (let i = 0; i < item.installments; i += 1) {
      const bill = get(cardDueDate(budget, item.spentAt, i));
      bill.tracked += share;
      if (bill.statement && item.spentAt > bill.statement.at) bill.after += share;
      if (item.paidWith && !isOnCard(budget, item.bill)) bill.inBills += share; // also listed on its own date
      bill.items.push({ item, share, part: i + 1 });
    }
  }
  if (today) {
    const charged = new Set(spending.filter((s) => s.bill).map((s) => `${s.bill.id}|${s.billDay}`));
    const mine = (budget.expenses || []).filter((b) => isOnCard(budget, b));
    const last = cardDueDate(budget, ymd(today));
    for (let due = nextCardDue(budget, parseYMD(budget.balanceSetAt) || today); mine.length && (due <= last || (until && due < until)); due = nextCardDue(budget, addDays(due, 1))) {
      const { from, closes } = cardPeriod(budget, due);
      for (const item of mine) {
        const share = convert(item.amount, item.currency);
        if (!share) continue;
        for (const day of occurrences(item.dueDate, item.recurring, from, addDays(closes, 1))) {
          if (charged.has(`${item.id}|${ymd(day)}`)) continue;
          const bill = get(due);
          // A total you typed already has everything charged before that day in it.
          if (bill.statement && ymd(day) < bill.statement.at.slice(0, 10)) continue;
          bill.toCome += share;
          bill.expected.push({ bill: item, day, share });
        }
      }
    }
  }
  // The amount you typed wins. Anything bought after you typed it is added on top.
  for (const bill of bills.values()) bill.amount = (bill.statement ? bill.statement.amount + bill.after : bill.tracked) + bill.toCome;

  const payments = spending.filter((s) => s.method === "cardpay").sort((a, b) => a.spentAt.localeCompare(b.spentAt));
  for (const item of payments) {
    const value = convert(item.amount, item.currency);
    if (value == null) continue;
    const day = parseYMD(item.spentAt);
    let bill;
    if (parseYMD(item.billId)) bill = get(parseYMD(item.billId));
    else {
      let due = nextCardDue(budget, addDays(day, -CARD_LATE_DAYS));
      while (get(due).settled) due = nextCardDue(budget, addDays(due, 1));
      bill = get(due);
    }
    const left = bill.amount - bill.paidSince;
    bill.paid += value;
    // A total you typed after paying already has that payment taken off, as it is in the card's app.
    if (!bill.statement || item.spentAt > bill.statement.at) bill.paidSince += value;
    for (const id of item.covers || []) bill.covered.add(id);
    bill.payments.push(item);
    // On or after the due date the bank takes the whole bill, even if Payday's total was a little off.
    if (bill.paidSince >= bill.amount - 1 || (day >= bill.due && value >= left * 0.5)) bill.settled = true;
  }
  for (const bill of bills.values()) {
    bill.count = bill.items.length;
    bill.remaining = bill.settled ? 0 : Math.max(0, bill.amount - bill.paidSince);
  }
  return bills;
}

// ---------- exchange rates ----------
export function makeConvert(rates, target) {
  return (amount, from) => {
    if (!from || from === target) return amount;
    if (!rates?.[from] || !rates?.[target]) return null;
    return (amount * rates[target]) / rates[from];
  };
}

// ---------- this payday ----------
// "endDate" looks ahead to a day other than payday.
export function calculate(budget, spending, rates, today, endDate = null) {
  const convert = makeConvert(rates, budget.displayCurrency);
  const missing = new Set();
  const inMain = (amount, currency) => {
    const value = convert(amount, currency);
    if (value == null) missing.add(currency);
    return value ?? 0;
  };

  const { next: payday, last: lastPayday } = paydays(budget, today);
  const todayText = ymd(today);
  const clock = budget.balanceSetAt || "";
  // Everything is worked out from the last time the balance was confirmed.
  const start = clock ? parseYMD(clock) : today;
  const until = endDate || payday || addDays(today, 1);
  const paid = new Set(budget.balancePaidIds || []);
  // Bills your card alerts show as paid. If that was before the balance was typed in, the balance
  // already shows it. If after, take it off the balance now rather than waiting for the due date.
  const paidBefore = new Set();
  const paidSince = new Set();
  const received = new Map(); // what really arrived, for income your alerts show as paid in
  const onCard = new Set(); // listed bills charged to the card: the money leaves with the card bill instead
  const fromBank = new Set(); // and the other way round: usually on the card, but paid from the account this time
  for (const item of spending) {
    if (item.paidWith === "credit" && cardIsSet(budget)) onCard.add(`${item.bill.id}|${item.billDay}`);
    if (item.paidWith === "account") fromBank.add(`${item.bill.id}|${item.billDay}`);
    if (item.paidWith !== "account" && item.paidWith !== "deposit") continue;
    if (item.paidWith === "deposit") received.set(`${item.bill.id}|${item.billDay}`, item);
    (!clock || item.spentAt >= clock ? paidSince : paidBefore).add(`${item.bill.id}|${item.billDay}`);
  }
  const alreadyPaid = (id, day) => (paid.has(id) && ymd(day) === ymd(start)) || paidBefore.has(`${id}|${ymd(day)}`);

  const events = [];
  for (const bill of budget.expenses) {
    for (const day of occurrences(bill.dueDate, bill.recurring, start, until)) {
      const key = `${bill.id}|${ymd(day)}`;
      if (alreadyPaid(bill.id, day) || onCard.has(key)) continue;
      if (isOnCard(budget, bill) && !fromBank.has(key)) { inMain(bill.amount, bill.currency); continue; } // it's in the card bill below
      events.push({ kind: "bill", id: bill.id, name: bill.name, category: bill.category, day, amount: inMain(bill.amount, bill.currency) });
    }
  }
  for (const income of budget.incomes) {
    if (!income.amount) continue; // pay with no amount only says when payday is
    for (const day of occurrences(income.payDate, income.recurring, start, until)) {
      if (alreadyPaid(income.id, day)) continue;
      events.push({ kind: "income", id: income.id, name: income.name, category: income.category, day, amount: inMain((received.get(`${income.id}|${ymd(day)}`) || income).amount, income.currency) });
    }
  }
  const bills = cardBills(budget, spending, convert, today, until);
  for (const bill of bills.values()) {
    if (bill.remaining > 0 && bill.due >= start && bill.due < until && !alreadyPaid("card", bill.due)) {
      events.push({ kind: "card", id: "card", name: "Card bill", category: "debt", card: bill, day: bill.due, amount: bill.remaining });
    }
  }
  events.sort((a, b) => a.day - b.day);

  // Does this purchase take money out of this pay period?
  const counts = (item) => {
    if (item.method === "bill") return false;
    if (item.method === "credit" && cardIsSet(budget)) return cardDueDate(budget, item.spentAt) < until;
    return true;
  };
  const cost = (item) => {
    const share = item.method === "credit" && cardIsSet(budget) ? item.amount / item.installments : item.amount;
    return inMain(share, item.currency);
  };

  let fromAccount = 0; // already left the account since the balance was set
  let spentToday = 0; // counts against today
  let laterToday = 0; // on the card today, but billed after payday
  for (const item of spending) {
    if (item.method === "deposit") { // money in: raises the balance, never counts as spending
      if (!clock || item.spentAt >= clock) fromAccount -= inMain(item.amount, item.currency);
      continue;
    }
    if (item.method === "moved") { // to another of your budgets: gone from this one, but not spent
      if (!clock || item.spentAt >= clock) fromAccount += inMain(item.amount, item.currency);
      continue;
    }
    if (item.method === "cardpay") { // paying the card: money out, but the purchases were the spending
      if (cardIsSet(budget) && (!clock || item.spentAt >= clock)) fromAccount += inMain(item.amount, item.currency);
      continue;
    }
    const isToday = item.spentAt.slice(0, 10) === todayText;
    const afterClock = !clock || item.spentAt >= clock;
    const takesNow = item.method === "account" || (item.method === "credit" && !cardIsSet(budget));
    if (takesNow && afterClock) fromAccount += cost(item);
    if (isToday && item.method !== "bill") {
      if (!counts(item)) laterToday += inMain(item.amount, item.currency);
      // Spending from before the balance was typed in is already missing from that balance.
      else if (afterClock || item.method === "credit") spentToday += cost(item);
    }
  }

  const done = (e) => e.day < today || paidSince.has(`${e.id}|${ymd(e.day)}`);
  const past = events.filter(done);
  const ahead = events.filter((e) => !done(e));
  const total = (list) => list.reduce((sum, e) => sum + (e.kind === "income" ? e.amount : -e.amount), 0);
  const balanceNow = budget.currentBalance - fromAccount + total(past);
  const leftover = balanceNow + total(ahead);
  const days = payday ? daysBetween(today, payday) : 0;
  const savings = budget.savingsGoalEnabled ? budget.savingsGoal : 0;
  const free = leftover - savings;
  // Put today's spending back to see what today started with, then share it across the days left.
  const perDay = days ? (free + spentToday) / days : 0;
  const leftToday = perDay - spentToday;
  const laterPerDay = days > 1 ? free / (days - 1) : 0;
  // Days still to come this week (Sunday to Saturday), stopping at payday. Today isn't one of them.
  const weekDays = Math.min(Math.max(0, 6 - today.getDay()), Math.max(0, days - 1));

  // If your pay is listed and has come in since the balance was set, the new pay period starts by itself.
  // Pay can land a few days early (before a weekend or holiday), so allow for that.
  const periodPassed = Boolean(clock && lastPayday && start < lastPayday);
  const pay = periodPassed
    ? events.filter((e) => e.kind === "income" && e.category === "paycheck" && e.day <= today && Math.abs(daysBetween(e.day, lastPayday)) <= 5)
    : [];
  const payToday = pay.filter((e) => !done(e));

  return {
    payday, lastPayday, days, balanceNow, leftover, savings, free, perDay, spentToday, laterToday, leftToday,
    // Tomorrow onwards, if nothing more is spent today.
    fromTomorrow: laterPerDay,
    // What's left of today, plus a daily share for each day still to come this week.
    // If today is overspent, the days to come have already been made smaller to cover it.
    leftThisWeek: Math.max(0, leftToday >= 0 ? leftToday + perDay * weekDays : laterPerDay * weekDays),
    weekDays,
    upcoming: ahead,
    cardBills: [...bills.values()].sort((a, b) => a.due - b.due),
    // A payday has passed since the balance was last typed in, so it needs a fresh number.
    balanceIsOld: periodPassed && !pay.length,
    newPay: pay.length ? {
      amount: pay.reduce((sum, e) => sum + e.amount, 0),
      day: pay[pay.length - 1].day,
      balance: balanceNow + payToday.reduce((sum, e) => sum + e.amount, 0),
      paidIds: payToday.map((e) => e.id),
    } : null,
    missing: [...missing],
    counts,
  };
}

// ---------- next month ----------
export function nextMonth(today) {
  const start = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  return { start, end: new Date(today.getFullYear(), today.getMonth() + 2, 1) };
}
export const isIncludedNextMonth = (budget, bill) => !budget.previewExcludedExpenseIds.includes(bill.id);
export function nextMonthAmount(budget, bill) {
  return budget.previewExpenseOverrides[bill.id]?.amount ?? bill.amount;
}
// How often something lands in next month. No date but repeating monthly still means once.
// With a budget, a bill paid by card lands in the month its card bill is due.
function timesOnCardBill(budget, item, due) {
  const { from, closes } = cardPeriod(budget, due);
  return occurrences(item.dueDate, item.recurring, from, addDays(closes, 1)).length;
}
export function timesNextMonth(item, field, today, budget = null) {
  const { start, end } = nextMonth(today);
  if (!item[field]) return item.recurring === "monthly" ? 1 : 0;
  if (budget && isOnCard(budget, item)) return timesOnCardBill(budget, item, nextCardDue(budget, start));
  return occurrences(item[field], item.recurring, start, end).length;
}
export function calculateNextMonth(budget, spending, rates, today) {
  const { start, end } = nextMonth(today);
  const convert = makeConvert(rates, budget.displayCurrency);
  const missing = new Set();
  const total = (item, amount, field) => {
    const value = convert(amount * timesNextMonth(item, field, today, budget), item.currency);
    if (value == null) missing.add(item.currency);
    return value ?? 0;
  };
  // What should be in the account when the month starts, before everyday spending.
  const opening = calculate(budget, spending, rates, today, start).leftover;
  const income = budget.incomes.reduce((sum, item) => sum + total(item, item.amount, "payDate"), 0)
    + (budget.previewLeftover ? opening : 0);
  const byCategory = new Map();
  let out = 0;
  const spend = (category, value) => {
    out += value;
    if (value) byCategory.set(category, (byCategory.get(category) || 0) + value);
  };
  for (const bill of budget.expenses) {
    if (isIncludedNextMonth(budget, bill)) spend(bill.category, total(bill, nextMonthAmount(budget, bill), "dueDate"));
  }
  let card = 0;
  for (const bill of cardBills(budget, spending, convert, today, end).values()) {
    if (bill.due < start || bill.due >= end) continue;
    // Bills paid by card are listed one by one above, so this is the rest of the card bill. It goes below
    // zero when you've paid some early, or the real charges came in lower than listed.
    const listed = budget.expenses.filter((b) => b.dueDate && isOnCard(budget, b))
      .reduce((sum, b) => sum + (convert(b.amount * timesOnCardBill(budget, b, bill.due), b.currency) || 0), 0);
    const rest = bill.remaining - listed;
    card += rest > 0 ? Math.max(0, rest - bill.inBills) : rest;
  }
  if (card > 0) spend("debt", card);
  else out += card;
  const left = income - out;
  const days = daysBetween(start, end);
  return { start, days, income, opening, out, card, left, perDay: left / days, byCategory, missing: [...missing] };
}

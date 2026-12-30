import test from "node:test";
import assert from "node:assert/strict";
import { calculate, calculateNextMonth, cardDueDate, paydays, ymd } from "../public/calc.js";
const base = (o = {}) => ({ currentBalance: 0, displayCurrency: "KRW", savingsGoalEnabled: false, savingsGoal: 0, scheduleMode: "recurring", manualDate: "", recurrenceType: "monthly", anchorDate: "2026-06-25", interval: 1, incomes: [], expenses: [], previewLeftover: false, previewExcludedExpenseIds: [], previewExpenseOverrides: {}, balanceSetAt: "", balancePaidIds: [], cardPaymentDay: 0, cardClosingDay: 31, cardClosingSameMonth: false, ...o });
const bill = (id, amount, dueDate, recurring = "monthly") => ({ id, name: id, amount, dueDate, recurring, currency: "KRW", category: "other" });
const buy = (amount, spentAt, method = "account", o = {}) => ({ id: spentAt + amount, amount, spentAt, method, currency: "KRW", installments: 1, ...o });
const D = (y, m, d) => new Date(y, m - 1, d);
const today = D(2026, 12, 30);

test("same answer as the old app when nothing is logged", () => {
  const r = calculate(base({ currentBalance: 1000000, expenses: [bill("rent", 500000, "2026-01-05"), bill("done", 90000, "2026-01-28")] }), [], null, today);
  assert.equal(r.days, 26);
  assert.equal(r.leftover, 500000);
  assert.equal(r.perDay, 500000 / 26);
  assert.equal(r.leftToday, r.perDay);
});
test("spending today lowers today's number, not the daily share", () => {
  const b = base({ currentBalance: 260000, balanceSetAt: "2026-12-30T08:00:00" });
  const r = calculate(b, [buy(4000, "2026-12-30T12:00:00")], null, today);
  assert.equal(r.perDay, 10000); assert.equal(r.leftToday, 6000); assert.equal(r.balanceNow, 256000);
});
test("spending before the balance was typed isn't taken twice", () => {
  const b = base({ currentBalance: 260000, balanceSetAt: "2026-12-30T13:00:00" });
  const r = calculate(b, [buy(4000, "2026-12-30T12:00:00")], null, today);
  assert.equal(r.balanceNow, 260000); assert.equal(r.leftToday, 10000);
});
test("a bill that came due since the balance was set still comes off", () => {
  const b = base({ currentBalance: 360000, balanceSetAt: "2026-12-26T08:00:00", expenses: [bill("phone", 100000, "2026-01-28")] });
  const r = calculate(b, [], null, today);
  assert.equal(r.balanceNow, 260000); assert.equal(r.leftover, 260000);
});
test("a bill ticked as already paid isn't taken again", () => {
  const b = base({ currentBalance: 260000, balanceSetAt: "2026-12-30T08:00:00", balancePaidIds: ["phone"], expenses: [bill("phone", 100000, "2026-01-30")] });
  assert.equal(calculate(b, [], null, today).leftover, 260000);
});
test("card bill dates", () => {
  const prev = base({ cardPaymentDay: 14, cardClosingDay: 31 });
  assert.equal(ymd(cardDueDate(prev, "2026-12-30T10:00:00")), "2027-01-14");
  const same = base({ cardPaymentDay: 25, cardClosingDay: 11, cardClosingSameMonth: true });
  assert.equal(ymd(cardDueDate(same, "2026-12-11T10:00:00")), "2026-12-25");
  assert.equal(ymd(cardDueDate(same, "2026-12-12T10:00:00")), "2027-01-25");
});
test("credit due before payday counts now, once", () => {
  const b = base({ currentBalance: 260000, balanceSetAt: "2026-12-30T08:00:00", cardPaymentDay: 14 });
  const r = calculate(b, [buy(4000, "2026-12-30T12:00:00", "credit")], null, today);
  assert.equal(r.balanceNow, 260000); assert.equal(r.leftover, 256000); assert.equal(r.perDay, 10000); assert.equal(r.leftToday, 6000);
});
test("credit due after payday waits for that bill", () => {
  const b = base({ currentBalance: 260000, balanceSetAt: "2026-12-30T08:00:00", cardPaymentDay: 27, cardClosingDay: 31 });
  const r = calculate(b, [buy(4000, "2026-12-30T12:00:00", "credit")], null, today);
  assert.equal(r.leftToday, 10000); assert.equal(r.laterToday, 4000);
});
test("installments split across bills", () => {
  const b = base({ currentBalance: 260000, balanceSetAt: "2026-12-30T08:00:00", cardPaymentDay: 14 });
  const r = calculate(b, [buy(30000, "2026-12-30T12:00:00", "credit", { installments: 3 })], null, today);
  assert.deepEqual(r.cardBills.map((c) => [ymd(c.due), c.amount]), [["2027-01-14", 10000], ["2027-02-14", 10000], ["2027-03-14", 10000]]);
  assert.equal(r.leftToday, 0);
});
test("spending marked as a listed bill changes nothing", () => {
  const b = base({ currentBalance: 260000, balanceSetAt: "2026-12-30T08:00:00" });
  assert.equal(calculate(b, [buy(4000, "2026-12-30T12:00:00", "bill")], null, today).leftToday, 10000);
});
test("payday on the 31st recovers after February", () => {
  assert.equal(ymd(paydays(base({ anchorDate: "2027-01-31" }), D(2027, 3, 1)).next), "2027-03-31");
});
test("asks for a new balance once payday has passed", () => {
  assert.equal(calculate(base({ balanceSetAt: "2026-12-20T08:00:00" }), [], null, today).balanceIsOld, true);
  assert.equal(calculate(base({ balanceSetAt: "2026-12-26T08:00:00" }), [], null, today).balanceIsOld, false);
});
test("next month reads the same income and bills", () => {
  const b = base({ currentBalance: 260000, incomes: [{ id: "p", amount: 3100000, payDate: "2026-01-25", recurring: "monthly", currency: "KRW" }, { id: "q", amount: 50000, payDate: "2027-01-08", recurring: "none", currency: "KRW" }, { id: "r", amount: 7, payDate: "2027-02-08", recurring: "none", currency: "KRW" }],
    expenses: [bill("rent", 500000, "2026-01-05"), bill("today", 60000, "2026-12-30", "none"), bill("trip", 100, "2027-01-20", "none"), bill("later", 9, "2027-02-20", "none"), bill("skip", 80, "2026-01-07")], previewExpenseOverrides: { rent: { amount: 600000 } }, previewExcludedExpenseIds: ["skip"], cardPaymentDay: 14 });
  const r = calculateNextMonth(b, [buy(100000, "2026-12-30T12:00:00", "credit")], null, today);
  assert.deepEqual([r.income, r.out, r.days], [3150000, 700100, 31]);
  assert.equal(r.opening, 200000, "what's left on the 1st, after today's bill");
  assert.equal(calculateNextMonth({ ...b, previewLeftover: true }, [], null, today).income, 3350000);
});
test("spending in the same second as a balance update still counts", () => {
  const b = base({ currentBalance: 260000, balanceSetAt: "2026-12-30T08:00:00" });
  assert.equal(calculate(b, [buy(4000, "2026-12-30T08:00:00")], null, today).leftToday, 6000);
});
const salary = { id: "pay", name: "Salary", amount: 2600000, payDate: "2026-01-25", recurring: "monthly", currency: "KRW", category: "paycheck" };
test("listed pay starts the new pay period by itself", () => {
  const b = base({ currentBalance: 100000, balanceSetAt: "2026-12-20T08:00:00", incomes: [salary] });
  const r = calculate(b, [buy(40000, "2026-12-22T10:00:00")], null, today);
  assert.equal(r.balanceIsOld, false);
  assert.equal(r.balanceNow, 2660000);
  assert.deepEqual([r.newPay.amount, r.newPay.balance, r.newPay.paidIds], [2600000, 2660000, []]);
  assert.equal(r.perDay, 2660000 / 26, "pay due on the next payday isn't counted early");
});
test("on payday itself, pay can be marked as in the balance and isn't added twice", () => {
  const day = D(2026, 12, 25);
  const b = base({ currentBalance: 100000, balanceSetAt: "2026-12-20T08:00:00", incomes: [salary] });
  const r = calculate(b, [], null, day);
  assert.deepEqual([r.newPay.balance, r.newPay.paidIds, r.leftover], [2700000, ["pay"], 2700000]);
  const after = calculate({ ...b, currentBalance: 2700000, balanceSetAt: "2026-12-25T10:00:00", balancePaidIds: ["pay"] }, [], null, day);
  assert.deepEqual([after.leftover, after.newPay], [2700000, null]);
  assert.equal(calculate({ ...b, currentBalance: 2700000, balanceSetAt: "2026-12-25T10:00:00", balancePaidIds: ["pay"] }, [], null, today).leftover, 2700000);
});
test("other income doesn't count as pay", () => {
  const b = base({ currentBalance: 1, balanceSetAt: "2026-12-20T08:00:00", incomes: [{ ...salary, category: "side-hustle" }] });
  assert.equal(calculate(b, [], null, today).balanceIsOld, true);
});

test("left this week counts today, and spending comes straight off it", () => {
  // 30 December 2026 is a Wednesday: today plus Thursday, Friday and Saturday. 26 days to payday.
  const b = base({ currentBalance: 260000, balanceSetAt: "2026-12-30T08:00:00" });
  assert.equal(calculate(b, [], null, today).leftThisWeek, 40000);
  assert.equal(calculate(b, [buy(4000, "2026-12-30T12:00:00")], null, today).leftThisWeek, 36000);
});
test("going over today shrinks the rest of the week, and it never goes below zero", () => {
  const b = base({ currentBalance: 260000, balanceSetAt: "2026-12-30T08:00:00" });
  assert.equal(calculate(b, [buy(35000, "2026-12-30T12:00:00")], null, today).leftThisWeek, 27000); // 225,000 / 25 x 3
  assert.equal(calculate(b, [buy(300000, "2026-12-30T12:00:00")], null, today).leftThisWeek, 0);
});
test("on Saturday the week is just today, and payday cuts a week short", () => {
  const b = base({ currentBalance: 230000 });
  assert.equal(calculate(b, [], null, D(2027, 1, 2)).leftThisWeek, 10000);
  const soon = base({ currentBalance: 20000, scheduleMode: "manual", manualDate: "2027-01-01" });
  assert.equal(calculate(soon, [], null, today).leftThisWeek, 20000);
});

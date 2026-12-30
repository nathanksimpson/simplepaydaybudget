import test from "node:test";
import assert from "node:assert/strict";
import { matchBills, matchIncomes } from "../public/matching.js";
import { calculate } from "../public/calc.js";
const bill = (name, amount, dueDate) => ({ id: name, name, amount, dueDate, recurring: "monthly", currency: "KRW", category: "other" });
let n = 0;
const buy = (name, amount, day, o = {}) => ({ id: `s${(n += 1)}`, name, amount, currency: "KRW", spentAt: `2026-12-${day}T12:00:00`, method: "account", source: "alert", installments: 1, billId: "", category: "", ...o });
const netflix = bill("Netflix", 13500, "2026-01-28");
const phone = bill("Phone", 45000, "2026-01-28");
const run = (s, bills = [netflix, phone], payday = null) => matchBills(s, bills, payday);
const kinds = (r) => r.list.map((x) => x.method);

test("same name and amount near the due date is the bill, in Korean or English", () => {
  for (const name of ["NETFLIX.COM", "넷플릭스서비시스코리아"]) assert.deepEqual(kinds(run([buy(name, 13500, 27)])), ["bill"], name);
});
test("same amount only: asks instead of assuming", () => {
  const r = run([buy("Dinner place", 45000, 27)]);
  assert.deepEqual(kinds(r), ["account"]);
  assert.equal(r.ask[0].bill.id, "Phone");
});
test("same name, slightly different amount: asks", () => assert.equal(run([buy("Phone shop", 47000, 27)]).ask.length, 1));
test("same name, very different amount: ordinary purchase", () => assert.equal(run([buy("Phone shop", 900000, 27)]).ask.length, 0));
test("far from the due date: not the bill", () => {
  const r = run([buy("NETFLIX.COM", 13500, 10)]);
  assert.deepEqual([kinds(r)[0], r.ask.length], ["account", 0]);
});
test("a second charge in the same month still counts", () => {
  assert.deepEqual(kinds(run([buy("NETFLIX.COM", 13500, 28), buy("NETFLIX.COM", 13500, 27)])).sort(), ["account", "bill"]);
});
test("your answers stick", () => {
  assert.deepEqual(kinds(run([buy("NETFLIX.COM", 13500, 27, { billId: "none" })])), ["account"]);
  assert.deepEqual(kinds(run([buy("SKT", 45000, 27, { billId: "Phone" })])), ["bill"]);
});

const budget = { currentBalance: 300000, balanceSetAt: "2026-12-26T08:00:00", balancePaidIds: [], displayCurrency: "KRW", savingsGoalEnabled: false, savingsGoal: 0, scheduleMode: "recurring", recurrenceType: "monthly", anchorDate: "2026-06-05", interval: 1, incomes: [], expenses: [{ ...phone, dueDate: "2026-01-30" }], cardPaymentDay: 0, cardClosingDay: 31, cardClosingSameMonth: false };
const at = new Date(2026, 11, 28);
const total = (s, b = budget) => calculate(b, matchBills(s, b.expenses, new Date(2027, 0, 5)).list, null, at);
test("paying a bill early moves it out of the balance, without changing what's left", () => {
  const before = total([]);
  const after = total([buy("Phone", 45000, 27)]);
  assert.equal(before.leftover, 255000);
  assert.equal(after.leftover, 255000);
  assert.equal(after.balanceNow, 255000);
  assert.equal(after.upcoming.length, 0);
});
test("a bill paid before the balance was typed in isn't taken off again", () => {
  assert.equal(total([buy("Phone", 45000, 26, { spentAt: "2026-12-26T07:00:00" })]).leftover, 300000);
});

// ---------- deposits ----------
const T = (d, m = 12, y = 2026) => new Date(y, m - 1, d);
const pay = { id: "pay", name: "Salary", amount: 2600000, currency: "KRW", payDate: "2026-06-25", recurring: "monthly", category: "paycheck" };
const plan = (o = {}) => ({ currentBalance: 100000, displayCurrency: "KRW", savingsGoalEnabled: false, savingsGoal: 0, scheduleMode: "recurring", recurrenceType: "monthly", anchorDate: "2026-06-25", interval: 1, incomes: [pay], expenses: [], balanceSetAt: "2026-12-20T09:00:00", balancePaidIds: [], cardPaymentDay: 0, cardClosingDay: 31, cardClosingSameMonth: false, ...o });
const paidIn = (amount, day, o = {}) => buy("심슨어학원", amount, day, { method: "deposit", ...o });
const sums = (list, day, b = plan()) => calculate(b, matchIncomes(list, b.incomes).list, null, day);

test("a deposit raises the balance and isn't spending", () => {
  const r = sums([paidIn(50000, 21)], T(21));
  assert.deepEqual([r.balanceNow, r.spentToday], [150000, 0]);
});
test("a deposit from before the balance was typed in changes nothing", () => assert.equal(sums([paidIn(50000, 19)], T(21)).balanceNow, 100000));
test("pay is counted once, whether it lands early, on the day or late", () => {
  for (const day of [23, 25, 27]) {
    const r = sums([paidIn(2600000, day)], T(28));
    assert.equal(r.balanceNow, 2700000, `arrived on the ${day}th`);
    assert.equal(r.newPay.balance, 2700000);
  }
});
test("early pay waits for payday, so it isn't spent in the old pay period", () => assert.equal(sums([paidIn(2600000, 23)], T(23)).leftover, 100000));
test("pay with a different amount asks, then uses what really arrived", () => {
  const short = paidIn(2480000, 25);
  assert.equal(matchIncomes([short], [pay]).ask[0].bill.id, "pay");
  assert.equal(sums([{ ...short, billId: "pay" }], T(26)).balanceNow, 2580000);
  assert.equal(sums([{ ...short, billId: "none" }], T(26)).balanceNow, 5180000);
});
test("a small deposit near payday isn't mistaken for pay", () => assert.equal(matchIncomes([paidIn(50000, 25)], [pay]).ask.length, 0));
test("deposits never match bills, and purchases never match income", () => {
  assert.deepEqual(kinds(run([paidIn(13500, 27, { name: "NETFLIX.COM" })])), ["deposit"]);
  assert.deepEqual(kinds(matchIncomes([buy("Laptop", 2600000, 25)], [pay])), ["account"]);
});

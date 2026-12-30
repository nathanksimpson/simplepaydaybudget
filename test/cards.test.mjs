import test from "node:test";
import assert from "node:assert/strict";
import { calculate, calculateNextMonth, cardBills, cardPeriod, makeConvert, ymd } from "../public/calc.js";
import { matchBills } from "../public/matching.js";
const D = (y, m, d) => new Date(y, m - 1, d);
// Bill on the 14th, covering the calendar month before. Payday on the 25th. Today is 5 January.
const plan = (o = {}) => ({ currentBalance: 1000000, displayCurrency: "KRW", savingsGoalEnabled: false, savingsGoal: 0, scheduleMode: "recurring", manualDate: "", recurrenceType: "monthly", anchorDate: "2026-06-25", interval: 1, incomes: [], expenses: [], previewLeftover: false, previewExcludedExpenseIds: [], previewExpenseOverrides: {}, balanceSetAt: "2027-01-01T09:00:00", balancePaidIds: [], cardPaymentDay: 14, cardClosingDay: 31, cardClosingSameMonth: false, cardStatements: {}, ...o });
let n = 0;
const buy = (amount, spentAt, o = {}) => ({ id: `s${(n += 1)}`, name: "Shop", amount, spentAt: `${spentAt}T12:00:00`, method: "credit", currency: "KRW", installments: 1, billId: "", source: "alert", ...o });
const pay = (amount, day, o = {}) => buy(amount, day, { method: "cardpay", ...o });
const said = (amount, at = "2027-01-02T09:00:00") => ({ "2027-01-14": { amount, currency: "KRW", at } });
const run = (list, o, today = D(2027, 1, 5)) => calculate(plan(o), list, null, today);
const bill = (r, key = "2027-01-14") => r.cardBills.find((b) => b.key === key);

test("a bill knows which days it covers", () => {
  const show = (o, due) => Object.values(cardPeriod(plan(o), due)).map(ymd);
  assert.deepEqual(show({}, D(2027, 1, 14)), ["2026-12-01", "2026-12-31"]);
  assert.deepEqual(show({}, D(2027, 3, 14)), ["2027-02-01", "2027-02-28"]);
  assert.deepEqual(show({ cardPaymentDay: 25, cardClosingDay: 12, cardClosingSameMonth: true }, D(2027, 1, 25)), ["2026-12-13", "2027-01-12"]);
});
test("purchases on the first and last day land on the bill that covers them", () => {
  const r = run([buy(1000, "2026-12-01"), buy(2000, "2026-12-31"), buy(4000, "2027-01-01")]);
  assert.deepEqual([bill(r).tracked, bill(r, "2027-02-14").tracked], [3000, 4000]);
});
test("the bills still to come are always listed, even when empty", () => assert.deepEqual(run([]).cardBills.map((b) => b.key), ["2027-01-14", "2027-02-14"]));
test("your statement wins over the total", () => {
  const r = run([buy(300000, "2026-12-10")], { cardStatements: said(420000) });
  assert.equal(bill(r).remaining, 420000);
  assert.equal(r.leftover, 580000);
});
test("a total typed part-way through gets later purchases added on top", () => {
  const r = run([buy(10000, "2027-01-01"), buy(5000, "2027-01-04")], { cardStatements: { "2027-02-14": { amount: 200000, currency: "KRW", at: "2027-01-02T09:00:00" } } });
  assert.equal(bill(r, "2027-02-14").remaining, 205000);
});
test("the bank's payment settles the bill, once, even if the amount is a little different", () => {
  const list = [buy(300000, "2026-12-10"), pay(304500, "2027-01-14")];
  const r = run(list, {}, D(2027, 1, 15));
  assert.deepEqual([bill(r).settled, bill(r).remaining, r.balanceNow], [true, 0, 695500]);
});
test("a payment pushed back by a holiday still belongs to that bill", () => {
  const r = run([buy(300000, "2026-12-10"), pay(300000, "2027-01-18")], {}, D(2027, 1, 19));
  assert.deepEqual([bill(r).settled, r.balanceNow], [true, 700000]);
});
test("a payment already in the balance you typed isn't taken again", () => {
  const r = run([buy(300000, "2026-12-10"), pay(300000, "2027-01-14")], { balanceSetAt: "2027-01-15T09:00:00" }, D(2027, 1, 16));
  assert.equal(r.balanceNow, 1000000);
});
test("paying some early leaves the rest", () => {
  const r = run([buy(300000, "2026-12-10"), pay(100000, "2027-01-04")]);
  assert.deepEqual([bill(r).remaining, r.balanceNow, r.leftover], [200000, 900000, 700000]);
});
test("after one bill is settled, the next payment goes to the next bill", () => {
  const r = run([buy(300000, "2026-12-10"), buy(50000, "2027-01-03"), pay(300000, "2027-01-14"), pay(20000, "2027-01-16")], {}, D(2027, 1, 17));
  assert.deepEqual([bill(r).paid, bill(r, "2027-02-14").paid], [300000, 20000]);
});
test("paying the card isn't spending", () => assert.equal(run([pay(100000, "2027-01-05")]).spentToday, 0));
test("with no card dates set, a card payment changes nothing", () => assert.equal(run([pay(100000, "2027-01-05")], { cardPaymentDay: 0 }).balanceNow, 1000000));
test("installments show up on each bill with their share", () => {
  const bills = cardBills(plan(), [buy(300000, "2026-12-10", { installments: 3 })], makeConvert(null, "KRW"), D(2027, 1, 5));
  assert.deepEqual([...bills.values()].map((b) => [b.key, b.tracked, b.items[0]?.part]), [["2027-01-14", 100000, 1], ["2027-02-14", 100000, 2], ["2027-03-14", 100000, 3]]);
});
test("a listed bill charged to the card leaves with the card bill, and only once", () => {
  const netflix = { id: "nf", name: "Netflix", amount: 13500, dueDate: "2026-01-06", recurring: "monthly", currency: "KRW", category: "subscriptions" };
  const o = { expenses: [netflix] };
  assert.equal(run([], o).leftover, 986500); // not charged yet: kept aside
  const list = matchBills([buy(13500, "2027-01-04", { name: "NETFLIX.COM" })], o.expenses, D(2027, 1, 25)).list;
  const r = run(list, o);
  assert.deepEqual([r.leftover, bill(r, "2027-02-14").remaining], [1000000, 13500]);
  // Next month lists Netflix itself, so the card bill there leaves it out.
  assert.equal(calculateNextMonth(plan(o), list, null, D(2027, 1, 5)).out, 13500);
});

// ---------- paying certain purchases early ----------
test("ticked purchases are marked as paid and the rest is left", () => {
  const [tv, bag] = [buy(200000, "2026-12-10"), buy(50000, "2026-12-12")];
  const b = bill(run([tv, bag, pay(200000, "2027-01-04", { billId: "2027-01-14", covers: [tv.id] })]));
  assert.deepEqual([[...b.covered], b.remaining], [[tv.id], 50000]);
});
test("paying one installment early only covers that month", () => {
  const sofa = buy(300000, "2026-12-10", { installments: 3 });
  const r = run([sofa, pay(100000, "2027-01-04", { billId: "2027-01-14", covers: [sofa.id] })]);
  assert.deepEqual([bill(r).settled, bill(r, "2027-02-14").covered.size, bill(r, "2027-02-14").remaining], [true, 0, 100000]);
});
test("a total typed after paying early already has it taken off", () => {
  const list = [buy(300000, "2026-12-10"), pay(100000, "2027-01-02")];
  assert.equal(bill(run(list, { cardStatements: said(200000, "2027-01-03T09:00:00") })).remaining, 200000);
  assert.equal(bill(run(list, { cardStatements: said(300000, "2027-01-01T09:00:00") })).remaining, 200000);
});

// Bills charged to a credit card leave the account with the card bill, not on their own date.
import test from "node:test";
import assert from "node:assert/strict";
import { calculate, calculateNextMonth, makeConvert, timesNextMonth, ymd } from "../public/calc.js";
import { matchBills } from "../public/matching.js";
import { cleanBudget } from "../public/data.js";
import { fakeD1, newDb } from "./fake-d1.mjs";

globalThis.fetch = async () => new Response("");
const D = (y, m, d) => new Date(y, m - 1, d);
const rates = { USD: 1, KRW: 1450 };
const convert = (amount, from, to) => makeConvert(rates, to)(amount, from);
// Card bill on the 12th for the calendar month before. Paid on the 25th. Today is 2 January.
const today = D(2027, 1, 2);
const due = (id, name, amount, dueDate, o = {}) => ({ id, name, amount, currency: "KRW", dueDate, recurring: "monthly", category: "other", paidWith: "credit", ...o });
const netflix = due("n", "Netflix", 17000, "2026-11-10");
const gas = due("g", "Gas", 60000, "2026-11-20");
const claude = due("c", "Claude", 20, "2026-11-15", { currency: "USD" });
const rent = due("r", "Rent", 500000, "2026-11-05", { paidWith: "account" });
const plan = (o = {}) => ({ currentBalance: 1000000, displayCurrency: "KRW", savingsGoalEnabled: false, savingsGoal: 0, scheduleMode: "recurring", manualDate: "", recurrenceType: "monthly", anchorDate: "2026-06-25", interval: 1, incomes: [], expenses: [netflix], previewLeftover: false, previewExcludedExpenseIds: [], previewExpenseOverrides: {}, balanceSetAt: "2027-01-01T09:00:00", balancePaidIds: [], cardPaymentDay: 12, cardClosingDay: 31, cardClosingSameMonth: false, cardStatements: {}, ...o });
let n = 0;
const buy = (name, amount, spentAt, o = {}) => ({ id: `s${(n += 1)}`, name, amount, spentAt: `${spentAt}T12:00:00`, method: "credit", currency: "KRW", installments: 1, billId: "", source: "alert", ...o });
const go = (o, list = [], day = today) => { const b = plan(o); const m = matchBills(list, b.expenses, D(2027, 1, 25), false, convert); return { ...calculate(b, m.list, rates, day), ask: m.ask, list: m.list, b }; };
const bill = (r, key) => r.cardBills.find((b) => b.key === key);

test("a card bill collects the bills charged in its month", () => {
  const r = go();
  assert.deepEqual([bill(r, "2027-01-12").expected.map((e) => ymd(e.day)), bill(r, "2027-02-12").expected.map((e) => ymd(e.day))], [["2026-12-10"], ["2027-01-10"]]);
  assert.deepEqual(r.upcoming.map((e) => [e.kind, ymd(e.day), e.amount]), [["card", "2027-01-12", 17000]]);
  assert.equal(r.leftover, 983000);
});
test("the charge date passing takes nothing from the account; the card's due date does", () => {
  assert.equal(go({}, [], D(2027, 1, 11)).balanceNow, 1000000);
  assert.equal(go({}, [], D(2027, 1, 13)).balanceNow, 983000);
});
test("a bill paid from the bank account works as before", () => {
  assert.deepEqual(go({ expenses: [rent] }).upcoming.map((e) => [e.kind, ymd(e.day)]), [["bill", "2027-01-05"]]);
});
test("without card dates it still counts on its own date", () => {
  assert.deepEqual(go({ cardPaymentDay: 0 }).upcoming.map((e) => [e.kind, ymd(e.day)]), [["bill", "2027-01-10"]]);
});
test("the real charge replaces the expected one", () => {
  const r = go({}, [buy("NETFLIX.COM", 17000, "2027-01-10")], D(2027, 1, 11));
  const b = bill(r, "2027-02-12");
  assert.deepEqual([b.amount, b.tracked, b.expected.length, r.spentToday], [17000, 17000, 0, 0]);
});
test("a charge that comes late still replaces it, even on the next card bill", () => {
  const late = due("l", "Netflix", 17000, "2026-11-30");
  const r = go({ expenses: [late] }, [buy("Netflix", 17000, "2027-01-02")]);
  assert.deepEqual([bill(r, "2027-01-12").amount, bill(r, "2027-02-12").tracked], [0, 17000]);
});
test("paid from the account this once: it comes off the balance, and off the card bill", () => {
  const r = go({}, [buy("Netflix", 17000, "2027-01-10", { method: "account" })], D(2027, 1, 11));
  assert.deepEqual([r.balanceNow, bill(r, "2027-02-12").amount], [983000, 0]);
});
test("a different amount is asked about once, then recognised", () => {
  const first = buy("서울도시가스", 71000, "2026-12-20");
  assert.equal(go({ expenses: [gas] }, [buy("Gas", 71000, "2026-12-20")]).ask.length, 1);
  const r = go({ expenses: [gas] }, [buy("서울도시가스", 52000, "2027-01-20"), { ...first, billId: "g" }], D(2027, 1, 21));
  assert.deepEqual([r.ask.length, bill(r, "2027-02-12").amount, bill(r, "2027-02-12").expected.length], [0, 52000, 0]);
});
test("a shop you've named is still asked about when the price is nothing like it", () => {
  const r = go({ expenses: [gas] }, [buy("서울도시가스", 400000, "2027-01-20"), buy("서울도시가스", 71000, "2026-12-20", { billId: "g" })], D(2027, 1, 21));
  assert.equal(bill(r, "2027-02-12").amount, 460000);
});
test("a dollar bill is recognised when it's charged in won", () => {
  const r = go({ expenses: [claude] }, [buy("ANTHROPIC", 29500, "2027-01-15")], D(2027, 1, 16));
  assert.deepEqual([r.ask.length, bill(r, "2027-02-12").amount, bill(r, "2027-01-12").amount], [0, 29500, 29000]);
  assert.equal(go({ expenses: [claude] }, [buy("ANTHROPIC", 45000, "2027-01-15")], D(2027, 1, 16)).ask.length, 1);
});
test("an ordinary purchase of about the same value is never taken for a dollar bill", () => {
  const r = go({ expenses: [claude] }, [buy("이마트", 29000, "2027-01-15")], D(2027, 1, 16));
  assert.deepEqual([r.ask.length, bill(r, "2027-02-12").amount], [0, 58000]);
});
test("no exchange rate yet: says so instead of guessing", () => {
  const r = calculate(plan({ expenses: [claude] }), [], null, today);
  assert.deepEqual([r.missing, r.leftover], [["USD"], 1000000]);
});
test("a total from your card already has the earlier bills in it", () => {
  const final = go({ cardStatements: { "2027-01-12": { amount: 300000, currency: "KRW", at: "2027-01-02T09:00:00" } } });
  assert.equal(bill(final, "2027-01-12").amount, 300000);
  const partly = go({ expenses: [netflix, gas], cardStatements: { "2027-02-12": { amount: 90000, currency: "KRW", at: "2027-01-15T09:00:00" } } }, [], D(2027, 1, 15));
  assert.deepEqual([bill(partly, "2027-02-12").amount, bill(partly, "2027-02-12").expected.map((e) => e.bill.id)], [150000, ["g"]]);
});
test("one payment settles the card bill, expected bills and all", () => {
  const r = go({}, [buy("Card bill payment", 17000, "2027-01-12", { method: "cardpay" })], D(2027, 1, 13));
  assert.deepEqual([r.balanceNow, bill(r, "2027-01-12").settled], [983000, true]);
});

const next = (o, list = []) => { const b = plan(o); return calculateNextMonth(b, matchBills(list, b.expenses, D(2027, 1, 25), false, convert).list, rates, today); };
test("next month pays for this month's card bills", () => {
  const once = due("o", "New sub", 9000, "2027-02-03"); // charged in February, so paid in March
  const r = next({ expenses: [netflix, rent, once] });
  assert.deepEqual([r.out, r.card, timesNextMonth(once, "dueDate", today, plan())], [517000, 0, 0]);
});
test("next month adds other card purchases once, and uses the real charge", () => {
  const r = next({}, [buy("Netflix", 17000, "2027-01-10"), buy("Emart", 30000, "2027-01-02")]);
  assert.deepEqual([r.out, r.card], [47000, 30000]);
  const more = next({ expenses: [gas] }, [buy("서울도시가스", 71000, "2027-01-20", { billId: "g" })]);
  assert.deepEqual([more.out, more.card], [71000, 11000]);
});
test("next month: unticking leaves only that bill out, and paying early lowers the total", () => {
  assert.equal(next({ expenses: [netflix, gas], previewExcludedExpenseIds: ["g"] }).out, 17000);
  const r = next({}, [buy("Netflix", 17000, "2027-01-05"), buy("x", 17000, "2027-01-02", { method: "cardpay", billId: "2027-02-12" })]);
  assert.equal(r.out, 0);
});

test("saved, sent back, and kept when an older copy of the page saves without it", async () => {
  const db = newDb();
  const { default: worker } = await import("../server/index.js?card");
  const env = { DB: fakeD1(db), SESSION_SECRET: "x", OPEN_SIGNUPS: "true" };
  let cookie = "";
  const call = async (method, path, body) => {
    const r = await worker.fetch(new Request(`https://payday.test${path}`, { method, body: body && JSON.stringify(body), headers: { origin: "https://payday.test", "cf-connecting-ip": "1.1.1.1", "user-agent": "x", cookie } }), env);
    if (r.headers.getSetCookie().length) cookie = r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
    return r.json();
  };
  await call("POST", "/api/register", { email: "me@example.com", password: "correct horse 9" });
  const { budget: extra } = await call("POST", "/api/budgets", { name: "Dating" });
  for (const q of ["", `?budget=${extra.id}`]) {
    const data = cleanBudget(plan({ expenses: [netflix, rent] }));
    assert.equal((await call("PUT", `/api/budget${q}`, data)).ok, true);
    const how = async () => (await call("GET", `/api/budget${q}`)).expenses.map((b) => b.paidWith);
    assert.deepEqual(await how(), ["credit", "account"]);
    await call("PUT", `/api/budget${q}`, { ...data, expenses: data.expenses.map(({ paidWith, ...b }) => b) });
    assert.deepEqual(await how(), ["credit", "account"]);
  }
  assert.equal(cleanBudget({ expenses: [{ name: "Old", amount: 1 }] }).expenses[0].paidWith, "account");
});
test("a charge you link by hand counts once, even well off its usual date, and is known next month", () => {
  const phone = due("p", "Phone", 45000, "2026-11-08");
  const linked = buy("KT통신요금", 48300, "2027-01-20", { billId: "p" });
  const r = go({ expenses: [phone] }, [linked], D(2027, 1, 21));
  assert.deepEqual([bill(r, "2027-02-12").amount, bill(r, "2027-02-12").expected.length], [48300, 0]);
  const later = go({ expenses: [phone] }, [buy("KT통신요금", 51000, "2027-02-08"), linked], D(2027, 2, 9));
  assert.deepEqual([later.ask.length, bill(later, "2027-03-12").amount], [0, 51000]);
});

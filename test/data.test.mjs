import test from "node:test";
import assert from "node:assert/strict";
import { categories, cleanBudget, syncPayday } from "../public/data.js";
const old = () => ({
  displayCurrency: "KRW", currentBalance: 1,
  billGroups: [{ id: "g1", name: "Monthly" }, { id: "g2", name: "subscriptions" }, { id: "g3", name: "Unused" }],
  customExpenseCategories: [{ id: "c1", name: "Wedding", color: "#be123c" }],
  expenses: [
    { id: "a", name: "Rent", amount: 1, category: "housing", groupId: "g1" },
    { id: "b", name: "Fund", amount: 2, category: "c1", groupId: "g1" },
    { id: "c", name: "Gym", amount: 3, category: "other", groupId: "g1" },
    { id: "d", name: "Netflix", amount: 4, category: "other", groupId: "g2" },
    { id: "e", name: "Odd", amount: 5, category: "other" },
  ],
  previewExpenses: [{ id: "f", name: "Trip", amount: 6, category: "other", groupId: "g1" }],
});
test("groups become categories without unsorting anything", () => {
  const b = cleanBudget(old());
  assert.deepEqual(b.expenses.map((x) => x.category), ["housing", "c1", "g1", "subscriptions", "other", "g1"]);
  assert.deepEqual(b.customExpenseCategories.map((c) => c.name), ["Wedding", "Monthly"]);
  assert.notEqual(b.customExpenseCategories[1].color, "#be123c");
  assert.deepEqual(b.expenses.slice(0, 5).map((x) => [x.name, x.amount]), old().expenses.map((x) => [x.name, x.amount]));
  assert.equal(categories(b, "expense")[0].name, "Monthly");
});
test("running it again changes nothing", () => {
  const once = cleanBudget(old());
  assert.deepEqual(cleanBudget(once), once);
});

const day = new Date(2026, 11, 30);
const schedule = { displayCurrency: "KRW", currentBalance: 5, scheduleMode: "recurring", recurrenceType: "monthly", anchorDate: "2026-06-25", interval: 1 };
test("an old payday becomes your pay, using the amount typed for next month", () => {
  const b = cleanBudget({ ...schedule, previewIncomes: [{ id: "n", name: "Salary", amount: 2600000, category: "paycheck" }] }, day);
  assert.deepEqual(b.incomes.map(({ id, ...i }) => i), [{ name: "Salary", amount: 2600000, currency: "KRW", recurring: "monthly", payDate: "2026-06-25", category: "paycheck" }]);
  assert.deepEqual([b.scheduleMode, b.anchorDate, b.recurrenceType], ["recurring", "2026-06-25", "monthly"]);
  assert.equal(cleanBudget(schedule, day).incomes[0].amount, 0);
  assert.equal(cleanBudget(b, day).incomes.length, 1, "only once");
});
test("next month's one-offs move into the normal lists, dated in that month", () => {
  const b = cleanBudget({ ...schedule, previewIncomes: [{ name: "Gift", amount: 5, category: "other" }], previewExpenses: [{ name: "Trip", amount: 9 }], previewStartingBalance: 100, previewExcludedExpenseIds: ["x"] }, day);
  assert.deepEqual(b.expenses.map((e) => [e.name, e.dueDate, e.recurring]), [["Trip", "2027-01-31", "none"]]);
  assert.deepEqual(b.incomes.map((e) => [e.name, e.payDate]), [["Pay", "2026-06-25"], ["Gift", "2027-01-31"]]);
  assert.deepEqual([b.previewIncomes, b.previewExpenses, b.previewLeftover, b.previewExcludedExpenseIds, b.previewMonth], [[], [], true, ["x"], "2027-01"]);
});
test("changes made for one month don't carry into the next", () => {
  const b = cleanBudget({ ...schedule, previewMonth: "2027-01", previewLeftover: true, previewExcludedExpenseIds: ["x"], previewExpenseOverrides: { y: { amount: 1 } } }, new Date(2027, 0, 3));
  assert.deepEqual([b.previewLeftover, b.previewExcludedExpenseIds, b.previewExpenseOverrides, b.previewMonth], [false, [], {}, "2027-02"]);
});
test("payday follows the first paycheck, and nothing else", () => {
  const b = cleanBudget({ displayCurrency: "KRW", currentBalance: 1, incomes: [{ name: "Tutoring", amount: 1, payDate: "2027-01-03", recurring: "weekly", category: "side-hustle" }, { name: "Pay", amount: 1, payDate: "2027-01-10", recurring: "biweekly", category: "paycheck" }] }, day);
  assert.deepEqual([b.anchorDate, b.recurrenceType], ["2027-01-10", "biweekly"]);
  b.incomes.pop();
  assert.equal(syncPayday(b).anchorDate, "");
  assert.equal(cleanBudget(b, day).incomes.length, 1);
});

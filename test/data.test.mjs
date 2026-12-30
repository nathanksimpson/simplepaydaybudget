import test from "node:test";
import assert from "node:assert/strict";
import { categories, cleanBudget } from "../public/data.js";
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
  assert.deepEqual(b.expenses.map((x) => x.category), ["housing", "c1", "g1", "subscriptions", "other"]);
  assert.equal(b.previewExpenses[0].category, "g1");
  assert.deepEqual(b.customExpenseCategories.map((c) => c.name), ["Wedding", "Monthly"]);
  assert.notEqual(b.customExpenseCategories[1].color, "#be123c");
  assert.deepEqual(b.expenses.map((x) => [x.name, x.amount]), old().expenses.map((x) => [x.name, x.amount]));
  assert.equal(categories(b, "expense")[0].name, "Monthly");
});
test("running it again changes nothing", () => {
  const once = cleanBudget(old());
  assert.deepEqual(cleanBudget(once), once);
});

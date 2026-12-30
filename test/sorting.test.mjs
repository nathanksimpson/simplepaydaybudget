import test from "node:test";
import assert from "node:assert/strict";
import { makeSorter, monthSummary, repeats } from "../public/sorting.js";
const known = new Set(["eating-out", "food", "shopping", "transport", "fun", "health", "subscriptions", "utilities", "c1"]);
const buy = (name, amount = 1000, o = {}) => ({ name, amount, currency: "KRW", spentAt: "2026-12-10T12:00:00", method: "account", source: "typed", category: "", ...o });
test("guesses common shops", () => {
  const sort = makeSorter([], known);
  const want = { "스타벅스 잠실점": "eating-out", "CU 문정점": "food", "이마트24": "food", "쿠팡": "shopping", "쿠팡이츠": "eating-out", "NETFLIX.COM": "subscriptions", "티머니": "transport", "온누리약국": "health", "Focus Books": "", "": "" };
  for (const [name, id] of Object.entries(want)) assert.equal(sort(buy(name)), id, name);
});
test("your choice beats the guess, for every branch of the shop", () => {
  const sort = makeSorter([buy("스타벅스 강남점", 1, { category: "c1" })], known);
  assert.equal(sort(buy("스타벅스 잠실점")), "c1");
});
test("newest choice wins, and a deleted category is ignored", () => {
  assert.equal(makeSorter([buy("Kim", 1, { category: "fun" }), buy("Kim", 1, { category: "food" })], known)(buy("Kim")), "fun");
  assert.equal(makeSorter([buy("Kim", 1, { category: "gone" })], known)(buy("Kim")), "");
});
test("repeats: typed twice or more, never card alerts", () => {
  const r = repeats([buy("Lunch", 9000), buy("lunch", 9000), buy("Bus", 1500), buy("CU", 2000, { source: "alert" }), buy("CU", 2000, { source: "alert" })], "2026-10-01");
  assert.deepEqual(r.map((x) => [x.name, x.times]), [["Lunch", 2]]);
});
test("month totals leave out listed bills and other months", () => {
  const s = monthSummary([buy("CU", 3000), buy("쿠팡", 5000), buy("Rent", 9, { method: "bill" }), buy("CU", 7, { spentAt: "2026-11-30T10:00:00" })], "2026-12", makeSorter([], known), (a) => a);
  assert.equal(s.total, 8000);
  assert.deepEqual(s.groups.map((g) => g.id), ["shopping", "food"]);
});

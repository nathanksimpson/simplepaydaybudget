// Spots purchases that are really a bill you've already listed, so they aren't counted twice.
// Same shop and same amount: treated as the bill. Only one of those agrees: ask, never assume,
// because wrongly hiding a purchase would make today's number too high.
import { addDays, daysBetween, occurrences, parseYMD, ymd } from "./calc.js";
import { squash } from "./sorting.js";

const DAYS_APART = 6;
// The same company often appears under a Korean and an English name.
const SAME = [["넷플릭스", "netflix"], ["유튜브", "youtube"], ["애플", "apple", "icloud", "아이클라우드"], ["anthropic", "claude"], ["openai", "chatgpt"], ["스포티파이", "spotify"], ["디즈니", "disney"], ["구글", "google"], ["쿠팡와우", "coupangwow"]];

export function sameName(a, b) {
  const x = squash(a);
  const y = squash(b);
  if (x.length < 2 || y.length < 2) return false;
  if (x.includes(y) || y.includes(x)) return true;
  return SAME.some((names) => names.some((n) => x.includes(n)) && names.some((n) => y.includes(n)));
}

// billId on a purchase: "" = not decided, "none" = you said it isn't a bill, otherwise the bill's id.
// Returns the same purchases, with matched ones marked as method "bill", plus the ones to ask about.
export function matchBills(spending, bills, payday) {
  const taken = new Set(); // one purchase can pay one due date
  const result = new Map();
  const ask = [];
  const settle = (item, bill, day, auto) => {
    taken.add(`${bill.id}|${ymd(day)}`);
    result.set(item.id, { ...item, method: "bill", paidWith: item.method, bill, billDay: ymd(day), auto });
  };
  const nearest = (item, bill) => {
    const spent = parseYMD(item.spentAt);
    return occurrences(bill.dueDate, bill.recurring, addDays(spent, -DAYS_APART), addDays(spent, DAYS_APART + 1))
      // A due date after payday belongs to the next pay period, but this money has gone now.
      .filter((d) => !taken.has(`${bill.id}|${ymd(d)}`) && !(payday && d >= payday))
      .sort((a, b) => Math.abs(daysBetween(spent, a)) - Math.abs(daysBetween(spent, b)))[0];
  };
  const oldestFirst = [...spending].reverse().filter((s) => s.method !== "bill" && s.billId !== "none" && s.installments <= 1);
  for (const item of oldestFirst) { // what you've confirmed goes first
    const bill = item.billId && bills.find((b) => b.id === item.billId);
    const day = bill && nearest(item, bill);
    if (day) settle(item, bill, day, false);
  }
  for (const item of oldestFirst) {
    if (item.billId || result.has(item.id)) continue;
    const near = bills.filter((b) => b.currency === item.currency && b.amount > 0)
      .map((bill) => ({ bill, name: sameName(item.name, bill.name), amount: bill.amount === item.amount }))
      .filter((m) => m.name || (m.amount && item.source === "alert"))
      .map((m) => ({ ...m, day: nearest(item, m.bill) }))
      .filter((m) => m.day);
    const sure = near.find((m) => m.name && m.amount);
    if (sure) { settle(item, sure.bill, sure.day, true); continue; }
    // A shop with a bill's name but a very different price is more likely an ordinary purchase.
    const maybe = near.find((m) => m.amount) || near.find((m) => m.name && item.amount > m.bill.amount * 0.5 && item.amount < m.bill.amount * 2);
    if (maybe) ask.push({ item, bill: maybe.bill });
  }
  return { list: spending.map((s) => result.get(s.id) || s), ask: ask.reverse() };
}

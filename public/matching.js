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
// Deposits work the same way against your listed income, but the amount alone is enough there:
// counting your pay twice would make today's number far too high.
export function matchIncomes(list, incomes) {
  const deposits = list.filter((s) => s.method === "deposit");
  const { list: matched, ask } = matchBills(deposits, incomes.map((i) => ({ ...i, dueDate: i.payDate })), null, true);
  const found = new Map(matched.map((s) => [s.id, s]));
  return { list: list.map((s) => found.get(s.id) || s), ask };
}
// A charge on a bill you pay by card can also be in another currency, or a different amount each month.
// Once you've said a shop is that bill, the next charge from it is recognised without asking.
export function matchBills(spending, bills, payday, income = false, convert = null) {
  const taken = new Set(); // one purchase can pay one due date
  const result = new Map();
  const ask = [];
  const settle = (item, bill, day, auto) => {
    taken.add(`${bill.id}|${ymd(day)}`);
    result.set(item.id, { ...item, method: "bill", paidWith: item.method === "moved" ? "account" : item.method, bill, billDay: ymd(day), auto });
  };
  const byCard = (item, bill) => !income && item.method === "credit" && bill.paidWith === "credit";
  const told = new Set(spending.filter((s) => s.billId && s.name).map((s) => `${s.billId}|${squash(s.name)}`));
  const compare = (item, bill) => {
    const same = bill.currency === item.currency;
    const listed = same ? bill.amount : byCard(item, bill) && convert ? convert(bill.amount, bill.currency, item.currency) : null;
    if (!listed) return null;
    const known = byCard(item, bill) && told.has(`${bill.id}|${squash(item.name)}`);
    const close = item.amount > listed * 0.5 && item.amount < listed * 2;
    return {
      bill, close, known,
      name: known || sameName(item.name, bill.name),
      // Exchange rates and card fees move the amount a little.
      amount: same ? bill.amount === item.amount : Math.abs(item.amount - listed) <= listed * 0.08,
      exact: same,
    };
  };
  const nearest = (item, bill, apart = DAYS_APART) => {
    const spent = parseYMD(item.spentAt);
    return occurrences(bill.dueDate, bill.recurring, addDays(spent, -apart), addDays(spent, apart + 1))
      // A due date after payday belongs to the next pay period, but this money has gone now.
      .filter((d) => !taken.has(`${bill.id}|${ymd(d)}`) && !(payday && d >= payday && !byCard(item, bill)))
      .sort((a, b) => Math.abs(daysBetween(spent, a)) - Math.abs(daysBetween(spent, b)))[0];
  };
  const oldestFirst = [...spending].reverse().filter((s) => s.method !== "bill" && s.method !== "cardpay" && (s.method === "deposit") === income && s.billId !== "none" && s.installments <= 1);
  for (const item of oldestFirst) { // what you've confirmed goes first
    const bill = item.billId && bills.find((b) => b.id === item.billId);
    // You said so yourself, so a card charge can be further from its usual date.
    const day = bill && (nearest(item, bill) || (byCard(item, bill) && nearest(item, bill, 15)));
    if (day) settle(item, bill, day, false);
  }
  for (const item of oldestFirst) {
    if (item.billId || result.has(item.id)) continue;
    const near = bills.filter((b) => b.amount > 0).map((bill) => compare(item, bill)).filter(Boolean)
      .filter((m) => (income ? m.close : m.name || (m.amount && m.exact && item.source === "alert")))
      .map((m) => ({ ...m, day: nearest(item, m.bill) }))
      .filter((m) => m.day);
    const sure = near.find((m) => (m.name || income) && (m.amount || (m.known && m.close)));
    if (sure) { settle(item, sure.bill, sure.day, true); continue; }
    // A shop with a bill's name but a very different price is more likely an ordinary purchase.
    const maybe = near.find((m) => m.amount) || near.find((m) => (m.name || income) && m.close);
    if (maybe) ask.push({ item, bill: maybe.bill });
  }
  return { list: spending.map((s) => result.get(s.id) || s), ask: ask.reverse() };
}

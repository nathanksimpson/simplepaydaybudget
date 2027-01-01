// Works out which category each purchase belongs to, and which purchases to offer as one-tap buttons.
// Order of trust: what you chose for this purchase, what you chose for the same shop before, then a guess.

export const squash = (name) => String(name || "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
// "스타벅스 잠실점" and "스타벅스 강남점" share a first word, so sorting one branch sorts them all.
const firstWord = (name) => {
  const word = squash(String(name || "").trim().split(/\s+/)[0]);
  return word.length >= 2 ? word : "";
};

const GUESSES = [
  ["eating-out", /스타벅스|투썸|이디야|메가커피|메가엠지씨|컴포즈|빽다방|할리스|커피|카페|coffee|cafe|starbucks|식당|김밥|분식|치킨|피자|버거|맥도날드|롯데리아|써브웨이|배달의민족|배민|우아한형제들|요기요|쿠팡이츠|파리바게뜨|뚜레쥬르|베이커리|lunch|dinner|breakfast|brunch|restaurant/i],
  ["food", /이마트|emart|홈플러스|롯데마트|하나로마트|코스트코|costco|gs\s?25|gs25|\bcu\b|씨유|세븐일레븐|7-?eleven|미니스톱|마켓컬리|컬리|편의점|마트|슈퍼|grocer/i],
  ["transport", /티머니|tmoney|t-money|캐시비|카카오\s?t|카카오모빌리티|택시|taxi|지하철|subway|버스|\bbus\b|코레일|korail|ktx|srt|주유|주차|parking|쏘카/i],
  ["shopping", /쿠팡|coupang|올리브영|olive young|다이소|daiso|무신사|네이버페이|11번가|지마켓|g마켓|옥션|유니클로|uniqlo|알리|amazon|백화점|아울렛/i],
  ["subscriptions", /넷플릭스|netflix|유튜브|youtube|spotify|디즈니|disney|티빙|웨이브|apple\.com|icloud|openai|anthropic|claude|google/i],
  ["health", /약국|pharmacy|병원|의원|치과|한의원|안과|clinic|hospital|dentist|gym|헬스/i],
  ["fun", /cgv|메가박스|롯데시네마|노래방|pc방|피시방|스팀|steam|볼링|cinema|movie/i],
  ["utilities", /skt|kt통신|lg\s?u|한국전력|한전|도시가스|수도/i],
];

// Returns a function: purchase -> category id, or "" when nobody knows yet.
export function makeSorter(spending, known) {
  const bySameName = new Map();
  const byFirstWord = new Map();
  for (const item of spending) { // newest first, so your latest choice wins
    if (!item.category || !known.has(item.category)) continue;
    const name = squash(item.name);
    const word = firstWord(item.name);
    if (name && !bySameName.has(name)) bySameName.set(name, item.category);
    if (word && !byFirstWord.has(word)) byFirstWord.set(word, item.category);
  }
  return (item) => {
    if (item.category && known.has(item.category)) return item.category;
    return bySameName.get(squash(item.name)) || byFirstWord.get(firstWord(item.name))
      || GUESSES.find(([, words]) => words.test(item.name || ""))?.[0] || "";
  };
}

// Things typed at least twice with the same amount in the last 90 days. Card alerts add themselves,
// so offering those as buttons would only invite counting them twice.
export function repeats(spending, sinceDate, limit = 4) {
  const seen = new Map();
  for (const item of spending) {
    if (item.source !== "typed" || !item.name || item.method === "bill" || item.method === "deposit" || item.method === "cardpay" || item.method === "moved" || item.spentAt < sinceDate) continue;
    const key = `${squash(item.name)}|${item.amount}|${item.currency}`;
    const entry = seen.get(key);
    if (entry) entry.times += 1;
    else seen.set(key, { ...item, times: 1 });
  }
  return [...seen.values()].filter((e) => e.times >= 2).sort((a, b) => b.times - a.times).slice(0, limit);
}

// One month of spending, grouped by category, biggest first.
export function monthSummary(spending, month, sorter, convert, untilDay = 31) {
  const groups = new Map();
  let total = 0;
  for (const item of spending) {
    if (!item.spentAt.startsWith(month) || item.method === "bill" || item.method === "deposit" || item.method === "cardpay" || item.method === "moved" || Number(item.spentAt.slice(8, 10)) > untilDay) continue;
    const value = convert(item.amount, item.currency) ?? 0;
    const id = sorter(item);
    const group = groups.get(id) || { id, amount: 0, items: [] };
    group.amount += value;
    group.items.push(item);
    groups.set(id, group);
    total += value;
  }
  return { total, groups: [...groups.values()].sort((a, b) => b.amount - a.amount) };
}

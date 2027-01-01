// Reads one Korean card payment alert (text message or app notification) and pulls out the facts.
// Pure function: no database, no network, so it's easy to test (see test/alerts.test.mjs).
// `nowLocal` is Korean local time as "YYYY-MM-DDTHH:MM:SS".

const pad = (n) => String(n).padStart(2, "0");

// Amounts that are not the purchase itself: running totals, balances and limits.
const NOT_THE_PURCHASE = /(누적|잔액|한도|이용가능|결제예정|총액|합계|포인트|적립|할인)\s*(금액)?\s*[:：]?\s*[-+]?[\d,]+(\.\d+)?\s*원?/g;
const FOREIGN = /\b(USD|EUR|GBP|CAD|JPY|AUD|NZD|CHF|CNY|HKD|SGD|PHP|MXN|INR)\s*([\d,]+(?:\.\d+)?)|([\d,]+(?:\.\d+)?)\s*(USD|EUR|GBP|CAD|JPY|AUD|NZD|CHF|CNY|HKD|SGD|PHP|MXN|INR)\b/;

// KakaoBank check card: "카드 결제 4,300원 / 체크카드(1300) | 스타벅스". The shop follows the bar.
const KAKAO_SHOP = /체크카드\s*(?:\([\d*]+\))?\s*[|｜]\s*([^\n]*)/;
const tidyShop = (shop) => shop
  .replace(/[\s(·,]*잔액.*$/, "")
  .replace(/[_\s]*가승인\s*$|_\d+\s*$/, "") // taxi holds and their "_0" endings
  .replace(/\s+/g, " ").trim().slice(0, 80);

// The card company's own name. It must be followed by 카드/체크/a card number, or sit alone in brackets,
// so shops like 하나로마트, 롯데리아 and 현대백화점 keep their names.
const BANK = "(?:KB\\s*국민|국민|KB|신한|삼성|현대|롯데|하나|우리|NH\\s*농협|농협|NH|BC|비씨|씨티|IBK\\s*기업|IBK|기업|카카오\\s*뱅크|카카오|토스\\s*뱅크|토스|케이\\s*뱅크|SC\\s*제일|수협|신협|새마을|우체국|부산|대구|iM|광주|전북|경남|제주)(?:은행)?";
const CARD_NUMBER = "\\s*(?:\\([\\d*]{3,4}\\)|[\\d*]{4}(?=\\s|승인|체크|$))";
const CARD_COMPANY = new RegExp([
  `[\\[(]\\s*${BANK}\\s*(?:카드|체크)?\\s*[\\])]`, // [우리카드]
  `(?:^|\\s)${BANK}\\s*(?:SK|비자|마스터)?\\s*(?:(?:체크|신용)(?:\\s*카드)?|카드)(?:${CARD_NUMBER})?`, // 신한카드(1234)
  `(?:^|\\s)${BANK}${CARD_NUMBER}`, // 삼성1234승인
].join("|"), "gi");

// Leftovers that aren't part of a shop's name: (주) and ㈜ mean "Ltd", and some banks end with "구 620",
// the last digits of the account.
export const cleanShop = (name) => name
  .replace(/㈜|\(\s*주\s*\)|주식회사/g, " ").replace(/^주\s+(?=\S)/, "").replace(/\s+구\s?\d{3}$/, "")
  .replace(/\s+/g, " ").trim();

// Money moving in or out of an account:
// "입금 62,800원 / 홍길동 → 입출금통장(7393)", "출금 58,900원 / 입출금통장(7393) → 쿠팡",
// or "하나은행 12/30 14:03 입금 50,000원 홍길동 잔액 80,000원".
const OWN_MONEY = /세이프박스|저금통|내\s*계좌|본인\s*계좌|내\s*통장/; // your own savings, in either direction
const NOT_MOVED = /취소|예정|요청|안내|광고|이벤트|부탁|해\s*주세요|하세요|실패|정지/;
function readTransfer(raw, nowLocal) {
  const text = raw.replace(/입출금/g, " "); // "입출금통장" is only the account's name
  const goesIn = /입금/.test(text);
  const goesOut = /출금|자동이체|(이체|송금)\s*(완료|했)/.test(text);
  if (goesIn && /출금/.test(text)) return null; // can't tell which
  if ((!goesIn && !goesOut) || NOT_MOVED.test(text) || OWN_MONEY.test(text)) return null;
  if (/승인/.test(text.replace(/가승인/g, ""))) return null;
  // A card company saying it got your payment isn't income.
  if (goesIn && /대금|납부|수납|상환|대출/.test(text)) return null;
  // Check card payments send their own alert.
  if (!goesIn && /체크/.test(text)) return null;
  const cardBill = !goesIn && /카드/.test(text);
  // Balances and fees also end in 원, so drop them before looking for the amount.
  let rest = text.replace(NOT_THE_PURCHASE, " ").replace(/수수료\s*[:：]?\s*[\d,]+\s*원/g, " ");
  const won = rest.match(/([\d,]*\d)\s*원/);
  const amount = won ? Number(won[1].replaceAll(",", "")) : 0;
  if (!(amount > 0)) return { type: "unread", reason: "no amount" };
  rest = rest.replace(won[0], " ");
  const { date, time, hasTime, left } = readWhen(rest, nowLocal);
  // The other person or shop is on the far side of the arrow from your account.
  const [, from, arrow, to] = left.match(/([^\n→←]*)([→←])([^\n]*)/) || [];
  const other = !arrow ? left : (arrow === "→") === goesIn ? from : to;
  const name = other
    .replace(new RegExp(`(?:^|\\s)\\[?${BANK}\\]?(?=\\s|,|$)`, "gi"), " ")
    .replace(/[\d*]+(?:-[\d*]+)+|\(?\*[\d*]+\)?|입금(액|자|자명)?|출금(액)?|자동이체|(이체|송금)\s*(완료|했\S*)?|잔액|계좌|통장/g, " ")
    .replace(/[|\[\](){}<>:：,]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  if (cardBill) {
    // Paying a card company. Without 대금 or 선결제 it could be something else, so the server also checks the date.
    const sure = /대금|선결제|카드\s*값/.test(text);
    if (!sure && !new RegExp(`(?:^|[\\s→])${BANK}\\s*카드(?=\\s|$|\\))`).test(text)) return null;
    return { type: "cardpay", transfer: true, sure, amount, currency: "KRW", spentAt: `${date}T${time}`, hasTime, name: "Card bill payment", method: "cardpay", installments: 1, cardDigits: "" };
  }
  return {
    type: goesIn ? "deposit" : "spend", transfer: true, amount, currency: "KRW", spentAt: `${date}T${time}`, hasTime,
    name: cleanShop(name) || (goesIn ? "Deposit" : "Transfer"), method: goesIn ? "deposit" : "account", installments: 1, cardDigits: "",
  };
}

// Date and time: 12/30 14:03 or 12월 30일 14:03. Alerts have no year, so work it out.
function readWhen(text, nowLocal) {
  let left = text;
  let date = nowLocal.slice(0, 10);
  let hasDate = false;
  const md = left.match(/(?:20\d\d[./-])?(\d{1,2})\s*[/.\-월]\s*(\d{1,2})\s*일?(?=\D|$)/);
  if (md && +md[1] >= 1 && +md[1] <= 12 && +md[2] >= 1 && +md[2] <= 31) {
    let year = Number(nowLocal.slice(0, 4));
    // A December alert that arrives in January belongs to last year.
    if (+md[1] - Number(nowLocal.slice(5, 7)) > 6) year -= 1;
    date = `${year}-${pad(md[1])}-${pad(md[2])}`;
    hasDate = true;
    left = left.replace(md[0], " ");
  }
  const hm = left.match(/([01]?\d|2[0-3]):([0-5]\d)(:[0-5]\d)?/);
  const time = hm ? `${pad(hm[1])}:${hm[2]}:00` : nowLocal.slice(11, 19);
  if (hm) left = left.replace(hm[0], " ");
  return { date, time, hasTime: Boolean(hasDate && hm), left };
}

export function parseAlert(rawText, nowLocal, checkDigits = "") {
  const original = String(rawText ?? "").slice(0, 2000).trim();
  let text = original.replace(/\[?\(?web\s*발신\)?\]?/gi, " ").replace(/\u00a0/g, " ");
  if (!text.trim()) return { type: "ignore", reason: "empty" };

  // Never keep anything that could be a security code or a rejected payment.
  if (/인증|비밀번호|OTP/i.test(text)) return { type: "ignore", reason: "security" };
  if (/거절|한도초과|승인불가|승인실패|결제\s*실패|잔액\s*부족/.test(text)) return { type: "ignore", reason: "declined" };
  // Take the shop out first, so a name like "3.1 카페" or "취소커피" can't be read as a date or a cancellation.
  const kakao = text.match(KAKAO_SHOP);
  if (kakao) text = text.replace(kakao[0], " 체크카드 ");
  const transfer = !kakao && readTransfer(text, nowLocal);
  if (transfer) return transfer;
  if (/입금|출금|이체/.test(text) && !/승인/.test(text.replace(/가승인/g, ""))) return { type: "ignore", reason: "bank" };
  // Bill reminders and ads aren't purchases.
  if (/\(광고\)|결제\s*예정|청구\s*금액|명세서|결제일/.test(text) && !/승인/.test(text)) {
    return { type: "ignore", reason: "notice" };
  }
  const cancelled = /취소/.test(text);
  if (!cancelled && !kakao && !/승인|결제|사용|이용/.test(text)) return { type: "ignore", reason: "not a payment" };

  text = text.replace(NOT_THE_PURCHASE, " ");

  let amount = 0;
  let currency = "KRW";
  const foreign = text.match(FOREIGN);
  const won = text.match(/([\d,]*\d)\s*원/);
  if (foreign) {
    currency = foreign[1] || foreign[4];
    amount = Number((foreign[2] || foreign[3]).replaceAll(",", ""));
    text = text.replace(foreign[0], " ");
    if (won) text = text.replace(won[0], " ");
  } else if (won) {
    amount = Number(won[1].replaceAll(",", ""));
    text = text.replace(won[0], " ");
  }
  if (!(amount > 0)) return { type: "unread", reason: "no amount" };

  const { date, time, hasTime, left } = readWhen(text, nowLocal);
  text = left;

  let installments = 1;
  const months = text.match(/(\d{1,2})\s*개월/);
  if (months) {
    installments = Math.min(36, Math.max(1, Number(months[1])));
    text = text.replace(months[0], " ");
  }

  const digits = original.match(/\(?\s*([\d*]{4})\s*\)?\s*(?=님|승인|\)|카드|체크|\s)/);
  const cardDigits = digits && /\d/.test(digits[1]) ? digits[1] : "";
  const looksCheck = /체크/.test(text) || (checkDigits && original.includes(checkDigits));

  // Whatever is left once the known words are gone is the shop name.
  const rawName = (kakao && tidyShop(kakao[1])) || text
    .replace(CARD_COMPANY, " ")
    .replace(/[가-힣*]*\*[가-힣*]*\s*(님|고객님)?(께서)?/g, " ")
    .replace(/[가-힣]{2,4}님(께서)?/g, " ")
    .replace(/(해외|국내)?\s*(승인|결제|이용|사용)\s*(취소|완료|되었습니다|하셨습니다|내역|안내|금액)*|취소(완료|되었습니다)?|일시불|체크카드|체크(?=승인|결제|\s|$)|신용카드|신용(?=승인|결제|\s|$)|본인|가족|사용처|가맹점|금액|일시/g, " ")
    .replace(/\(?[\d*]{4}\)?(?=\s|$)/g, " ")
    .replace(/[|\[\](){}<>:：]+/g, " ")
    .replace(/^[\s.,\-/원]+|[\s.,\-/]+$/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  const name = cleanShop(rawName);

  return {
    type: cancelled ? "cancel" : "spend",
    amount,
    currency,
    spentAt: `${date}T${time}`,
    hasTime,
    name: name || "Card payment",
    method: looksCheck ? "account" : "credit",
    installments,
    cardDigits,
  };
}

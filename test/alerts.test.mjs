// Run with: npm test. The messages are made-up examples in common Korean card-alert styles.
import test from "node:test";
import assert from "node:assert/strict";
import { parseAlert } from "../public/alerts.js";
const NOW = "2027-01-02T09:00:00";
const p = (t, d) => parseAlert(t, NOW, d);
test("credit card text", () => {
  const a = p("[Web발신]\n하나카드(1*3*)승인\n네*슨님\n12,500원 일시불\n01/02 08:41\n스타벅스 잠실점\n누적345,000원");
  assert.deepEqual([a.type, a.amount, a.method, a.spentAt, a.name, a.hasTime], ["spend", 12500, "credit", "2027-01-02T08:41:00", "스타벅스 잠실점", true]);
});
test("one-line style", () => {
  const a = p("[Web발신] 하나(1234) 승인 홍*동 8,900원 일시불 01/01 19:20 이마트24 누적1,200,300원");
  assert.deepEqual([a.amount, a.name, a.spentAt], [8900, "이마트24", "2027-01-01T19:20:00"]);
});
test("check card", () => {
  const a = p("하나체크(5678) 승인 4,500원 01/02 08:50 CU 문정점 잔액 812,000원");
  assert.deepEqual([a.amount, a.method, a.name], [4500, "account", "CU 문정점"]);
  assert.equal(p("하나카드(5678)승인 4,500원 01/02 08:50 CU", "5678").method, "account");
});
test("December alert read in January", () => assert.equal(p("하나카드 승인 9,000원 12/31 23:58 GS25").spentAt, "2026-12-31T23:58:00"));
test("installments", () => assert.equal(p("하나카드(1234)승인 600,000원 3개월 01/02 08:00 하이마트").installments, 3));
test("foreign currency", () => {
  const a = p("하나카드 해외승인 USD 12.99 01/02 03:10 NETFLIX.COM");
  assert.deepEqual([a.amount, a.currency, a.name], [12.99, "USD", "NETFLIX.COM"]);
});
test("cancel", () => {
  const a = p("하나카드(1234)승인취소 12,500원 01/02 08:55 스타벅스 잠실점");
  assert.deepEqual([a.type, a.amount, a.name], ["cancel", 12500, "스타벅스 잠실점"]);
});
test("things that are not purchases", () => {
  for (const t of ["[하나카드] 인증번호 123456 결제 12,000원", "하나은행 출금 4,500원 하나카드 잔액 80,000원", "하나카드 1월 결제예정금액 512,000원 결제일 01/14", "하나카드 승인거절 5,000원 한도초과", "내일 만나요"]) {
    assert.equal(p(t).type, "ignore", t);
  }
});
test("no amount goes to the unread list", () => assert.equal(p("하나카드 승인 스타벅스").type, "unread"));

// KakaoBank wording taken from two public projects that read its notifications.
test("KakaoBank card payment", () => {
  const a = p("카드 결제 4,300원\n체크카드(1300) | 카카오T일반택시_0");
  assert.deepEqual([a.type, a.amount, a.method, a.name, a.cardDigits], ["spend", 4300, "account", "카카오T일반택시", "1300"]);
  for (const t of ["카드 결제 4,300원 체크카드(1300) | 스타벅스 잠실점", "카드 결제 4,300원\n체크카드(1300) | 스타벅스 잠실점\n잔액 123,450원", "카드 결제 4,300원 · 잔액 123,450원\n체크카드(1300) ｜ 스타벅스 잠실점", "카드 결제 4,300원\n체크카드(1300) | 스타벅스 잠실점 (잔액: 123,450원)"]) {
    assert.deepEqual([p(t).amount, p(t).name], [4300, "스타벅스 잠실점"], t);
  }
});
test("KakaoBank shop names aren't read as dates or cancellations", () => {
  const a = p("카드 결제 5,000원\n체크카드(1300) | 취소커피 3.1점");
  assert.deepEqual([a.type, a.name, a.spentAt], ["spend", "취소커피 3.1점", NOW]);
  assert.equal(p("카드 결제 5,000원\n체크카드(1300) | 이체국밥").type, "spend");
});
test("KakaoBank cancellations", () => {
  for (const t of ["카드 결제 취소 4,600원", "카드 결제취소 4,600원"]) {
    const a = p(`${t}\n체크카드(1300) | 카카오T택시_가승인`);
    assert.deepEqual([a.type, a.amount, a.name], ["cancel", 4600, "카카오T택시"]);
  }
});
test("KakaoBank money going out isn't a purchase", () => {
  for (const t of ["출금 58,900원\n입출금통장(7393) → 쿠팡", "카드 결제 실패 4,300원\n체크카드(1300) | 스타벅스"]) {
    assert.equal(p(t).type, "ignore", t);
  }
});
test("a KakaoBank alert sent without its title waits for you instead of vanishing", () => assert.equal(p("체크카드(1300) | 스타벅스").type, "unread"));
test("other card companies' wording (made-up examples)", () => {
  for (const [t, name, method] of [
    ["[Web발신]\n신한카드(1234)승인 홍*동 12,500원(일시불)01/02 08:41 스타벅스 누적345,000원", "스타벅스", "credit"],
    ["[Web발신]\nKB국민카드1234승인\n홍*동님\n12,500원 일시불\n01/02 08:41\n스타벅스\n누적345,000원", "스타벅스", "credit"],
    ["[Web발신]\n삼성1234승인 홍*동\n12,500원 일시불\n01/02 08:41 스타벅스\n누적345,000원", "스타벅스", "credit"],
    ["현대카드 승인\n홍*동\n12,500원 일시불\n1/2 08:41\n스타벅스\n누적345,000원", "스타벅스", "credit"],
    ["[우리카드] 1234 승인 12,500원 01/02 08:41 스타벅스", "스타벅스", "credit"],
    ["NH농협카드 5*7* 체크승인 12,500원 01/02 08:41 스타벅스", "스타벅스", "account"],
    ["토스뱅크 체크카드 12,500원 결제 | 스타벅스", "스타벅스", "account"],
  ]) {
    const a = p(t);
    assert.deepEqual([a.type, a.amount, a.name, a.method], ["spend", 12500, name, method], t);
  }
});
test("shops that share a bank's name keep it", () => {
  for (const shop of ["하나로마트", "롯데리아 잠실", "현대백화점", "삼성전자", "우리 카페", "신한 식당"]) {
    assert.equal(p(`하나카드(1234)승인 9,000원 01/02 08:55 ${shop}`).name, shop);
  }
});
test("a title that repeats the card's name", () => assert.equal(p("하나카드\n하나카드(1234)승인 4,600원 일시불 01/02 08:41 이마트24").name, "이마트24"));
test("deposits are money in", () => {
  for (const [t, amount, name] of [
    ["입금 62,800원\n쿠팡 → 입출금통장(7393)", 62800, "쿠팡"],
    ["입금 50,000원 홍길동 → 입출금통장(7393) 잔액 123,450원", 50000, "홍길동"],
    ["입금 50,000원 · 잔액 123,450원\n홍길동 → 입출금통장(7393)", 50000, "홍길동"],
    ["입금 120원\n카드 결제 리워드 → 입출금통장(7393)", 120, "카드 결제 리워드"],
    ["[Web발신]\n하나은행 01/02 08:41\n123-******-45607\n입금 50,000원\n홍길동\n잔액 812,000원", 50000, "홍길동"],
  ]) {
    const a = p(t);
    assert.deepEqual([a.type, a.method, a.amount, a.name], ["deposit", "deposit", amount, name], t);
  }
  assert.equal(p("하나은행 01/02 08:41 입금 50,000원 홍길동").spentAt, "2027-01-02T08:41:00");
});
test("your own savings, notices and transfers out aren't deposits", () => {
  for (const t of ["입금 100,000원\n세이프박스 → 입출금통장(7393)", "출금 100,000원\n입출금통장(7393) → 홍길동", "1월 5일까지 50,000원을 입금해 주세요", "입금 예정 금액 50,000원", "하나카드 결제대금 512,000원 입금 완료"]) assert.equal(p(t).type, "ignore", t);
});

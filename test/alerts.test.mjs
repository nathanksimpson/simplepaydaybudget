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
test("KakaoBank money in and out isn't a purchase", () => {
  for (const t of ["출금 58,900원\n입출금통장(7393) → 쿠팡", "입금 62,800원\n쿠팡 → 입출금통장(7393)", "입금 4,600원\n카카오T택시_가승인 → 입출금통장(7393)", "입금 120원\n카드 결제 리워드 → 입출금통장(7393)", "카드 결제 실패 4,300원\n체크카드(1300) | 스타벅스"]) {
    assert.equal(p(t).type, "ignore", t);
  }
});
test("a KakaoBank alert sent without its title waits for you instead of vanishing", () => assert.equal(p("체크카드(1300) | 스타벅스").type, "unread"));

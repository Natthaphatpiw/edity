// Renders what an admin gets to act on a report, and what the owner sees after content was taken down.
// No server, no database. Run with: npx tsx scripts/test-report-takedown.tsx
import assert from "node:assert/strict";
import { createElement as h, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { REMOVED_NOTES, REPORT_REASONS, REPORT_TARGETS, SOURCE_REMOVED, type AdminReport, type AdminReportChat, type Order, type RemovableTarget, type Review } from "../src/lib/api/types";
import { Answer, ChatPart } from "../src/components/admin/Reports";
import { describeAction } from "../src/components/admin/ui";
import { NextStep } from "../src/components/deals/OrderSteps";
import { isStuck, stuckText, type RoomData } from "../src/components/deals/shared";
import { nextOf } from "../src/components/employer/Orders";
import { ReviewList } from "../src/components/market/ServiceDetail";
import { Removed } from "../src/components/safety/Removed";

const draw = (el: ReactElement) => renderToStaticMarkup(el);
const words = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const noop = () => undefined;
const at = "2026-12-18T03:00:00.000Z";
const THINGS = ["message", "job", "service", "review"] as const satisfies readonly RemovableTarget[];
const report = (over: Partial<AdminReport>): AdminReport => ({
  id: "rep_1", at, target: "service", reason: "scam", note: "", content: { title: "รีวิวสกินแคร์", text: "โอนมาก่อนนอกระบบ" }, reporter: null, reported: null, aboutCount: 1, status: "open", state: "shown", ...over,
});
const dialog = (over: Partial<AdminReport>) => draw(h(Answer, { r: report(over), onChanged: noop, onClose: noop, onDone: noop }));
/** the labels of the buttons, as they read */
const buttons = (html: string) => [...html.matchAll(/<button[^>]*>(.*?)<\/button>/g)].map((m) => words(m[1]).trim());
let passed = 0;
const check = (name: string, run: () => void) => {
  run();
  passed++;
  console.log("ok", name);
};

check("an open report offers to take the thing down, and asks for a decision", () => {
  for (const target of THINGS) {
    const html = dialog({ target });
    assert(buttons(html).some((b) => b.startsWith("นำ") && b.endsWith("ออก")), target);
    assert(!buttons(html).includes("เอากลับมาแสดง"), target);
    assert(html.includes("โอนมาก่อนนอกระบบ"));
    assert.match(html, /<button[^>]*disabled=""[^>]*>บันทึกผล/);
  }
});

check("taking down is never one press: the red last step is not there until it was asked for", () => {
  assert(!dialog({}).includes("bg-alert"));
});

check("what was taken down can be put back, also after the report was resolved", () => {
  for (const status of ["open", "resolved"] as const) {
    const html = dialog({ status, state: "removed", removedAt: at });
    assert(buttons(html).includes("เอากลับมาแสดง"), status);
    assert(!buttons(html).some((b) => b.startsWith("นำ")), status);
    assert.equal(buttons(html).some((b) => b.startsWith("บันทึกผล")), status === "open");
  }
  // the decision follows from it, and can still be changed
  assert.match(dialog({ state: "removed", removedAt: at }), /aria-checked="true"/);
  assert.doesNotMatch(dialog({}), /aria-checked="true"/);
});

check("a person, and a thing its owner deleted, have nothing to take down", () => {
  for (const html of [dialog({ target: "user", state: undefined }), dialog({ state: "gone" })]) assert(!buttons(html).some((b) => b.startsWith("นำ") || b === "เอากลับมาแสดง"));
});

check("only a message offers its chat, and the admin is told that looking is logged", () => {
  for (const target of THINGS) assert.equal(buttons(dialog({ target })).includes("ดูแชตรอบข้อความนี้"), target === "message", target);
  assert(dialog({ target: "message" }).includes("จะเก็บไว้ในบันทึกการแก้ไข"));
});

check("the chat points out the reported message, marks what is down and counts the rest", () => {
  const chat: AdminReportChat = {
    orderId: "ord_1", title: "รีวิวสกินแคร์", buyerName: "ร้านมิ้น", creatorName: "ก้อย", messageId: "m2", earlier: 3, later: 0,
    messages: [{ id: "m1", at, from: "buyer", text: "สวัสดี" }, { id: "m2", at, from: "creator", text: "โอนมาเลย" }],
  };
  const before = draw(h(ChatPart, { chat }));
  assert.equal(before.match(/ข้อความที่ถูกรายงาน/g)?.length, 1);
  assert(!before.includes("นำออกแล้ว"));
  assert(words(before).includes("ก่อนหน้านี้มีอีก 3 ข้อความ"));
  assert(!before.includes("หลังจากนี้มีอีก"));
  // taken down after the chat was opened
  assert.equal(draw(h(ChatPart, { chat, removedAt: at })).match(/นำออกแล้ว/g)?.length, 1);
});

check("the admin log tells what was taken down, put back or read", () => {
  const line = (action: string, detail: object) => describeAction({ action, detail: { target: "message", reason: "scam", ...detail } });
  for (const [action, part] of [["takedown", "ออก"], ["restore", "กลับมาแสดง"], ["report_chat", "เปิดดูแชต"]] as const) {
    const text = line(action, { id: "msg_1", order: "ord_1" });
    for (const p of [part, REPORT_REASONS.scam]) assert(text.includes(p), `${action}: ${text}`);
  }
  assert(line("takedown", { id: "msg_1" }).includes(REPORT_TARGETS.message));
});

check("an unpaid order from something taken down asks nobody to pay, on either side", () => {
  const order = { id: "ord_1", status: "awaiting_payment", buyerId: "u1", serviceId: "svc_1", sourceRemoved: true } as Order;
  assert(isStuck(order));
  assert.equal(nextOf(order).text, SOURCE_REMOVED.service);
  assert(!nextOf(order).mine);
  assert.equal(stuckText({ sourceRemoved: true }), SOURCE_REMOVED.job);
  for (const isBuyer of [true, false]) {
    const html = draw(h(NextStep, { d: { order } as RoomData, isBuyer, canCreator: !isBuyer, now: 0, onChange: noop }));
    assert.equal(buttons(html).length, 1);
    assert(html.includes("ยกเลิกได้โดยไม่มีค่าใช้จ่าย"));
  }
  // once it is paid, the work goes on
  assert(!isStuck({ ...order, status: "in_progress" }));
});

check("a review that was taken down stays for its writer, marked, and counts in no average", () => {
  const review = (id: string, score: number, removedAt?: string): Review => ({ id, buyerName: "ร้านมิ้น", rating: score, scores: { response: score, service: score, skill: score, value: score }, text: `รีวิว ${id}`, at, ...(removedAt ? { removedAt } : {}) }) as Review;
  // the server works out the average and leaves the removed one out (its own tests check that); the page shows it as it came
  const five = { response: 5, service: 5, skill: 5, value: 5 };
  const html = draw(h(ReviewList, { creatorId: "cr1", first: [review("rv1", 5), review("rv2", 1, at)], page: { nextCursor: null, total: 2 }, scores: five }));
  assert(html.includes("รีวิว rv2") && html.includes(REMOVED_NOTES.review));
  assert(words(html).includes("5.0") && !words(html).includes("3.0"));
});

check("the words follow the house rules: no middle dots, long dashes or emoji", () => {
  const pages = [
    ...Object.values(REMOVED_NOTES), ...Object.values(SOURCE_REMOVED),
    ...THINGS.flatMap((target) => [dialog({ target }), dialog({ target, state: "removed", removedAt: at, status: "resolved" }), draw(h(Removed, { what: target }))]),
  ];
  for (const s of pages) assert.doesNotMatch(words(s), /[·—–]|\p{Extended_Pictographic}/u);
});

console.log(`${passed} passed`);

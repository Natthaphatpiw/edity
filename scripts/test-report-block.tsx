// Renders the report and block pieces and checks the rules they follow. No server, no database.
// Run with: npx tsx scripts/test-report-block.tsx
import assert from "node:assert/strict";
import { createElement as h, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { REPORT_OUTCOMES, REPORT_REASONS, REPORT_TARGETS, type Order, type ReportTarget, type User } from "../src/lib/api/types";
import { useSession } from "../src/lib/api/session";
import { describeAction } from "../src/components/admin/ui";
import { chatTip } from "../src/components/deals/shared";
import { nextOf } from "../src/components/employer/Orders";
import { BlockDialog } from "../src/components/safety/BlockDialog";
import { ReportDialog } from "../src/components/safety/ReportDialog";
import { ReportButton } from "../src/components/safety/SafetyMenu";

const draw = (el: ReactElement) => renderToStaticMarkup(el);
const noop = () => undefined;
const mint = { id: "cr_1", name: "มิ้น" };
let passed = 0;
const check = (name: string, run: () => void) => {
  run();
  passed++;
  console.log("ok", name);
};

check("a report offers every reason, none picked, and cannot be sent yet", () => {
  const html = draw(h(ReportDialog, { what: { target: "user", id: mint.id, name: mint.name }, person: mint, onClose: noop }));
  for (const text of Object.values(REPORT_REASONS)) assert(html.includes(text), text);
  assert.equal(html.match(/type="radio"/g)?.length, Object.keys(REPORT_REASONS).length);
  assert(!html.includes(' checked=""'));
  assert.match(html, /<button[^>]*disabled=""[^>]*>ส่งรายงาน/);
});

check("each kind of thing has its own title", () => {
  const titles = (Object.keys(REPORT_TARGETS) as ReportTarget[]).map((target) => /<h2[^>]*>([^<]+)/.exec(draw(h(ReportDialog, { what: { target, id: "x", name: "x" }, onClose: noop })))?.[1]);
  assert(titles.every((t) => t?.startsWith("รายงาน")));
  assert.equal(new Set(titles).size, titles.length);
});

check("a report can block too, but not where there is nobody to block", () => {
  const what = { target: "service" as const, id: "svc_1", name: "รีวิวสินค้า" };
  assert(draw(h(ReportDialog, { what, person: mint, onClose: noop })).includes("บล็อก มิ้น ด้วย"));
  assert(!draw(h(ReportDialog, { what, onClose: noop })).includes("บล็อก"));
});

check("blocking says what happens to paid work, and that the other side is not told", () => {
  const html = draw(h(BlockDialog, { person: mint, onClose: noop }));
  assert(html.includes("งานที่จ่ายเงินแล้วยังทำต่อจนจบได้"));
  assert(html.includes("เราไม่แจ้งให้อีกฝ่ายรู้"));
});

check("a guest is sent to sign in; someone signed in gets a button", () => {
  const button = () => draw(h(ReportButton, { what: { target: "review", id: "rev_1", name: "ดี" }, label: "รายงานรีวิว" }));
  assert.match(button(), /^<a [^>]*href="\/auth\/sign-in/);
  // what the server side of the store answers with is its first state
  const first = useSession.getInitialState();
  const before = first.user;
  first.user = { id: "usr_1", name: "ทดสอบ" } as User;
  assert.match(button(), /^<button /);
  first.user = before;
});

check("the admin log tells what was decided", () => {
  const line = describeAction({ action: "report", detail: { target: "message", reason: "scam", outcome: "no_action", note: "คุยกันเล่น" } });
  for (const part of [REPORT_TARGETS.message, REPORT_REASONS.scam, REPORT_OUTCOMES.no_action, "คุยกันเล่น"]) assert(line.includes(part), part);
});

check("an order that a block stopped asks nobody to pay, and nobody is sent to a closed chat", () => {
  const order = { status: "awaiting_payment", buyerId: "u1" } as Order;
  assert.equal(nextOf(order).mine, true);
  assert(!nextOf({ ...order, chatClosed: true }).mine);
  assert.equal(chatTip({}, "ทักในแชต"), " ทักในแชต");
  assert.equal(chatTip({ chatClosed: true }, "ทักในแชต"), "");
});

check("the words follow the house rules: no middle dots, long dashes or emoji", () => {
  const words = [REPORT_TARGETS, REPORT_REASONS, REPORT_OUTCOMES].flatMap((x) => Object.values(x)).join("\n");
  const pages = draw(h(ReportDialog, { what: { target: "user", id: "x", name: "x" }, person: mint, onClose: noop })) + draw(h(BlockDialog, { person: mint, onClose: noop }));
  for (const s of [words, pages.replace(/<[^>]+>/g, " ")]) assert.doesNotMatch(s, /[·—–]|\p{Extended_Pictographic}/u);
});

console.log(`${passed} passed`);

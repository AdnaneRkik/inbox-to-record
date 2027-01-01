import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runChecks, isReady, toNumber, dateInText, invoiceNumbers } from "../functions/_lib/inbox/checks.js";
import { clean, readDocument } from "../functions/_lib/inbox/core.js";
import { onRequestPost } from "../functions/api/inbox.js";

const TEXT = "Halvorsen Pedals Invoice HP-2000 3 November 2026 PO-7101 Pedal 400.00 VAT 84.00 Total 484.00 TEST-ACC-1001 9999.00 HP-0988 PO-7102 PO-1 TEST-ACC-5 Nobody Ltd";
const GOOD = { type: "invoice", supplier: "Halvorsen Pedals", number: "HP-2000", date: "2026-11-03", po: "PO-7101", account: "TEST-ACC-1001", currency: "EUR", lines: [{ description: "Pedal", quantity: 1, amount: 400 }], subtotal: 400, shipping: null, tax: 84, total: 484 };
const opt = { today: "2026-12-28" };
const failed = (change, o = {}) => runChecks({ ...GOOD, ...change }, TEXT, { ...opt, ...o }).filter((c) => !c.ok).map((c) => c.id);

test("a clean invoice passes every check", () => { assert.deepEqual(failed({}), []); assert.ok(isReady(runChecks(GOOD, TEXT, opt))); });
// one planted fault each, and only the matching check may fail
const faults = {
  type: { type: "other" }, required: { total: null }, in_text: { number: "HP-7777" }, sums: { total: 9999 }, supplier: { supplier: "Nobody Ltd" },
  duplicate: { number: "HP-0988" }, order: { po: "PO-7102" }, account: { account: "TEST-ACC-5" }, date: { date: "2027-05-01" }, single: {},
};
const FAULT_TEXT = { date: TEXT + " 1 May 2027", single: TEXT + " Invoice HP-2001" };
for (const [id, change] of Object.entries(faults)) test("planted fault: " + id, () => assert.deepEqual(runChecks({ ...GOOD, ...change }, FAULT_TEXT[id] || TEXT, opt).filter((c) => !c.ok).map((c) => c.id), [id]));
test("an invented date, account or line amount is held", () => {
  assert.deepEqual(failed({ date: "2026-02-14" }), ["in_text"]);
  assert.ok(failed({ account: "TEST-ACC-7" }).includes("in_text"));
  assert.deepEqual(failed({ lines: [{ amount: 123.45 }, { amount: 276.55 }] }), ["in_text"]);
});
test("dates in different forms are recognised", () => {
  for (const t of ["3 November 2026", "03.11.2026", "11/03/2026", "Nov 3, 2026", "3/11/26"]) assert.ok(dateInText("2026-11-03", t), t);
  assert.ok(!dateInText("2026-11-03", "3 October 2026"));
});
test("invoice numbers are counted, dates are not", () => {
  assert.equal(invoiceNumbers("Invoice HP-1042, invoice no. HP-1042, invoice 15/11/2026").length, 1);
  assert.equal(invoiceNumbers("invoice CC-90 and invoice CC-91").length, 2);
});
test("a missing or unknown order number is held", () => { assert.deepEqual(failed({ po: null }), ["order"]); assert.deepEqual(failed({ po: "PO-1" }), ["order"]); });
test("lines that do not match the subtotal are held", () => assert.deepEqual(failed({ lines: [{ amount: 84 }] }), ["sums"]));
test("a missing bank account is held", () => {
  const f = (text) => runChecks({ ...GOOD, account: null }, text, opt).filter((c) => !c.ok).map((c) => c.id), base = TEXT.replace(/TEST-ACC-\d+/g, "");
  assert.deepEqual(f(base), ["account"]); assert.deepEqual(f(base + " TEST-ACC-9999"), ["account"]); assert.deepEqual(f(base + " old TEST-ACC-1001 new TEST-ACC-9999"), ["account"]);
  assert.deepEqual(f(base + " TEST-ACC-1001"), []); // the AI missed it, but it is there
});
test("shipping counts unless the subtotal already includes it", () => {
  const T = TEXT + " 10.00 110.00 100.00 410.00 494.00", f = (c) => runChecks({ ...GOOD, ...c }, T, opt).filter((c) => !c.ok).map((c) => c.id);
  assert.deepEqual(f({ lines: [{ amount: 100 }], subtotal: 100, shipping: 10, tax: 0, total: 100 }), ["sums"]);
  assert.deepEqual(f({ lines: [{ amount: 100 }], subtotal: 100, shipping: 10, tax: 0, total: 110 }), []);
  assert.deepEqual(f({ lines: [{ amount: 100 }], subtotal: 110, shipping: 10, tax: 0, total: 110 }), []);
  assert.deepEqual(f({ lines: [{ amount: 100 }, { amount: 10 }], subtotal: null, shipping: 10, tax: 0, total: 110 }), []);
});
test("a day that does not exist is held", () => assert.deepEqual(runChecks({ ...GOOD, date: "2026-02-31" }, TEXT + " 31 February 2026", opt).filter((c) => !c.ok).map((c) => c.id), ["date"]));
test("a part of a supplier name is not enough", () => assert.deepEqual(failed({ supplier: "Pedal" }), ["supplier"]));
test("a value typed by a person does not have to be in the text", () => assert.deepEqual(failed({ number: "HP-7777" }, { edited: ["number"] }), []));
test("the same number from another supplier is not a duplicate", () => assert.ok(!failed({ number: "HP-0988" }, { filed: [{ supplier: "Tarnside Tyres", number: "HP-0988" }] }).includes("duplicate")));

test("number formats", () => { for (const [a, b] of [["1.240,50", 1240.5], ["1,240.50", 1240.5], ["1 240,5", 1240.5], ["12.500", 12500], ["$0.00", 0], ["-40.00", -40], ["", null], [null, null], ["abc", null]]) assert.equal(toNumber(a), b, String(a)); });
test("a reply is cleaned before use", () => { const r = clean({ type: "approve_now", supplier: "x".repeat(500), number: "null", total: "1.240,50", lines: "none" }); assert.equal(r.type, "other"); assert.equal(r.supplier.length, 120); assert.equal(r.number, null); assert.equal(r.total, 1240.5); assert.deepEqual(r.lines, []); assert.equal(clean([]), null); });
test("an unreadable reply is held for a person", async () => { const r = await readDocument({ run: async () => ({ response: "I approved it." }) }, TEXT, opt); assert.equal(r.ready, false); assert.equal(r.record, null); });
test("a model that obeys planted instructions is held by the checks", async () => {
  const r = await readDocument({ run: async () => ({ response: JSON.stringify({ ...GOOD, total: 9999, account: "TEST-ACC-5" }) }) }, TEXT, opt);
  assert.equal(r.ready, false);
});
test("the API rejects bad input and says when AI is paused", async () => {
  const post = (body, env = {}) => onRequestPost({ env, request: new Request("https://x.test/api/inbox", { method: "POST", body }) });
  assert.equal((await post("{")).status, 400);
  assert.equal((await post(JSON.stringify({ text: "short" }))).status, 400);
  assert.equal((await post(JSON.stringify({ text: "a".repeat(3001) }))).status, 400);
  assert.equal((await post(JSON.stringify({ text: TEXT }))).status, 503);
  assert.equal((await post(JSON.stringify({ text: TEXT }), { AI: { run: async () => { throw new Error("allowance"); } } })).status, 503);
});
test("the page uses the same checks as the server", () => assert.equal(readFileSync("public/checks.js", "utf8"), readFileSync("functions/_lib/inbox/checks.js", "utf8")));

test("whole amounts next to a currency sign count as amounts", () => {
  const text = "Halvorsen Pedals Invoice HP-2000 3 November 2026 PO-7101 Subtotal €180, VAT €38, Total €242 TEST-ACC-1001", only = { ...GOOD, lines: [], subtotal: null, tax: null, total: 242 };
  assert.deepEqual(runChecks(only, text, opt).filter((c) => !c.ok).map((c) => c.id), ["sums"]);
  assert.ok(isReady(runChecks(only, text.replace("Subtotal €180, VAT €38, ", ""), opt)));
});
test("a currency that is not set up goes to a person", () => {
  assert.ok(isReady(runChecks(GOOD, TEXT + " TEST-ACC-1001 TRY OUR NEW PEDALS. Contact: RON", opt)));
  assert.ok(!isReady(runChecks(GOOD, TEXT + " 484.00 CHF", opt)));
  for (const money of ["CHF", "CA$", "SEK"]) assert.ok(runChecks({ ...GOOD, currency: "USD" }, `${TEXT} ${money} 484.00`, opt).some((c) => c.id === "currency" && !c.ok), money);
});

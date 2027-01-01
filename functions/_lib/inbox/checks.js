// Fixed checks on an extracted invoice. No AI here. The same file runs on the server, in the page and in the tests.
// Sample companies, orders and account numbers.
export const SUPPLIERS = [
  { name: "Halvorsen Pedals", account: "TEST-ACC-1001" },
  { name: "Tarnside Tyres", account: "TEST-ACC-1002" },
  { name: "Quillmere Packaging", account: "TEST-ACC-1003" },
  { name: "Corrigal Chainworks", account: "TEST-ACC-1004" },
];
export const ORDERS = [
  { po: "PO-7101", supplier: "Halvorsen Pedals" }, { po: "PO-7102", supplier: "Tarnside Tyres" }, { po: "PO-7103", supplier: "Quillmere Packaging" },
  { po: "PO-7104", supplier: "Corrigal Chainworks" }, { po: "PO-7105", supplier: "Tarnside Tyres" }, { po: "PO-7106", supplier: "Halvorsen Pedals" },
];
export const ALREADY_FILED = [{ supplier: "Tarnside Tyres", number: "TT-5520" }, { supplier: "Halvorsen Pedals", number: "HP-0988" }];

export const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "");
export function toNumber(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  let s = String(v ?? "").replace(/[^\d.,-]/g, "").replace(/[.,]+$/, "");
  if (!/\d/.test(s)) return null;
  const last = Math.max(s.lastIndexOf("."), s.lastIndexOf(","));
  // the last separator is the decimal sign when one or two digits follow it: 1.240,50 and 1,240.50
  if (last >= 0 && s.length - last - 1 <= 2) s = s.slice(0, last).replace(/[.,]/g, "") + "." + s.slice(last + 1);
  else s = s.replace(/[.,]/g, "");
  return Number(s);
}
const MONTHS = ["jan", "feb|feb", "mar|mär", "apr|avr|abr", "may|mai", "jun|juin", "jul|juil", "aug|août|ago", "sep", "oct|okt", "nov", "dec|dez|déc|dic"];
// day, month (as a number or a name) and year all have to be visible
export function dateInText(date, text) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || "");
  if (!m) return false;
  const nums = (text.match(/\d+/g) || []).map(Number), month = Number(m[2]);
  return (nums.includes(Number(m[1])) || nums.includes(Number(m[1]) % 100)) && nums.includes(Number(m[3])) && (nums.includes(month) || new RegExp("(^|[^a-z])(" + MONTHS[month - 1] + ")", "i").test(text));
}
// different invoice numbers that follow the word "invoice"
export function invoiceNumbers(text) {
  const found = new Set();
  for (const m of text.matchAll(/invoice\s*(?:no\.?|nr\.?|number|#)?\s*:?\s*([a-z0-9][a-z0-9/-]*\d[a-z0-9/-]*)/gi)) if (m[1].length >= 4 && !/^\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}$/.test(m[1]) && !/^\d{4}$/.test(m[1])) found.add(norm(m[1]));
  return [...found];
}
const numbersIn = (text) => (text.match(/\d[\d.,]*/g) || []).map(toNumber);
const CURRENCY = { EUR: /€|\beur(o|os)?\b/i, USD: /\$|\busd\b|dollar/i, GBP: /£|\bgbp\b/i };
// Only the three above are set up. Anything else goes to a person, so 900 Swiss francs never become 900 dollars.
const OTHER_MONEY = /\b(?:CHF|CAD|AUD|NZD|SEK|NOK|DKK|PLN|CZK|HUF|RON|TRY|JPY|CNY|INR|MXN|BRL|ZAR|AED)(?=\s?\d)|(?<=\d\s?)(?:CHF|CAD|AUD|NZD|SEK|NOK|DKK|PLN|CZK|HUF|JPY|CNY|INR|MXN|BRL|ZAR|AED)\b|\b(?:CA|C|AU|A|NZ|HK|MX|R|S)\$|[¥₹₺₽]/;
const near = (a, b) => Math.abs(a - b) < 0.011;
const money = (n) => n.toFixed(2);
export const findSupplier = (name) => { const n = norm(name); return SUPPLIERS.find((s) => n.includes(norm(s.name))); };
// 2026-02-31 has the right form but is not a day
export const realDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || "") && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;

export function runChecks(rec, text, { filed = ALREADY_FILED, today = new Date().toISOString().slice(0, 10), edited = [] } = {}) {
  const out = [];
  const add = (id, ok, message, field) => out.push({ id, ok, message, field });
  if (rec.type !== "invoice") { add("type", false, rec.type === "credit_note" ? "This is a credit note, not an invoice" : "This does not look like an invoice", "type"); return out; }

  const names = { supplier: "supplier", number: "invoice number", date: "date", total: "total" };
  const missing = Object.keys(names).filter((f) => rec[f] === null || rec[f] === undefined || rec[f] === "");
  add("required", !missing.length, missing.length ? "Missing: " + missing.map((f) => names[f]).join(", ") : "Supplier, number, date and total are present", missing[0]);

  // a value the AI returned has to be visible in the text, unless a person typed it
  const flat = norm(text), nums = numbersIn(text), unseen = [];
  for (const f of ["supplier", "number", "po", "account"]) if (rec[f] && !edited.includes(f) && !flat.includes(norm(rec[f]))) unseen.push(f);
  for (const f of ["subtotal", "tax", "total"]) if (toNumber(rec[f]) && !edited.includes(f) && !nums.some((n) => near(n, toNumber(rec[f])))) unseen.push(f);
  if (rec.date && !edited.includes("date") && !dateInText(rec.date, text)) unseen.push("date");
  if ((rec.lines || []).some((l) => toNumber(l.amount) && !nums.some((n) => near(n, Math.abs(toNumber(l.amount)))))) unseen.push("a line amount");
  add("in_text", !unseen.length, unseen.length ? "Not found in the document: " + unseen.join(", ") : "Every value was found in the document", unseen[0]);

  const several = invoiceNumbers(text);
  if (several.length > 1) add("single", false, "The message seems to hold more than one invoice");

  const sub = toNumber(rec.subtotal), tax = toNumber(rec.tax), total = toNumber(rec.total), extra = toNumber(rec.shipping) || 0;
  const lines = (rec.lines || []).map((l) => toNumber(l.amount)).filter((n) => n !== null);
  const sum = lines.reduce((a, b) => a + b, 0);
  const base = sub ?? (lines.length ? sum : null);
  const problems = [];
  if (lines.length && sub !== null && !near(sum, sub) && !near(sum + extra, sub)) problems.push(`the lines add up to ${money(sum)}, the subtotal says ${money(sub)}`);
  if (base !== null && total !== null) {
    const inside = !extra || lines.some((n) => near(n, extra)) || (lines.length > 0 && sub !== null && near(sum + extra, sub)); // shipping is already part of the subtotal
    const full = base + (tax || 0) + extra;
    if (!near(full, total) && !(inside && near(full - extra, total))) problems.push(`the parts add up to ${money(full)}, the total says ${money(total)}`);
  }
  // Only the total was read, but the text shows other amounts: then the parts were missed, and nobody has added them up
  const others = base === null && total !== null ? (text.match(/[€$£]\s?\d[\d.,]*|\d[\d.,]*\s?€|\d[\d.,]*[.,]\d{2}(?!\d)/g) || []).map(toNumber).filter((n) => !near(n, Math.abs(total))) : [];
  if (others.length) problems.push("only the total was read, and the document shows more amounts");
  if (total !== null) add("sums", !problems.length, problems.length ? "Please check the amounts: " + problems.join("; ") : base === null ? "Only a total is given, nothing to add up" : "The amounts add up", "total");

  const seen = Object.keys(CURRENCY).filter((c) => CURRENCY[c].test(text));
  const other = OTHER_MONEY.exec(text)?.[0];
  if (other && !edited.includes("currency")) add("currency", false, `The document shows ${other}. Only euro, dollar and pound are set up`, "currency");
  else if (seen.length) add("currency", seen.includes(rec.currency) || edited.includes("currency"), seen.includes(rec.currency) ? "The currency is in the document" : `The document shows ${seen.join(", ")}, the record says ${rec.currency || "nothing"}`, "currency");

  const supplier = findSupplier(rec.supplier);
  add("supplier", !!supplier, supplier ? "Known supplier" : "Supplier is not on the list", "supplier");
  if (rec.number) {
    const twin = filed.some((f) => norm(f.number) === norm(rec.number) && (!supplier || norm(f.supplier) === norm(supplier.name)));
    add("duplicate", !twin, twin ? `Invoice ${rec.number} was already filed` : "Not filed before", "number");
  }
  const order = ORDERS.find((o) => norm(o.po) === norm(rec.po) || "po" + norm(rec.po) === norm(o.po));
  if (!rec.po) add("order", false, "No purchase order number", "po");
  else if (!order) add("order", false, `Purchase order ${rec.po} is not on the open list`, "po");
  else add("order", !supplier || order.supplier === supplier.name, !supplier || order.supplier === supplier.name ? "Purchase order matches the supplier" : `${order.po} belongs to ${order.supplier}`, "po");
  if (supplier) {
    // when the AI returned no account, the text itself has to show the known one and no other
    const printed = [...new Set((text.match(/TEST-ACC-\d+/gi) || []).map(norm))];
    const same = rec.account ? norm(rec.account) === norm(supplier.account) : printed.length === 1 && printed[0] === norm(supplier.account);
    add("account", same, same ? "Bank account matches the one on file" : !rec.account ? (printed.length ? "The document shows a bank account that is not the one on file" : "No bank account was found. Look at the document before paying") : "Bank account differs from the one on file. Call the supplier on a known number", "account");
  }
  if (rec.date) add("date", realDate(rec.date) && rec.date <= today, !realDate(rec.date) ? "This is not a real date in the form YYYY-MM-DD" : rec.date > today ? "The invoice date is in the future" : "The date is valid", "date");
  return out;
}
export const isReady = (checks) => checks.length > 0 && checks.every((c) => c.ok);

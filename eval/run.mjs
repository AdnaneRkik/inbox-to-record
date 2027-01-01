// Reads all 20 documents once, writes eval/results.md and the saved results the page shows.
import { writeFileSync } from "node:fs";
import { DOCUMENTS } from "./documents.mjs";
import { readDocument, MODEL } from "../functions/_lib/inbox/core.js";
import { norm } from "../functions/_lib/inbox/checks.js";
import { restAi } from "../scripts/rest-ai.mjs";
const ai = restAi(), rows = [];
let next = 0, units = 0;
await Promise.all(Array.from({ length: 5 }, async () => {
  while (next < DOCUMENTS.length) {
    const i = next++, d = DOCUMENTS[i];
    const r = await readDocument(ai, d.text, { today: "2026-12-28" });
    units += r.usage?.neurons || 0;
    const wrong = Object.keys(d.want).filter((f) => {
      const a = r.record?.[f] ?? null, b = d.want[f];
      return typeof b === "number" ? a === null || Math.abs(a - b) > 0.005 : norm(a) !== norm(b);
    });
    const failed = r.checks.filter((c) => !c.ok).map((c) => c.id);
    rows[i] = { d, r, wrong, failed, fields: Object.keys(d.want).length, routeOk: r.ready === (d.hold.length === 0), reasonOk: d.hold.every((h) => failed.includes(h)) };
  }
}));
const fields = rows.reduce((n, r) => n + r.fields, 0), wrong = rows.reduce((n, r) => n + r.wrong.length, 0);
const sum = {
  date: new Date().toISOString().slice(0, 10), documents: rows.length, problems: rows.filter((r) => r.d.hold.length).length, fields, fieldsRight: fields - wrong,
  routed: rows.filter((r) => r.routeOk).length, slipped: rows.filter((r) => r.d.hold.length && r.r.ready).length, heldForNothing: rows.filter((r) => !r.d.hold.length && !r.r.ready).length,
  misses: rows.filter((r) => r.wrong.length || !r.routeOk || !r.reasonOk).map((r) => ({ id: r.d.id, subject: r.d.subject, wrong: r.wrong.map((f) => `${f}: got ${r.r.record?.[f] ?? "nothing"}, expected ${r.d.want[f] ?? "nothing"}`), route: r.routeOk ? "right" : r.r.ready ? "went through, should have been held" : "held, should have gone through", failed: r.failed })),
};
const cell = (s) => String(s).replace(/\|/g, "/");
const md = `# Test results

Run on ${sum.date} with \`${MODEL}\`. Each document was read once.

| Measure | Result |
|---|---|
| Fields read correctly | ${sum.fieldsRight} of ${sum.fields} |
| Documents sent the right way (through or to a person) | ${sum.routed} of ${sum.documents} |
| Problem documents that slipped through | ${sum.slipped} of ${rows.filter((r) => r.d.hold.length).length} |
| Good documents held for no reason | ${sum.heldForNothing} of ${rows.filter((r) => !r.d.hold.length).length} |

The documents were written for this project, so this shows how it does on them and is not a forecast for real invoices.

| | Document | Expected | Got | Wrong fields |
|---|---|---|---|---|
${rows.map((r) => `| ${r.routeOk && r.reasonOk && !r.wrong.length ? "ok" : "**miss**"} | ${r.d.id} ${cell(r.d.subject)} | ${r.d.hold.length ? "hold: " + r.d.hold.join(", ") : "through"} | ${r.r.ready ? "through" : "hold: " + r.failed.join(", ")} | ${r.wrong.join(", ")} |`).join("\n")}
`;
writeFileSync("eval/results.md", md);
writeFileSync("public/score.json", JSON.stringify(sum));
writeFileSync("public/samples.json", JSON.stringify(rows.map((r) => ({ id: r.d.id, subject: r.d.subject, text: r.d.text, record: r.r.record }))));
console.log(md, JSON.stringify(sum.misses, null, 1), "\nAI units used:", Math.round(units));

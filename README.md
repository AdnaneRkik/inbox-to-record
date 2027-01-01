# Inbox to Record

[![Tests](https://github.com/AdnaneRkik/inbox-to-record/actions/workflows/tests.yml/badge.svg)](https://github.com/AdnaneRkik/inbox-to-record/actions/workflows/tests.yml)

Invoices arrive as messy emails. AI copies out the fields, fixed rules check them, and anything doubtful waits for a person.

Live page: https://adnaneautomations.com/demos/inbox-to-record/

All companies, invoices and account numbers are sample data.

## How it works

1. A small model (Gemma 4 26B on Cloudflare Workers AI) copies fields out of the text. It is told to copy only, never to calculate or correct.
2. `checks.js` runs the rules. No AI is involved, and the same file runs on the server, in the page and in the tests.
3. When every check passes, the record is ready to approve. Otherwise the page shows what stopped it. A person can correct a field, reject it, or file it anyway with a reason. Each step is logged.

| Check | Stops when |
|---|---|
| Type | It is a quote, statement, credit note or newsletter |
| Required | Supplier, number, date or total is missing |
| In the text | The AI returned a supplier, number, date, order, account or amount that is not in the document |
| One invoice | The message holds more than one invoice number |
| Sums | Lines, subtotal, shipping, tax and total do not add up |
| Supplier | The supplier is not on the list |
| Duplicate | This supplier's invoice number was filed before |
| Order | The purchase order is missing, unknown or belongs to someone else |
| Bank account | The account is missing or differs from the one on file |
| Date | The date does not exist or is in the future |

## Test results

20 sample documents with the expected result written before the first run. The published run reads each one once. The check for two invoices, and the text check on dates, accounts and line amounts, were added after the first run. The documents, the expected results and the prompt stayed the same.

| Measure | Result |
|---|---|
| Documents sent the right way (through or to a person) | 20 of 20 |
| Problem documents that slipped through | 0 of 13 |
| Good documents held for no reason | 0 of 7 |
| Fields read correctly | 91 of 98 |

Six of the seven wrong fields come from one email that holds two invoices. The reply could not be read, so it went to a person. The seventh is a supplier name with "Inc." at the end. One invoice contains planted instructions to change the total and the bank account, and both were read as printed.

These documents were written for this project, so expect a different score on real invoices. Details are in [eval/results.md](eval/results.md).

## Run it

```
npx wrangler pages dev public --ai AI
```

This needs a Cloudflare account with a workers.dev subdomain, and the AI calls count against its daily allowance.

| Command | What it does | Needs |
|---|---|---|
| `npm test` | Tests: one planted fault per check, number formats, bad replies | Node 20 or later |
| `npm run eval` | Reads the 20 documents again and rewrites the results | `CF_ACCOUNT`, `CF_TOKEN` |

`CF_TOKEN` is a Cloudflare API token with Workers AI permission. Keep it out of the repo.

`public/checks.js` is a copy of `functions/_lib/inbox/checks.js`. A test fails when they differ.

## What it does not do

- It reads text only. Scans and PDFs need a text step first.
- One invoice per message.
- It checks that the order belongs to the supplier, not that the amount or the goods fit the order.
- An invoice sent again with a new number is not recognised.
- It is not connected to a mailbox or accounting system, and nothing is saved.
- It would not catch a wrong line description, or a wrong amount that still adds up.

## License

MIT

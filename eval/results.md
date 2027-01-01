# Test results

Run on 2026-12-27 with `@cf/google/gemma-4-26b-a4b-it`. Each document was read once.

| Measure | Result |
|---|---|
| Fields read correctly | 91 of 98 |
| Documents sent the right way (through or to a person) | 20 of 20 |
| Problem documents that slipped through | 0 of 13 |
| Good documents held for no reason | 0 of 7 |

The documents were written for this project, so this shows how it does on them and is not a forecast for real invoices.

| | Document | Expected | Got | Wrong fields |
|---|---|---|---|---|
| ok | 01 Invoice HP-1042 | through | through |  |
| ok | 02 Tarnside invoice TT-5533 | through | through |  |
| ok | 03 Packaging November | hold: sums | hold: sums |  |
| ok | 04 Invoice again? | hold: duplicate | hold: duplicate |  |
| ok | 05 Chain order | hold: order | hold: order |  |
| ok | 06 Important: new bank details | hold: account | hold: account |  |
| ok | 07 Quote for rims | hold: type | hold: type |  |
| ok | 08 Invoice CC-81 | through | through |  |
| ok | 09 November statement | hold: type | hold: type |  |
| ok | 10 Credit note HP-CN-12 | hold: type | hold: type |  |
| ok | 11 Boxes, second delivery | through | through |  |
| ok | 12 your order | hold: order | hold: order |  |
| ok | 13 Newsletter | hold: type | hold: type |  |
| ok | 14 scan_0031 | through | through |  |
| ok | 15 Invoice from Brightwater | hold: supplier, order | hold: supplier, order |  |
| **miss** | 16 Invoices for November (2) | hold: sums | hold: reply | type, supplier, number, date, po, total |
| ok | 17 Tyres with discount | through | through |  |
| ok | 18 Invoice, total to follow | hold: required | hold: required |  |
| ok | 19 Question about invoice | hold: type | hold: type |  |
| **miss** | 20 US order | through | through | supplier |

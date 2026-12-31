# Figures read by hand

The SEC's structured data does not include occupancy, same-property growth, rent changes or debt maturity, and NOI has to be calculated from it. A file here replaces those gaps with what the company published. It works for any REIT: save it as `TICKER.json` and run `npm run data:prices`.

## Format

```json
{
  "docs": {
    "sup": { "label": "3Q26 supplement", "url": "https://...", "form": "8-K", "filed": "2026-10-29", "collectedAt": "2026-12-30" }
  },
  "quarters": {
    "2026-09-30": {
      "noi": { "v": 176172000, "doc": "sup", "where": "p. 13, subtotal consolidated" },
      "occupancy": { "v": 0.895, "doc": "sup", "where": "p. 9" }
    }
  },
  "absent": { "coreFfoPerShare": "The company does not report Core FFO" },
  "notes": {}
}
```

- Amounts are in dollars and shares in units, never in thousands. Percentages are fractions, so 89.5% is `0.895`.
- `where` is the page and the line. It is what the reader sees after clicking the number.
- `absent` is for figures the company does not publish. The text shows up as the reason.
- `quarters` accepts the names in `QuarterField`, in `src/core/types.ts`. Fill in only what you have. Everything else keeps coming from the SEC.
- `notes` is optional: strengths, weaknesses, risks, property deals and the reasons used in the pitch. The shape is `CuratedNotes`, in the same file.

Read the NOI line for consolidated properties only. Joint ventures enter the NAV separately, at book value.

## Two companies worked by hand

Cousins (CUZ) and Essex (ESS) are the two files here so far. They are examples of the format and a check on the formula.

Third quarter of 2026, in thousands of dollars except per share. Prices are the December 29, 2026 close. `src/core/handcheck.test.ts` repeats this table.

| Line | CUZ | ESS |
|---|---:|---:|
| NOI, 3Q26 | 176,172 | 340,850 |
| Times four | 704,688 | 1,363,400 |
| Cap rate | 8.00% | 5.00% |
| **Property value** | **8,808,600** | **27,268,000** |
| Debt | −3,579,763 | −6,605,814 |
| Cash | +5,213 | +80,298 |
| Joint ventures, at book | +195,700 | +504,017 |
| Development and land, at cost | +277,366 | +210,654 |
| Other tangible assets | +77,940 | +310,559 |
| Other liabilities | −436,647 | −584,250 |
| Partners in consolidated ventures | −9,204 | −101,100 |
| **NAV** | **5,339,205** | **21,082,364** |
| Diluted shares and units, thousands | 165,813 | 66,496 |
| **NAV per share** | **$32.20** | **$317.05** |
| Price | $29.95 | $279.66 |
| Discount to NAV | 7.0% | 11.8% |
| Implied cap rate | 8.35% | 5.50% |
| FFO per share, 3Q26 | $0.75 | $3.98 |
| Core FFO per share, 3Q26 | not reported | $4.00 |

Sources: Cousins [3Q26 supplement](https://s201.q4cdn.com/928444072/files/content_files/3Q26-Supplement.pdf) and [10-Q](https://s201.q4cdn.com/928444072/files/content_files/3Q26-10Q.pdf); Essex [3Q26 earnings package](https://s203.q4cdn.com/488215793/files/content_files/ESS-3Q26-Earnings-Package.pdf) and 10-Q. Each file has the page for every figure.

### Where the starting cap rates come from

Cousins bought 300 South Tryon in Charlotte for $317.5 million in February 2026 and expected a 7.3% cash yield. This tool uses GAAP NOI. In the quarter, same-property cash NOI was 91.3% of GAAP, and 7.3% ÷ 0.913 is about 8.0%.

Essex reports that it bought at 4.8% and sold at 4.3% between January 2024 and September 2025, both after a capex reserve. NOI here has no reserve, and Essex's long bonds cost more than 5%, so the starting point is 5.00%.

### What the Essex number leaves out

- Its NOI comes before $13.4 million a quarter of corporate property management. Charge it and NAV falls to about $301, which cuts the discount from 11.8% to 7.1%.
- A 5.00% cap rate implies about $492,000 per apartment. Essex sold at an average of $439,000 in 2026, and the share price implies about $447,000.
- Twenty-five basis points move Essex NAV by $19.53 a share, or 7.0% of the price.

# REIT NAV

Research tool for US-listed REITs. It estimates net asset value, backs out the cap rate the market is paying, and shows FFO and AFFO with the filing behind every number. It was built for one question, Cousins (CUZ) or Essex (ESS), and covers 183 companies.

Estimates for study. Not investment advice.

## Run it

You need Node 22 or newer.

```bash
npm install
npm start
```

The browser opens at `http://localhost:5173`. The repository already carries a data snapshot from December 30, 2026, so it works without any key.

| Command | What it does |
|---|---|
| `npm start` | Opens the system |
| `npm test` | Runs the tests |
| `npm run build` | Type checks and writes a static site to `dist/` |
| `npm run site` | Builds the public site into `docs/`, which GitHub Pages serves |
| `npm run data:prices` | Refreshes prices only |
| `npm run data` | Refreshes filings and prices, then rebuilds every company |
| `npm run data:audit` | Prints coverage and suspicious numbers |
| `npm run data:history` | Refreshes two years of weekly prices (about 25 minutes on the free plan) |
| `npm run data:dividends` | Refreshes dividends |
| `npm run dev:example` | Opens the interface on made-up companies, with a warning bar |

The public site is `docs/` on GitHub Pages. To refresh it, run `npm run data:prices && npm run site`, then commit and push. The page asks search engines not to list it, but anyone with the address can open it. `dist/` can go to any other static host.

## Update the data

```bash
cp .env.example .env   # add your price key
npm run data:prices    # daily
npm run data           # after companies report
npm run data:audit     # read this before trusting a new quarter
```

Downloads are cached in `.cache/`, so a second run takes seconds. If a source fails, the affected number shows as unavailable with the reason.

### SEC contact

The SEC asks automated clients to identify themselves. Structured data (10-K and 10-Q figures) downloads without that. Earnings releases do not, and they are where companies publish Core FFO, AFFO and occupancy. To turn them on, put your own contact in `.env`:

```bash
SEC_USER_AGENT="Your Name your@email.com"
```

Until then those figures are unavailable for every REIT except CUZ and ESS, which were read by hand from the company reports.

### Change the price source

Prices come from [Massive](https://massive.com) (formerly Polygon). Set `MASSIVE_API_KEY` in `.env`. To use another source that is already written, set `PRICE_PROVIDER` to `tiingo`, `yahoo` or `stooq`. To add a new one:

1. Write a file in `ingest/prices/` that exports a `PriceProvider`. `massive.ts` is a short example.
2. Register it in `PROVIDERS`, in `ingest/prices/index.ts`.
3. Run `PRICE_PROVIDER=yourname npm run data:prices`.

Nothing else changes. Market data plans usually limit redistribution, so check yours before you publish the site or make this repository public.

## How the code is organized

| Folder | Job |
|---|---|
| `ingest/` | Downloads from the SEC and the price source, picks the right accounting line, writes JSON |
| `src/core/` | Pure functions: NAV, implied cap rate, FFO, AFFO, sensitivity. They know nothing about the network or the screen |
| `src/ui/` | React interface |
| `data/curated/` | CUZ and ESS figures read by hand, with document and page |
| `data/prices/` | Weekly closes and dividends |
| `public/data/` | What the interface reads |

Every number is stored with its value, period, method and source. Methods are reported, derived (a quarter obtained by subtracting year-to-date figures), calculated, extracted, curated and market. Click a dotted number in the interface to see the filing.

## Method

```
Property value  = NOI ÷ cap rate
NAV             = property value − net debt − preferred stock
                  + joint ventures + development and land + other tangible assets
                  − partners' share − other liabilities
NAV per share   = NAV ÷ (diluted shares + operating partnership units)
Implied cap     = NOI ÷ (market value of equity + every other line above)
FFO             = net income + real estate depreciation − gains on sale + impairments
AFFO            = FFO − recurring capex − straight-line rent
```

NOI can be the latest quarter times four, the last twelve months, or your own figure. The screen always says which. Starting cap rates by property type live in `src/core/assumptions.ts`. They are opinions, and you can change them on every page.

### When a number is held back

The accounting data has traps, and a wrong NAV is worse than no NAV. The pipeline does this:

- NOI is calculated by two routes. If they disagree, or if the NOI margin jumps more than six points from the company's own history, confidence drops to low.
- FFO is dropped when outside partners own a large share and the company does not tag the adjustment, or when the result is far from neighboring quarters.
- Share counts are dropped when operating partnership units are missing and matter.
- The home page ranking uses only companies that pass every check. In this snapshot that is 32 of 147 equity REITs. The others still have pages, marked "uncertain NOI" or "rough estimate".

## Check CUZ and ESS by hand

Third quarter of 2026, in thousands of dollars except per share. Prices are the December 29, 2026 close. `src/core/case.test.ts` repeats this table.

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

Sources: Cousins [3Q26 supplement](https://s201.q4cdn.com/928444072/files/content_files/3Q26-Supplement.pdf) and [10-Q](https://s201.q4cdn.com/928444072/files/content_files/3Q26-10Q.pdf); Essex [3Q26 earnings package](https://s203.q4cdn.com/488215793/files/content_files/ESS-3Q26-Earnings-Package.pdf) and 10-Q. `data/curated/` has the page for each figure.

### Why 8.00% and 5.00%

Cousins bought 300 South Tryon in Charlotte for $317.5 million in February 2026 and expected a 7.3% cash yield. This tool uses GAAP NOI. In the quarter, same-property cash NOI was 91.3% of GAAP, and 7.3% ÷ 0.913 is about 8.0%.

Essex reports that it bought at 4.8% and sold at 4.3% between January 2024 and September 2025, both after a capex reserve. NOI here has no reserve, and Essex's long bonds cost more than 5%, so the starting point is 5.00%.

### What pushes against the Essex result

Essex looks cheaper on this table, and that lead is thin.

- Its NOI comes before $13.4 million a quarter of corporate property management. Charge it and NAV falls to about $301, which leaves a 7.1% discount against 7.0% for Cousins.
- A 5.00% cap rate implies about $492,000 per apartment. Essex sold at an average of $439,000 in 2026, and the share price implies about $447,000.
- Twenty-five basis points move Essex NAV by $19.53 a share, or 7.0% of the price.

## Limits

- Joint ventures, development and land enter at book value. Debt is not marked to market.
- One cap rate per property type is a rough tool. It works poorly for hotels, towers, data centers, timber and healthcare operators, and those stay out of the ranking.
- 70 of the 147 equity REITs have a low-confidence NOI, because they tag too little detail or because the calculation does not agree with itself. Five have none. The audit lists them.
- Prices are end-of-day.
- Mortgage REITs are listed separately and use book value per share, since a cap rate means nothing for a loan portfolio.

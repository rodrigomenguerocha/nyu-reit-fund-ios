# REIT NAV

Research tool for 183 US-listed REITs. It estimates net asset value (NAV), backs out the cap rate the market is paying, and shows FFO and AFFO with the filing behind every number. You choose the companies. None gets special treatment.

Open it at https://rodrigomenguerocha.github.io/nyu-reit-fund-ios/docs/ (the address needs the `/docs/` at the end).

Estimates for study. Not investment advice.

## Run it

You need Node 22 or newer.

```bash
npm install
npm start
```

The browser opens at `http://localhost:5173`. The repository already carries a data snapshot with December 31, 2026 prices, so it works without any key.

What you can do on screen:

- **List.** Search, filter by property type, sort, and click the colored badge to switch it between price change, price vs. NAV, implied cap rate, dividend yield and market cap. "Add" on a company page puts it in My REITs, saved in your browser.
- **Company page.** Price and NAV per share on one chart, from one month to two years. NAV moves on the day each 10-Q or 10-K came out. Then the NAV math line by line. Move the cap rate and everything follows. The ruler and the sensitivity chart mark three cap rates: yours, the one in the share price and the average of its peers.
- **Cap rates by market.** The average implied cap rate of each market, or of each property type, and which REITs trade below it. Below means expensive next to the peers. Each REIT comes with its NAV per share.
- **Properties.** On a company page, what it owns: type, location and NOI of each property. Only CUZ (43 properties) and ESS (by county) are loaded so far.
- **Compare.** Any two to five REITs, side by side. The choice is in the address, so you can send the link.
- **Acronyms.** Point at one, or tap it on a phone, to see what it means.

| Command | What it does |
|---|---|
| `npm start` | Opens the system |
| `npm test` | Runs the tests |
| `npm run build` | Type checks and writes a static site to `dist/` |
| `npm run site` | Builds the public site into `docs/`, which GitHub Pages serves |
| `npm run data -- --offline` | Rebuilds every file from the cache, with nothing downloaded |
| `npm run data:prices` | Refreshes prices only |
| `npm run data` | Refreshes filings and prices, then rebuilds every company |
| `npm run data:audit` | Prints coverage and suspicious numbers |
| `npm run data:history` | Refreshes the chart: daily closes for six months, weekly for two years (about 45 minutes from zero on the free plan, and it resumes if interrupted) |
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

Until then occupancy, same-property growth, rent changes and debt maturity are missing for almost every REIT. The alternative is to read a company's report by hand and save it as a file in `data/curated/`. The [guide there](data/curated/README.md) explains the format.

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
| `src/jsx/` | Wraps the text on screen so that acronyms in `src/core/glossary.ts` get their explanation. A new acronym only needs an entry there |
| `data/curated/` | Company figures read by hand, with document and page. Optional, one file per ticker |
| `data/assets/` | Property lists copied from company documents, one file per ticker. The shape is `AssetList`, in `src/core/types.ts` |
| `data/prices/` | Closing prices and dividends |
| `public/data/` | What the interface reads |

Every number is stored with its value, period, method and source. Methods are reported, derived (a quarter obtained by subtracting year-to-date figures), calculated, extracted, curated and market. Click a number in the interface to see the filing.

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

### Averages by market

`src/core/markets.ts` groups equity REITs and averages the cap rate their share price implies. By size means all the NOI of the market over all its property value. A REIT stays out of the average when its NOI is uncertain, its price stopped, its joint ventures have no stated value or its cap rate falls outside 2.5% to 15%. It still shows in the table, with the reason. A market with fewer than three REITs left, or with mixed property types, shows an average in gray and names nobody as below it. A gap under 25 basis points counts as in line.

### When a number is held back

The accounting data has traps, and a wrong NAV is worse than no NAV. The pipeline does this:

- NOI is calculated by two routes. If they disagree, or if the NOI margin jumps more than six points from the company's own history, confidence drops to low.
- Every quarter reads NOI from the same accounting lines as the latest one, when they exist, so growth and the NAV line compare like with like. A quarter that still stands out is left off the NAV line, and the page says why.
- The NAV line uses one cap rate, yours, on every date. It shows what changed in the company, not what buyers were paying at the time.
- FFO is dropped when outside partners own a large share and the company does not tag the adjustment, or when the result is far from neighboring quarters.
- Development and land that a company publishes only in the 10-K are carried until the next one, with the date on the page. A project finished in between counts twice, because it already earns NOI. In this snapshot: IRM, MAC, PLD, SPG, SQFT, UHT, UMH and WPC. PLD tags land and no construction. If a company used to publish the line every quarter and stopped, as CLDT did, nothing is carried.
- A stock with no close for more than a week is marked as stopped and leaves the ranking. In this snapshot: AHT, CHMI, LXP and SITC.
- Share counts are dropped when operating partnership units are missing and matter.
- The ranking in Market overview uses only companies that pass every check. In this snapshot that is 32 of 147 equity REITs. The others still have pages, marked "uncertain NOI" or "rough estimate".

## Check the math by hand

[data/curated/README.md](data/curated/README.md) works through two companies line by line, from the published report to NAV per share. `src/core/handcheck.test.ts` repeats both.

## Limits

- Joint ventures, development and land enter at book value. Debt is not marked to market.
- One cap rate per property type is a rough tool. It works poorly for hotels, towers, data centers, cold storage, timber and healthcare operators, and those stay out of the ranking.
- 67 of the 147 equity REITs have a low-confidence NOI, because they tag too little detail or because the calculation does not agree with itself. Five have none. The audit lists them.
- The property list is missing for every other REIT. It sits in the 10-K (Item 2 and Schedule III), and the SEC only sends full documents to tools that state a contact. Few companies publish NOI per property, so most lists will carry type and location without it.
- Prices are end-of-day.
- Mortgage REITs are listed separately and use book value per share, since a cap rate means nothing for a loan portfolio.

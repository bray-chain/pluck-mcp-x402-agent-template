# Pluck MCP + x402 Ecommerce / TikTok Shop Agent Template

A clean, working, zero-dependency starter kit for [Pluck](https://plucklive.com) —
the ecommerce / TikTok Shop agent API that turns any product URL into an
interactive 9:16 AI shopping host. Two runnable scripts (Node.js **and**
Python, both dependency-free), a copy-paste MCP install, real MCP tool calls,
and a live x402 v2 + Tempo MPP payment-challenge inspection. Every call in
this repo was run live against `https://plucklive.com` on 2026-12-09 — no key,
no wallet, no payment.

> Built as an open-source example for a Pluck Taskmarket bounty.

## What Pluck is

Pluck turns any Shopify or TikTok Shop product URL into a grounded 24/7
interactive AI host shoppers can question live and buy from in one tap, and
exports ready-to-post 9:16 TikTok MP4 clips. For agents it exposes:

- **16 pay-per-call x402 v2 endpoints** (Base USDC, `eip155:8453`) with a
  dual-rail Tempo MPP option (chain `4217`) — $0.002–$0.05 per call, no API
  key or subscription required.
- **Official MCP server** at `https://plucklive.com/api/mcp` (registry:
  `com.plucklive/pluck`), 16 tools, no auth.
- **Free `/api/v1/*` preview mirrors** of the read-only endpoints, plus a
  free `POST /api/tools/score-hook` — everything in this repo runs on those,
  so the demo costs $0.

Docs: <https://plucklive.com/agents> · OpenAPI: <https://plucklive.com/openapi.json>

## One-line MCP install (Claude Code / Cursor)

```bash
claude mcp add --transport http pluck https://plucklive.com/api/mcp
```

Or paste into Claude Desktop / Cursor / Codex (`mcp.json` in this repo):

```json
{
  "mcpServers": {
    "pluck": { "url": "https://plucklive.com/api/mcp" }
  }
}
```

## Quickstart

```bash
node pluck.mjs demo          # run every free call once, print one JSON summary
python3 pluck_demo.py        # same demo in Python, writes sample-output.json
python3 pluck_demo.py --out sample-output-py.json

npm run demo                 # node pluck.mjs demo
npm run demo:py              # python3 pluck_demo.py
```

Requires Node 18+ **or** Python 3.9+, and internet access. No dependencies to
install, no `.env`, no keys.

Individual commands (Node; the Python demo runs the same calls in one go):

```bash
node pluck.mjs markdown https://plucklive.com/for/skincare
node pluck.mjs github vercel/next.js
node pluck.mjs domain plucklive.com
node pluck.mjs email hello@plucklive.com
node pluck.mjs seo https://plucklive.com
node pluck.mjs shopify https://plucklive.com/for/skincare
node pluck.mjs techstack https://plucklive.com
node pluck.mjs score-hook "Stop buying bitter brown matcha, look at this electric emerald foam." "Ceremonial Uji Matcha"
node pluck.mjs score-hook-rest
node pluck.mjs mcp-ping       # MCP initialize handshake
node pluck.mjs mcp-tools      # initialize + list all 16 tools
node pluck.mjs mcp-drops      # list live interactive shopping drops via MCP
node pluck.mjs mcp-score      # score the matcha hook via MCP tool call
node pluck.mjs mcp-extract https://plucklive.com/for/skincare
node pluck.mjs challenge /api/x402/shopify-extract?url=https://plucklive.com/for/skincare
```

## The 16 x402 endpoints (live price list, from `/openapi.json` + `/.well-known/x402.json`)

| Endpoint | Price | Returns |
| --- | --- | --- |
| `GET /api/x402/url-markdown?url=...` | $0.002 | Clean Markdown, title, headings, price, links, JSON-LD |
| `GET /api/x402/email-verify?email=...` | $0.002 | Live DNS MX, RFC syntax, disposable/role check, provider |
| `GET /api/x402/domain-intel?domain=...` | $0.002 | DNS A/MX/NS, SPF/DMARC, DNS provider, HTTPS headers |
| `GET /api/x402/github-repo?repo=owner/name` | $0.003 | Stars, forks, license, topics, latest release, README excerpt |
| `GET /api/x402/reddit-thread?url=...` | $0.004 | Public Reddit post + top 15 comments as clean JSON |
| `GET /api/x402/store-tech-stack?url=...` | $0.003 | Shopify/Woo/Webflow detector, payment rails, pixels, apps |
| `POST /api/x402/classify-intent` | $0.003 | Shopper comment/DM intent via Jev |
| `GET /api/x402/seo-meta-audit?url=...` | $0.005 | Technical SEO + AI/GEO readiness score (0–100), JSON-LD, robots/llms.txt |
| `GET /api/x402/shopify-extract?url=...` | $0.005 | Deterministic Shopify/store extractor: price, currency, variants, stock, images |
| `GET /api/x402/tiktok-compliance?script=...` | $0.005 | TikTok Shop / UGC policy violation screener via Jev |
| `GET /api/x402/score-hook?hook=...&product=...` | $0.01 | 0–3 TikTok retention score + verdict via Google Jev |
| `GET /api/x402/tiktok-script?product=...` | $0.02 | 3 viral hooks + timed 30 s shot-by-shot TikTok Shop script |
| `GET /api/x402/objection-replies?product=...&objection=...` | $0.02 | 5 live-host + comment objection replies (EN + FR) + camera cue |
| `POST /api/x402/score-hooks-batch` | $0.02 | Score + rank up to 10 hooks in one Jev call |
| `GET /api/x402/competitor-audit?url=...` | $0.03 | Store CRO score, missing trust signals, 5 checkout blockers, rewritten hooks |
| `GET /api/x402/product-pack?url=...` | $0.05 | Full grounded AI shopping host spec sheet, spoken intro, 4 buyer cue chips |

Payment: x402 v2, Base USDC (`0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`,
payee `0xF6e3166Bf52751813215A0e2BF2f96B6f7DdC228`, facilitator
`https://facilitator.payai.network`) or Tempo MPP (chain `4217`, OUSD
`0x20c0000000000000000000006a37DA5C996874BE` / USDC.e
`0x20C000000000000000000000b9537d11c60E8b50`).

## The 16 MCP tools (verified live via `tools/list`, 2026-12-09)

`extract_url_markdown`, `detect_store_tech_stack`, `classify_buyer_intent`,
`audit_seo_geo_meta`, `verify_email`, `inspect_domain_intel`,
`inspect_github_repo`, `extract_reddit_thread`, `extract_shopify_product`,
`check_tiktok_compliance`, `score_tiktok_hook`, `generate_tiktok_script`,
`generate_objection_replies`, `audit_product_url`, `ask_product_host`,
`list_live_drops`. Server identifies as `pluck-mcp` v1.2.0, protocol
`2025-06-18` (current, per `/.well-known/mcp.json`).

Unlike a bare `tools/list`, this repo's `mcp-tools` / `mcp-score` /
`mcp-drops` / `mcp-extract` commands run the full handshake first
(`initialize` → `notifications/initialized` → call). Calling `tools/list`
on its own hangs — verified live, and a common pitfall in other starters.

## Free vs paid lanes

| Lane | Auth | Cost | What it covers |
| --- | --- | --- | --- |
| `GET /api/v1/*` preview mirrors | none | $0 | url-markdown, github-repo, domain-intel, email-verify, seo-meta-audit, shopify-extract, store-tech-stack, reddit-thread, tiktok-compliance, score-hook |
| `POST /api/tools/score-hook` | none | $0 | TikTok hook scorer (same `gemini-decision-1` engine as the paid one) |
| MCP `https://plucklive.com/api/mcp` | none | $0 | handshake, tools/list, and tool calls (score, drops, extract, …) |
| `GET/POST /api/x402/*` | x402 payment or `x-pluck-key` header | $0.002–$0.05/call | the same capabilities, settled per call on Base USDC or Tempo MPP |

## Live output (captured 2026-12-09, full run in `sample-output.json`)

Exact commands run + live output from plucklive.com:

```bash
$ node pluck.mjs github vercel/next.js
{"repo":"vercel/next.js","url":"https://github.com/vercel/next.js","description":"The React Framework",
 "language":"JavaScript","license":"MIT","stars":144063,"forks":32690,"openIssues":4206,
 "latestRelease":{"tag":"v16.5.0", ...}}

$ node pluck.mjs mcp-drops
[{"id":"drop-uji-matcha","slug":"uji-first-harvest-matcha","title":"Uji Ceremonial Matcha, 40g Tin","priceUsd":38,
  "liveUrl":"https://plucklive.com/p/uji-first-harvest-matcha"},
 {"id":"drop-solis-mint","slug":"solis-botanical-mint-paste","title":"Solis Strong Mint Paste, 85ml","priceUsd":16, ...},
 {"id":"drop-kuro-dripper","slug":"kuro-obsidian-pour-over","title":"Kuro Ceramic Dripper, Matte Obsidian","priceUsd":54, ...},
 {"id":"drop-vela-honey","slug":"vela-chili-crisp-honey","title":"Vela Chili Crisp Honey, 210g Jar","priceUsd":19, ...}]

$ node pluck.mjs mcp-score
{"score":2.31,"verdict":"viral","probabilities":{"0":0.0154,"1":0.1028,"2":0.4344,"3":0.4474},
 "engine":"gemini-decision-1","latencyMs":220,
 "x402Endpoint":"https://plucklive.com/api/x402/score-hook", ...}
```

The full `node pluck.mjs demo` run (13 live calls, 2026-12-09T11:15:58Z) is
saved as `sample-output.json` (25,646 bytes, zero failed steps); the Python
run is `sample-output-py.json` (26,821 bytes). Raw per-call captures live in
`examples/live/` (18 files: MCP handshake + tool list + tool calls, v1 JSON
outputs, decoded 402 challenges, OpenAPI + well-known docs).

### What a paid call looks like before you pay

```bash
$ node pluck.mjs challenge /api/x402/shopify-extract?url=https://plucklive.com/for/skincare
# HTTP 402 Payment Required — decoded Payment-Required header (x402 v2):
# { "x402Version": 2, "accepts": [{ "scheme": "exact", "network": "eip155:8453",
#   "amount": "5000", "asset": "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",   <- USDC on Base, $0.005
#   "payTo": "0xF6e3166Bf52751813215A0e2BF2f96B6f7DdC228", "maxTimeoutSeconds": 300 }] }
# ... plus TWO Tempo MPP challenges in WWW-Authenticate (chain 4217, amount 5000,
# currencies 0x20c0...6a37DA5C996874BE and 0x20C0...b9537d11c60E8b50).
```

That 402 is the honest price tag. Nothing was charged to run any command in
this repo — the paid endpoints were only ever inspected, never settled.

## How it works

- **Free lane** — `/api/v1/*` preview mirrors return the same JSON shape as
  the paid endpoints, so you can prototype and test without a wallet.
- **Paid lane** — `/api/x402/*` returns HTTP 402 with an x402 v2 challenge
  in the `Payment-Required` header plus Tempo MPP challenges in
  `WWW-Authenticate`; the `challenge` command base64-decodes both so you can
  verify network, asset, amount and payee before paying.
- **MCP lane** — plain JSON-RPC 2.0 over Streamable HTTP; `initialize` +
  `notifications/initialized` + `tools/list` / `tools/call` need no auth and
  no session id. Responses may arrive as plain JSON or SSE (`data:` lines);
  both scripts parse either.

## Honest limitations (found by testing, not by reading the marketing page)

1. **Hook scores are probabilistic.** The same matcha hook scored **2.31
   "viral"** via `/api/v1/score-hook` and via the MCP `score_tiktok_hook`
   tool, but **2.19 "strong"** via `POST /api/tools/score-hook` — and the
   REST endpoint returned the identical 2.19 (same probabilities, 5 runs in
   a row), so that lane looks cached while the others re-sample. Re-run to
   see variance; never quote a score as a fixed fact.
2. **MCP has a cold start.** The first `initialize` took ~13 s; the full
   Node demo took 61 s for 13 calls, the Python demo 7–9 s warm. The CLI
   uses a 90 s per-call timeout with one retry on transient network errors.
3. **`tools/list` on its own hangs.** The server needs the handshake
   sequence first. This repo always handshakes before listing or calling
   tools.
4. **Paid endpoints genuinely cost money per call.** There is no free tier
   for the Jev-scored tools beyond the free mirrors; the 402 challenge is
   the only free look you get. The Tempo MPP rail was decoded but never
   settled in this test.
5. **The free preview is thin on some pages.** `url-markdown` on the Pluck
   skincare page returns 136 words of markdown — the extractor is
   deterministic, not an LLM, so JS-heavy pages come back sparse. Try it on
   a real Shopify product page for the full output.
6. **MCP is read-only tooling, not a wallet.** The server never signs or
   pays for you — your agent/client settles any x402 payment out of band.
7. **`/api/v1/*` mirrors are undocumented previews.** They are not in the
   OpenAPI spec or on `/agents` — they were found by testing and verified
   live on 2026-12-09. Rate limits and availability can change.

## Files

| File | What it is |
| --- | --- |
| `pluck.mjs` | The Node CLI — all commands, zero dependencies |
| `pluck_demo.py` | The Python demo — same calls, standard library only |
| `sample-output.json` | Full live `node pluck.mjs demo` output (2026-12-09) |
| `sample-output-py.json` | Full live `python3 pluck_demo.py` output (2026-12-09) |
| `mcp.json` | Drop-in MCP client config (Claude Desktop / Cursor / Codex) |
| `package.json` | Metadata + `npm run demo` / `npm run demo:py` / `npm run mcp-tools` |
| `examples/live/` | 18 raw live captures: MCP handshake + tools + calls, v1 JSON, 402 challenges, OpenAPI + well-known docs |
| `LICENSE` | MIT |

## License

MIT — see `LICENSE`.

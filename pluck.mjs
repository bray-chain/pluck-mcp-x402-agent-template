// pluck.mjs — Pluck MCP + x402 Ecommerce / TikTok Shop Agent Template
// Zero-dependency Node.js CLI (Node >= 18). No API key, no wallet, no payment
// needed to run any command here.
//
// Free lanes (verified live 2026-12-09):
//   - GET /api/v1/* preview mirrors (url-markdown, github-repo, domain-intel,
//     email-verify, seo-meta-audit, shopify-extract, store-tech-stack,
//     reddit-thread, tiktok-compliance, score-hook)
//   - POST /api/tools/score-hook (free TikTok hook scorer, no auth)
//   - MCP server https://plucklive.com/api/mcp (handshake + tools/list +
//     tools/call are free; the server never signs or pays for you)
// Paid lane (inspected only, never settled):
//   - GET/POST /api/x402/* returns HTTP 402 with an x402 v2 challenge
//     (Base USDC, eip155:8453) and a Tempo MPP challenge (chain 4217).
//     The `challenge` command decodes both so you can verify price/payee.
//
// Docs: https://plucklive.com/agents
// Built as an open-source example for a Pluck Taskmarket bounty.

const BASE = "https://plucklive.com";
const V1 = `${BASE}/api/v1`;
const MCP_URL = `${BASE}/api/mcp`;
const PROTOCOL_VERSION = "2025-06-18"; // current, per /.well-known/mcp.json
const TIMEOUT_MS = 90_000;

const MATCHA_HOOK =
  "Stop buying bitter brown matcha, look at this electric emerald foam.";

function b64urlDecode(s) {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  return Buffer.from(b64, "base64").toString("utf8");
}

/** Parse a response body that may be plain JSON or an SSE stream. */
function parseBody(text) {
  const t = text.trim();
  if (!t) return null;
  if (t.startsWith("{")) return JSON.parse(t);
  for (const line of t.split("\n")) {
    const l = line.trim();
    if (l.startsWith("data:")) {
      const payload = l.slice(5).trim();
      if (payload.startsWith("{")) return JSON.parse(payload);
    }
  }
  return { raw: t.slice(0, 2000) };
}

async function fetchJson(url, { method = "GET", body = undefined, retries = 1 } = {}) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        method,
        signal: ctrl.signal,
        headers: {
          Accept: "application/json, text/event-stream",
          "Content-Type": "application/json",
          "User-Agent": "pluck-mcp-x402-template/1.0",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const text = await res.text();
      let parsed;
      try {
        parsed = parseBody(text);
      } catch {
        parsed = { raw: text.slice(0, 2000) };
      }
      return { status: res.status, headers: Object.fromEntries(res.headers.entries()), body: parsed };
    } catch (err) {
      // Transient network blip (eg. egress proxy hiccup): retry once.
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 3000));
        continue;
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }
}

// --- MCP (Streamable HTTP, JSON-RPC 2.0) -------------------------------------
// The server is stateless (no Mcp-Session-Id) but requires the handshake
// sequence first: initialize -> notifications/initialized -> tools/list or
// tools/call. Calling tools/list on its own hangs — verified live 2026-12-09.
let mcpId = 0;

async function mcpHandshake() {
  const init = await fetchJson(MCP_URL, {
    method: "POST",
    body: {
      jsonrpc: "2.0",
      id: ++mcpId,
      method: "initialize",
      params: {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: {},
        clientInfo: { name: "pluck-mcp-x402-template", version: "1.0.0" },
      },
    },
  });
  if (init.status !== 200 || !init.body?.result) {
    throw new Error(`MCP initialize failed: HTTP ${init.status}`);
  }
  await fetchJson(MCP_URL, {
    method: "POST",
    body: { jsonrpc: "2.0", method: "notifications/initialized" },
  });
  return init.body;
}

async function mcpCall(method, params = {}) {
  const res = await fetchJson(MCP_URL, {
    method: "POST",
    body: { jsonrpc: "2.0", id: ++mcpId, method, params },
  });
  if (res.status !== 200) throw new Error(`MCP ${method} failed: HTTP ${res.status}`);
  if (res.body?.error) throw new Error(`MCP ${method} error: ${JSON.stringify(res.body.error)}`);
  return res.body;
}

function mcpText(result) {
  // tools/call returns { content: [{ type: "text", text: "<JSON string>" }] }
  const text = result?.content?.[0]?.text;
  if (typeof text === "string") {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
  return result;
}

// --- x402 / MPP challenge decoding ------------------------------------------
function decodeChallenge(res) {
  const out = { httpStatus: res.status };
  const pr = res.headers["payment-required"];
  if (pr) {
    try {
      out.x402v2 = JSON.parse(b64urlDecode(pr));
    } catch {
      out.x402v2 = { error: "could not decode Payment-Required header" };
    }
  }
  // WWW-Authenticate carries one Payment challenge per rail (Tempo MPP).
  // Format: Payment id="...", realm="...", method="tempo", intent="charge",
  // request="<base64url JSON>", ...
  const www = res.headers["www-authenticate"] || "";
  const mpp = [];
  for (const m of www.matchAll(/method="tempo"[^,]*, intent="charge", request="([^"]+)"/g)) {
    try {
      mpp.push(JSON.parse(b64urlDecode(m[1])));
    } catch {
      mpp.push({ error: "could not decode MPP request" });
    }
  }
  if (mpp.length) out.mppTempo = mpp;
  out.note =
    "402 = payment challenge only. Nothing was charged; the paid endpoints were inspected, never settled.";
  return out;
}

// --- Commands ----------------------------------------------------------------
const commands = {
  // Free /api/v1/* preview mirrors.
  markdown: async ([url]) => {
    if (!url) throw new Error("usage: markdown <url>");
    return fetchJson(`${V1}/url-markdown?url=${encodeURIComponent(url)}`);
  },
  github: async ([repo]) => {
    if (!repo) throw new Error("usage: github <owner/name>");
    return fetchJson(`${V1}/github-repo?repo=${encodeURIComponent(repo)}`);
  },
  domain: async ([domain]) => {
    if (!domain) throw new Error("usage: domain <domain>");
    return fetchJson(`${V1}/domain-intel?domain=${encodeURIComponent(domain)}`);
  },
  email: async ([email]) => {
    if (!email) throw new Error("usage: email <address>");
    return fetchJson(`${V1}/email-verify?email=${encodeURIComponent(email)}`);
  },
  seo: async ([url]) => {
    if (!url) throw new Error("usage: seo <url>");
    return fetchJson(`${V1}/seo-meta-audit?url=${encodeURIComponent(url)}`);
  },
  shopify: async ([url]) => {
    if (!url) throw new Error("usage: shopify <product-url>");
    return fetchJson(`${V1}/shopify-extract?url=${encodeURIComponent(url)}`);
  },
  techstack: async ([url]) => {
    if (!url) throw new Error("usage: techstack <store-url>");
    return fetchJson(`${V1}/store-tech-stack?url=${encodeURIComponent(url)}`);
  },
  reddit: async ([url]) => {
    if (!url) throw new Error("usage: reddit <thread-url>");
    return fetchJson(`${V1}/reddit-thread?url=${encodeURIComponent(url)}`);
  },
  compliance: async ([script]) => {
    if (!script) throw new Error("usage: compliance <script-text>");
    return fetchJson(`${V1}/tiktok-compliance?script=${encodeURIComponent(script)}`);
  },
  "score-hook": async ([hook, product]) => {
    if (!hook) throw new Error("usage: score-hook <hook-text> [product]");
    const q = new URLSearchParams({ hook, ...(product ? { product } : {}) });
    return fetchJson(`${V1}/score-hook?${q}`);
  },

  // Free REST scorer (POST, no auth) — same engine as the paid x402 one.
  "score-hook-rest": async ([hook, product]) => {
    const h = hook || MATCHA_HOOK;
    return fetchJson(`${BASE}/api/tools/score-hook`, {
      method: "POST",
      body: { hook: h, ...(product ? { product } : { product: "Ceremonial Uji Matcha" }) },
    });
  },

  // Live x402 v2 + Tempo MPP challenge inspection (expects HTTP 402).
  challenge: async ([endpoint]) => {
    if (!endpoint) {
      throw new Error(
        "usage: challenge <x402-path-and-query>  e.g. challenge /api/x402/shopify-extract?url=https://plucklive.com/for/skincare",
      );
    }
    const url = endpoint.startsWith("http") ? endpoint : `${BASE}${endpoint}`;
    const res = await fetchJson(url);
    return decodeChallenge(res);
  },

  // MCP server: handshake + catalogue + real tool calls (all free).
  "mcp-ping": async () => mcpHandshake(),
  "mcp-tools": async () => {
    await mcpHandshake();
    return mcpCall("tools/list");
  },
  "mcp-score": async ([hook, product]) => {
    await mcpHandshake();
    const r = await mcpCall("tools/call", {
      name: "score_tiktok_hook",
      arguments: { hook: hook || MATCHA_HOOK, productTitle: product || "Ceremonial Uji Matcha" },
    });
    return mcpText(r.result);
  },
  "mcp-drops": async () => {
    await mcpHandshake();
    const r = await mcpCall("tools/call", { name: "list_live_drops", arguments: {} });
    return mcpText(r.result);
  },
  "mcp-extract": async ([url]) => {
    if (!url) throw new Error("usage: mcp-extract <url>");
    await mcpHandshake();
    const r = await mcpCall("tools/call", {
      name: "extract_url_markdown",
      arguments: { url },
    });
    return mcpText(r.result);
  },

  // One-shot demo: every free call once, one JSON summary on stdout.
  // Each step is guarded: a failed step is recorded as {error} instead of
  // aborting the whole demo, so the output stays honest about what ran.
  demo: async () => {
    const step = (name) => console.error(`[demo] ${name} ...`);
    const out = {
      generated_at_utc: new Date().toISOString(),
      base: BASE,
      note: "All calls below are free (no key, no wallet, no payment). Paid x402 endpoints were only inspected (402), never settled.",
    };
    const runStep = async (key, fn) => {
      try {
        out[key] = await fn();
      } catch (err) {
        out[key] = { error: err.message };
        console.error(`[demo] ${key} FAILED: ${err.message}`);
      }
    };
    step("v1_markdown");
    await runStep("v1_markdown", async () => (await commands.markdown(["https://plucklive.com/for/skincare"])).body);
    step("v1_github");
    await runStep("v1_github", async () => (await commands.github(["vercel/next.js"])).body);
    step("v1_domain");
    await runStep("v1_domain", async () => (await commands.domain(["plucklive.com"])).body);
    step("v1_email");
    await runStep("v1_email", async () => (await commands.email(["hello@plucklive.com"])).body);
    step("v1_seo");
    await runStep("v1_seo", async () => (await commands.seo(["https://plucklive.com"])).body);
    step("v1_score_hook");
    await runStep("v1_score_hook", async () => (await commands["score-hook"]([MATCHA_HOOK, "Ceremonial Uji Matcha"])).body);
    step("rest_score_hook");
    await runStep("rest_score_hook", async () => (await commands["score-hook-rest"]([MATCHA_HOOK, "Ceremonial Uji Matcha"])).body);
    step("mcp_initialize");
    await runStep("mcp_initialize", async () => mcpHandshake());
    step("mcp_tools");
    await runStep("mcp_tools", async () => mcpCall("tools/list"));
    step("mcp_list_drops");
    await runStep("mcp_list_drops", async () =>
      mcpText((await mcpCall("tools/call", { name: "list_live_drops", arguments: {} })).result));
    step("mcp_score_hook");
    await runStep("mcp_score_hook", async () =>
      mcpText(
        (
          await mcpCall("tools/call", {
            name: "score_tiktok_hook",
            arguments: { hook: MATCHA_HOOK, productTitle: "Ceremonial Uji Matcha" },
          })
        ).result,
      ));
    step("mcp_extract_markdown");
    await runStep("mcp_extract_markdown", async () =>
      mcpText(
        (
          await mcpCall("tools/call", {
            name: "extract_url_markdown",
            arguments: { url: "https://plucklive.com/for/skincare" },
          })
        ).result,
      ));
    step("x402_challenge");
    await runStep("x402_challenge", async () => {
      const ch = await fetchJson(`${BASE}/api/x402/shopify-extract?url=${encodeURIComponent("https://plucklive.com/for/skincare")}`);
      return decodeChallenge(ch);
    });
    return out;
  },
};

const USAGE = `Pluck MCP + x402 starter — usage:
  node pluck.mjs <command> [args]

Free /api/v1/* preview mirrors:
  markdown <url>        URL -> clean Markdown + title/price/links/JSON-LD
  github <owner/name>   public repo stars/forks/license/release
  domain <domain>       DNS + SPF/DMARC + HTTPS headers
  email <address>       MX lookup + syntax/disposable check
  seo <url>             Technical SEO + AI/GEO readiness audit (0-100)
  shopify <product-url> structured Shopify/store extractor
  techstack <store-url> platform / payment rails / pixels detector
  reddit <thread-url>   Reddit post + top 15 comments as JSON
  compliance <script>   TikTok Shop / UGC policy screener
  score-hook <hook> [product]   free 3-second TikTok hook scorer (0-3)
  score-hook-rest [hook] [product]  same scorer via POST /api/tools/score-hook

Paid lane (inspection only, never settles):
  challenge <x402-path> live 402 challenge decoded (x402 v2 + Tempo MPP)

Official MCP server (https://plucklive.com/api/mcp):
  mcp-ping              initialize handshake
  mcp-tools             initialize + list all 16 tools
  mcp-score [hook] [product]  score a hook via MCP tool call
  mcp-drops             list live interactive shopping drops via MCP
  mcp-extract <url>     extract URL markdown via MCP tool call

  demo                  run every free call once, print one JSON summary

Docs: https://plucklive.com/agents — paid endpoints: /api/x402/* ($0.002-$0.05/call, Base USDC)`;

const [cmd, ...args] = process.argv.slice(2);
if (!cmd || !commands[cmd]) {
  console.error(USAGE);
  process.exit(cmd ? 1 : 0);
}

try {
  const result = await commands[cmd](args);
  // For 2xx REST calls, print just the JSON body (matches the README excerpts);
  // errors keep the full {status, headers, body} so the failure stays visible.
  const out =
    result && typeof result === "object" && "status" in result && "body" in result &&
    result.status >= 200 && result.status < 300
      ? result.body
      : result;
  console.log(JSON.stringify(out, null, 2));
} catch (err) {
  console.error("error:", err.message);
  process.exit(1);
}

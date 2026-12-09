#!/usr/bin/env python3
"""Pluck MCP + x402 starter: runnable Python demo against Pluck's live APIs.

Standard library only. No API key, no wallet, no payment.

Free lanes used (verified live 2026-12-09):
  - GET /api/v1/* preview mirrors (url-markdown, github-repo, domain-intel,
    email-verify, seo-meta-audit, score-hook)
  - POST /api/tools/score-hook (free TikTok hook scorer)
  - MCP server https://plucklive.com/api/mcp (handshake + tools/list +
    tools/call are free; the server never signs or pays for you)
Paid lane: GET /api/x402/* returns HTTP 402 with an x402 v2 challenge
(Base USDC) and a Tempo MPP challenge. This demo only decodes the
challenge — it never pays it.

Run:
    python3 pluck_demo.py
    python3 pluck_demo.py --out sample-output.json

Requires Python 3.9+ and internet access.
"""

import argparse
import base64
import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone

BASE = "https://plucklive.com"
V1 = BASE + "/api/v1"
MCP_URL = BASE + "/api/mcp"
PROTOCOL_VERSION = "2025-06-18"  # current, per /.well-known/mcp.json
TIMEOUT = 60

MATCHA_HOOK = "Stop buying bitter brown matcha, look at this electric emerald foam."
UA = {"User-Agent": "pluck-mcp-x402-template/1.0"}


def get_json(url):
    """GET a JSON endpoint. Returns (status, headers-dict, parsed-body)."""
    req = urllib.request.Request(url, headers=UA)
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
            return resp.status, dict(resp.headers), json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        try:
            body = json.loads(exc.read().decode("utf-8"))
        except Exception:
            body = {"error": "HTTP %s" % exc.code}
        return exc.code, dict(exc.headers), body
    except Exception as exc:
        return 0, {}, {"error": type(exc).__name__, "detail": str(exc)}


def post_json(url, payload):
    """POST JSON, tolerating plain-JSON and SSE (text/event-stream) replies."""
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        url, data=data,
        headers={"Content-Type": "application/json",
                 "Accept": "application/json, text/event-stream", **UA},
    )
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
            raw = resp.read().decode("utf-8")
            return resp.status, parse_mcp_response(raw)
    except urllib.error.HTTPError as exc:
        return exc.code, {"error": "HTTP %s" % exc.code}
    except Exception as exc:
        return 0, {"error": type(exc).__name__, "detail": str(exc)}


def parse_mcp_response(raw):
    """Parse an MCP reply: plain JSON, or SSE lines starting with 'data:'."""
    raw = raw.strip()
    if raw.startswith("{"):
        return json.loads(raw)
    for line in raw.splitlines():
        line = line.strip()
        if line.startswith("data:"):
            payload = line[len("data:"):].strip()
            if payload.startswith("{"):
                return json.loads(payload)
    return {"error": "unparsed MCP response", "raw": raw[:300]}


def b64url_decode(s):
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4)).decode("utf-8")


# --- MCP ---------------------------------------------------------------------
# Stateless server (no Mcp-Session-Id) but the handshake sequence is required:
# initialize -> notifications/initialized -> tools/list or tools/call.
# Calling tools/list on its own hangs — verified live 2026-12-09.
_mcp_id = [0]


def mcp_call(method, params=None):
    _mcp_id[0] += 1
    payload = {"jsonrpc": "2.0", "id": _mcp_id[0], "method": method}
    if params is not None:
        payload["params"] = params
    return post_json(MCP_URL, payload)


def mcp_handshake():
    status, init = mcp_call("initialize", {
        "protocolVersion": PROTOCOL_VERSION, "capabilities": {},
        "clientInfo": {"name": "pluck-mcp-x402-template", "version": "1.0.0"},
    })
    if status != 200 or "result" not in init:
        raise RuntimeError("MCP initialize failed: HTTP %s" % status)
    # Notification: no id, server answers 202 with an empty body.
    post_json(MCP_URL, {"jsonrpc": "2.0", "method": "notifications/initialized"})
    return init


def mcp_tool_text(result):
    """tools/call returns content[0].text as a JSON string — parse it."""
    try:
        text = result["content"][0]["text"]
    except (KeyError, IndexError, TypeError):
        return result
    try:
        return json.loads(text)
    except Exception:
        return text


# --- x402 / MPP challenge ----------------------------------------------------
def decode_challenge(status, headers):
    out = {"httpStatus": status}
    pr = headers.get("Payment-Required") or headers.get("payment-required")
    if pr:
        try:
            out["x402v2"] = json.loads(b64url_decode(pr))
        except Exception:
            out["x402v2"] = {"error": "could not decode Payment-Required header"}
    www = headers.get("WWW-Authenticate") or headers.get("www-authenticate") or ""
    mpp = []
    for m in re.finditer(r'method="tempo"[^,]*, intent="charge", request="([^"]+)"', www):
        try:
            mpp.append(json.loads(b64url_decode(m.group(1))))
        except Exception:
            mpp.append({"error": "could not decode MPP request"})
    if mpp:
        out["mppTempo"] = mpp
    out["note"] = ("402 = payment challenge only. Nothing was charged; "
                   "the paid endpoints were inspected, never settled.")
    return out


def x402_challenge():
    url = (BASE + "/api/x402/shopify-extract?url="
           + urllib.parse.quote("https://plucklive.com/for/skincare", safe=""))
    req = urllib.request.Request(url, headers=UA)
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
            return {"httpStatus": resp.status, "note": "unexpected 200, no payment asked"}
    except urllib.error.HTTPError as exc:
        headers = {k: v for k, v in exc.headers.items()}
        # The server sends one WWW-Authenticate header per MPP rail; join them
        # so decode_challenge() sees both Tempo challenges.
        www_all = exc.headers.get_all("WWW-Authenticate") or []
        if www_all:
            headers["WWW-Authenticate"] = ", ".join(www_all)
        return decode_challenge(exc.code, headers)
    except Exception as exc:
        return {"error": type(exc).__name__, "detail": str(exc)}


def main():
    parser = argparse.ArgumentParser(description="Pluck free-preview API demo")
    parser.add_argument("--out", default="sample-output.json")
    args = parser.parse_args()

    run = {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "base": BASE,
        "note": ("All calls below are free (no key, no wallet, no payment). "
                 "Paid x402 endpoints were only inspected (402), never settled."),
    }

    steps = [
        ("v1_markdown", V1 + "/url-markdown?url=" + urllib.parse.quote("https://plucklive.com/for/skincare", safe="")),
        ("v1_github", V1 + "/github-repo?repo=" + urllib.parse.quote("vercel/next.js", safe="")),
        ("v1_domain", V1 + "/domain-intel?domain=plucklive.com"),
        ("v1_email", V1 + "/email-verify?email=" + urllib.parse.quote("hello@plucklive.com", safe="")),
        ("v1_seo", V1 + "/seo-meta-audit?url=" + urllib.parse.quote("https://plucklive.com", safe="")),
        ("v1_score_hook", V1 + "/score-hook?hook=" + urllib.parse.quote(MATCHA_HOOK, safe="")
         + "&product=" + urllib.parse.quote("Ceremonial Uji Matcha", safe="")),
    ]
    run["free_preview_calls"] = {}
    for name, url in steps:
        status, _headers, body = get_json(url)
        run["free_preview_calls"][name] = {"http_status": status, "response": body}
        print(f"[{name}] HTTP {status}")

    status, rest_score = post_json(
        BASE + "/api/tools/score-hook",
        {"hook": MATCHA_HOOK, "product": "Ceremonial Uji Matcha"})
    run["rest_score_hook"] = {"http_status": status, "response": rest_score}
    print(f"[rest_score_hook] HTTP {status} -> {rest_score}")

    try:
        init = mcp_handshake()
        run["mcp_initialize"] = init
        print("[mcp initialize] HTTP 200 ->", init["result"]["serverInfo"])
        status, tools = mcp_call("tools/list", {})
        run["mcp_tools"] = tools
        names = [t.get("name") for t in tools.get("result", {}).get("tools", [])]
        print(f"[mcp tools] HTTP {status} -> {len(names)} tools")

        status, drops = mcp_call("tools/call", {"name": "list_live_drops", "arguments": {}})
        run["mcp_list_drops"] = mcp_tool_text(drops.get("result", {}))
        print(f"[mcp list_live_drops] HTTP {status} ->",
              [d.get("title") for d in run["mcp_list_drops"]] if isinstance(run["mcp_list_drops"], list) else "?")

        status, scored = mcp_call("tools/call", {
            "name": "score_tiktok_hook",
            "arguments": {"hook": MATCHA_HOOK, "productTitle": "Ceremonial Uji Matcha"}})
        run["mcp_score_hook"] = mcp_tool_text(scored.get("result", {}))
        print(f"[mcp score_tiktok_hook] HTTP {status} -> {run['mcp_score_hook']}")

        status, extracted = mcp_call("tools/call", {
            "name": "extract_url_markdown",
            "arguments": {"url": "https://plucklive.com/for/skincare"}})
        run["mcp_extract_markdown"] = mcp_tool_text(extracted.get("result", {}))
        print(f"[mcp extract_url_markdown] HTTP {status}")
    except Exception as exc:
        run["mcp_error"] = {"error": type(exc).__name__, "detail": str(exc)}
        print(f"[mcp] FAILED: {exc}")

    run["x402_challenge"] = x402_challenge()
    print(f"[x402 challenge] HTTP {run['x402_challenge'].get('httpStatus')}")

    with open(args.out, "w", encoding="utf-8") as fh:
        json.dump(run, fh, indent=2, ensure_ascii=False)
    print(f"Wrote {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

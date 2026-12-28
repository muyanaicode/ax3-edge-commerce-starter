# AX 3.0 Edge Commerce Starter

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-muyanaicode-ax3-edge-commerce-starter-55bcce8c/badge.svg)](https://www.tensorblock.co/mcp/servers/github-muyanaicode-ax3-edge-commerce-starter-55bcce8c)

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/muyanaicode/ax3-edge-commerce-starter)
[![ax3-edge-commerce-starter MCP server](https://glama.ai/mcp/servers/muyanaicode/ax3-edge-commerce-starter/badges/score.svg)](https://glama.ai/mcp/servers/muyanaicode/ax3-edge-commerce-starter)
[![PulseAgent AX MCP connector](https://glama.ai/mcp/connectors/io.pulseagent/ax-remediation/badges/score.svg)](https://glama.ai/mcp/connectors/io.pulseagent/ax-remediation)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Deploy an **AX 3.0 B2A Agentic Commerce** edge layer on Cloudflare Workers in under 5 minutes without modifying your origin website.

This single-file, zero-dependency Worker exposes:

- **`/llms.txt`** — concise machine-readable site index for AI search and assistant crawlers
- **`/.well-known/ucp.json`** — Universal Commerce Protocol capability manifest
- **`/.well-known/mcp/server-card.json`** — MCP Server Card discovery metadata
- **`/webmcp.js`** — progressive-enhancement WebMCP helper (`navigator.modelContext?.registerTool`)
- **`/api/catalog`** — structured SKU catalog with MOQ, lead times, specs, and tiered pricing
- **`POST /api/quote`** — deterministic tiered quote calculator returning a SHA-256 `quoteHash`, `validUntil`, and policy guardrails (rejects below-MOQ orders and out-of-policy discounts)
- **`GET /api/premium-report`** — minimal **x402 HTTP `402 Payment Required`** paywall example
- **`POST /api/mcp`** — Streamable HTTP **MCP `2025-06-18`** JSON-RPC endpoint (`initialize`, `tools/list`, `tools/call`)

## Ecosystem & Benchmarks

- **Live AX 3.0 Readiness Leaderboard:** [https://pulseagent.io/leaderboard](https://pulseagent.io/leaderboard)
- **Live Remote AX Audit & Remediation MCP:** [`https://pulseagent.io/api/ax/mcp`](https://pulseagent.io/api/ax/mcp)
- **Glama Connector Listing:** [io.pulseagent/ax-remediation](https://glama.ai/mcp/connectors/io.pulseagent/ax-remediation)

## 5-Minute Quickstart

```bash
git clone https://github.com/muyanaicode/ax3-edge-commerce-starter.git
cd ax3-edge-commerce-starter
npm run check
npm test
npx wrangler dev
```

Update `[vars]` in `wrangler.toml` (`SITE_NAME`, `SITE_DOMAIN`, `SUPPORT_URL`, `X402_PAY_TO`, `MAX_POLICY_DISCOUNT_PCT`), replace `SAMPLE_CATALOG` in `worker.js` with your real catalog data, then deploy:

```bash
npx wrangler deploy
```

## Smoke Checks

```bash
curl -s https://<your-worker>/llms.txt
curl -s https://<your-worker>/.well-known/ucp.json
curl -s https://<your-worker>/.well-known/mcp/server-card.json
curl -s -X POST https://<your-worker>/api/quote \
  -H "content-type: application/json" \
  -d '{"sku":"EDGE-AX3-CORE","quantity":10,"requestedDiscountPct":5}'
curl -i https://<your-worker>/api/premium-report
```

## WebMCP Embed Snippet

Copy [`webmcp-snippet.html`](webmcp-snippet.html) into your `<head>` (or set `INJECT_WEBMCP = "true"` when routing traffic through Cloudflare Workers in front of an origin site).

## Production Security Note

The `/api/premium-report` x402 handler is a minimal protocol demonstration: it returns a valid HTTP `402` challenge with the `PAYMENT-REQUIRED` header, and accepts a header stub for testing. Before serving paid content in production, verify and settle every payment signature through a real x402 facilitator and replace the placeholder `X402_PAY_TO` address.

## License

[MIT](LICENSE)

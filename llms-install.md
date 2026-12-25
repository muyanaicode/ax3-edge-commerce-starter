# Installing AX 3.0 Edge Commerce Starter MCP Server

You can either connect immediately to the keyless live **PulseAgent AX 3.0** reference endpoint or deploy your own zero-dependency Cloudflare Worker edge MCP endpoint in under 5 minutes.

## Option A: Connect to Keyless Live Reference Endpoint (Zero Setup)

Add to `cline_mcp_settings.json` (or Cursor / Claude / Gemini CLI):

```json
{
  "mcpServers": {
    "pulseagent-ax": {
      "url": "https://pulseagent.io/api/ax/mcp",
      "transportType": "streamableHttp"
    }
  }
}
```

No API key or login required (`initialize`, `tools/list`, and 7 annotated AX audit + B2A commerce tools respond directly).

## Option B: Deploy Your Own Cloudflare Worker Edge MCP (`POST /api/mcp`)

Prerequisite: Node.js >= 20 and a Cloudflare account (or local `wrangler dev`).

```bash
git clone https://github.com/muyanaicode/ax3-edge-commerce-starter.git
cd ax3-edge-commerce-starter
npm run check
npm test
npx wrangler deploy
```

Then connect any Streamable HTTP MCP (`2025-06-18`) client to `https://<your-worker-domain>/api/mcp`:

```json
{
  "mcpServers": {
    "ax3-edge-commerce": {
      "url": "https://<your-worker-domain>/api/mcp",
      "transportType": "streamableHttp"
    }
  }
}
```

Exposed edge tools: `search_catalog` and `calculate_quote` (deterministic tiered pricing with SHA-256 `quoteHash`, MOQ, and discount policy guardrails).

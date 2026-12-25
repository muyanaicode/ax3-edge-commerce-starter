/**
 * AX 3.0 Edge Commerce Starter — single-file Cloudflare Worker.
 *
 * Serves without modifying your origin website:
 *   - GET  /llms.txt
 *   - GET  /.well-known/ucp.json
 *   - GET  /.well-known/mcp/server-card.json
 *   - GET  /webmcp.js
 *   - GET  /api/catalog
 *   - POST /api/quote          (deterministic tiered pricing + SHA-256 quoteHash)
 *   - GET  /api/premium-report (minimal x402 HTTP 402 Payment Required example)
 *   - POST /api/mcp            (Streamable HTTP MCP 2025-06-18 JSON-RPC endpoint)
 *
 * Zero dependencies. Replace SAMPLE_CATALOG and verify x402 proofs with a real
 * payment facilitator before accepting live funds in production.
 */

const MCP_PROTOCOL_VERSION = "2025-06-18";

const SAMPLE_CATALOG = Object.freeze([
  {
    sku: "EDGE-AX3-CORE",
    name: "Edge AX 3.0 Starter Setup",
    category: "b2b_saas",
    currency: "USD",
    moq: 1,
    leadTimeDays: 1,
    tiers: [
      { minQty: 1, maxQty: 4, unitPriceUsd: 99 },
      { minQty: 5, maxQty: 24, unitPriceUsd: 89 },
      { minQty: 25, maxQty: null, unitPriceUsd: 79 },
    ],
    specs: {
      transport: "Cloudflare Workers edge proxy",
      protocols: ["llms.txt", "UCP", "MCP 2025-06-18", "WebMCP", "x402"],
    },
    sourceUrl: "https://github.com/muyanaicode/ax3-edge-commerce-starter",
  },
  {
    sku: "IND-VALVE-316L",
    name: "316L Stainless Ball Valve (DN50)",
    category: "export_manufacturing",
    currency: "USD",
    moq: 50,
    leadTimeDays: 14,
    certifications: ["ISO 9001", "CE"],
    tiers: [
      { minQty: 50, maxQty: 199, unitPriceUsd: 24.5 },
      { minQty: 200, maxQty: 999, unitPriceUsd: 21.0 },
      { minQty: 1000, maxQty: null, unitPriceUsd: 18.75 },
    ],
    specs: {
      material: "316L stainless steel",
      incoterms: "FOB",
      pressureClass: "PN16",
    },
    sourceUrl: "https://pulseagent.io/leaderboard",
  },
]);

function getSiteConfig(env, requestUrl) {
  const url = new URL(requestUrl);
  return {
    name: env.SITE_NAME || "Example B2B Co",
    domain: env.SITE_DOMAIN || url.hostname,
    origin: url.origin,
    supportUrl: env.SUPPORT_URL || `${url.origin}/`,
    maxPolicyDiscountPct: Math.max(0, Math.min(50, Number(env.MAX_POLICY_DISCOUNT_PCT ?? 15))),
    injectWebMcp: String(env.INJECT_WEBMCP || "false").toLowerCase() === "true",
    x402Network: env.X402_NETWORK || "base",
    x402Asset: env.X402_ASSET || "USDC",
    x402PriceAtomic: env.X402_PRICE_ATOMIC || "10000",
    x402PayTo: env.X402_PAY_TO || "0x0000000000000000000000000000000000000000",
  };
}

function json(data, status = 200, extraHeaders = {}) {
  return new Response(`${JSON.stringify(data, null, 2)}\n`, {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET, POST, OPTIONS",
      "access-control-allow-headers": "content-type, authorization, x-payment, payment-signature",
      ...extraHeaders,
    },
  });
}

function buildLlmsTxt(cfg) {
  return `# ${cfg.name}

> Machine-readable buyer and agent guide for ${cfg.domain}.

## Commerce & Discovery Endpoints
- [Catalog API](${cfg.origin}/api/catalog): Structured SKUs, MOQ, lead times, and tiered pricing.
- [Binding Quote API](${cfg.origin}/api/quote): Deterministic POST quote calculator with SHA-256 hash and policy guardrails.
- [UCP Manifest](${cfg.origin}/.well-known/ucp.json): Universal Commerce Protocol capability document.
- [MCP Server Card](${cfg.origin}/.well-known/mcp/server-card.json): Streamable HTTP MCP discovery metadata.
- [MCP Endpoint](${cfg.origin}/api/mcp): JSON-RPC 2.0 (${MCP_PROTOCOL_VERSION}) endpoint with catalog and quote tools.
- [x402 Sample Resource](${cfg.origin}/api/premium-report): Example HTTP 402 Payment Required flow.

## Audit & Leaderboard
- [PulseAgent AX 3.0 Leaderboard](https://pulseagent.io/leaderboard)
- [PulseAgent AX MCP Server](https://pulseagent.io/api/ax/mcp)
- [Support](${cfg.supportUrl})
`;
}

function buildUcpManifest(cfg) {
  return {
    protocol: "ucp",
    version: "1.0",
    merchant: {
      name: cfg.name,
      domain: cfg.domain,
      supportUrl: cfg.supportUrl,
    },
    capabilities: {
      catalogSearch: true,
      deterministicQuotes: true,
      mcpEndpoint: true,
      webMcpScript: true,
      x402PaywallExample: true,
    },
    endpoints: {
      llmsTxt: `${cfg.origin}/llms.txt`,
      catalog: `${cfg.origin}/api/catalog`,
      quote: `${cfg.origin}/api/quote`,
      mcp: `${cfg.origin}/api/mcp`,
      mcpServerCard: `${cfg.origin}/.well-known/mcp/server-card.json`,
      webMcpScript: `${cfg.origin}/webmcp.js`,
      x402Sample: `${cfg.origin}/api/premium-report`,
    },
    guardrails: {
      zeroHallucinationPricing: true,
      maxPolicyDiscountPct: cfg.maxPolicyDiscountPct,
      quoteHashAlgorithm: "SHA-256",
    },
  };
}

function buildServerCard(cfg) {
  return {
    schemaVersion: "1.0",
    serverInfo: {
      name: `${cfg.name} AX 3.0 Commerce`,
      version: "1.0.0",
      description: `Machine-readable catalog and deterministic quote endpoint for ${cfg.domain}.`,
    },
    protocolVersion: MCP_PROTOCOL_VERSION,
    transport: {
      type: "streamable-http",
      endpoint: `${cfg.origin}/api/mcp`,
    },
    capabilities: {
      tools: {},
    },
    tools: [
      {
        name: "search_catalog",
        description: "Search verified SKUs with MOQ, lead times, specs, and tiered unit pricing.",
      },
      {
        name: "calculate_quote",
        description: "Compute a deterministic tiered quote with SHA-256 quoteHash and discount policy enforcement.",
      },
    ],
    links: {
      ucp: `${cfg.origin}/.well-known/ucp.json`,
      llmsTxt: `${cfg.origin}/llms.txt`,
      leaderboard: "https://pulseagent.io/leaderboard",
    },
  };
}

function buildWebMcpScript(cfg) {
  return `/* Progressive-enhancement WebMCP registration for ${cfg.domain} */
(function () {
  if (typeof navigator === "undefined" || !navigator.modelContext || typeof navigator.modelContext.registerTool !== "function") {
    return;
  }
  const base = ${JSON.stringify(cfg.origin)};
  try {
    navigator.modelContext.registerTool({
      name: "search_catalog",
      description: "Search verified product SKUs, MOQ, specs, and pricing tiers.",
      inputSchema: {
        type: "object",
        properties: { query: { type: "string", description: "Optional SKU or keyword filter" } }
      },
      execute: async function (args) {
        const q = args && args.query ? "?q=" + encodeURIComponent(String(args.query)) : "";
        const res = await fetch(base + "/api/catalog" + q);
        return res.json();
      }
    });
    navigator.modelContext.registerTool({
      name: "calculate_quote",
      description: "Compute a deterministic tiered quote with MOQ and discount guardrails.",
      inputSchema: {
        type: "object",
        required: ["sku", "quantity"],
        properties: {
          sku: { type: "string" },
          quantity: { type: "integer", minimum: 1 },
          requestedDiscountPct: { type: "number", minimum: 0 }
        }
      },
      execute: async function (args) {
        const res = await fetch(base + "/api/quote", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(args || {})
        });
        return res.json();
      }
    });
  } catch (_err) {
    // Graceful no-op when experimental WebMCP API differs in browser.
  }
})();
`;
}

function searchCatalog(query = "") {
  const q = String(query || "").trim().toLowerCase();
  const items = q
    ? SAMPLE_CATALOG.filter((item) =>
        `${item.sku} ${item.name} ${item.category} ${JSON.stringify(item.specs)}`.toLowerCase().includes(q),
      )
    : SAMPLE_CATALOG;
  return { ok: true, count: items.length, items };
}

async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function calculateQuote(body, cfg) {
  const sku = String(body?.sku || "").trim();
  const quantity = Number(body?.quantity);
  const requestedDiscountPct = Number(body?.requestedDiscountPct ?? 0);

  const item = SAMPLE_CATALOG.find((entry) => entry.sku === sku);
  if (!item) {
    return { status: 404, payload: { ok: false, error: "SKU_NOT_FOUND", message: `Unknown SKU "${sku}".` } };
  }
  if (!Number.isInteger(quantity) || quantity < 1) {
    return { status: 400, payload: { ok: false, error: "INVALID_QUANTITY", message: "quantity must be a positive integer." } };
  }
  if (quantity < item.moq) {
    return {
      status: 422,
      payload: {
        ok: false,
        error: "MOQ_NOT_MET",
        message: `Minimum order quantity for ${item.sku} is ${item.moq}.`,
        moq: item.moq,
      },
    };
  }
  if (!Number.isFinite(requestedDiscountPct) || requestedDiscountPct < 0) {
    return { status: 400, payload: { ok: false, error: "INVALID_DISCOUNT", message: "requestedDiscountPct must be >= 0." } };
  }
  if (requestedDiscountPct > cfg.maxPolicyDiscountPct) {
    return {
      status: 422,
      payload: {
        ok: false,
        error: "DISCOUNT_OUT_OF_POLICY",
        message: `Requested discount ${requestedDiscountPct}% exceeds policy ceiling of ${cfg.maxPolicyDiscountPct}%.`,
        maxPolicyDiscountPct: cfg.maxPolicyDiscountPct,
      },
    };
  }

  const tier =
    item.tiers.find((t) => quantity >= t.minQty && (t.maxQty === null || quantity <= t.maxQty)) ||
    item.tiers[item.tiers.length - 1];
  const subtotalUsd = Number((tier.unitPriceUsd * quantity).toFixed(2));
  const discountUsd = Number(((subtotalUsd * requestedDiscountPct) / 100).toFixed(2));
  const totalUsd = Number((subtotalUsd - discountUsd).toFixed(2));
  const validUntil = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  const canonical = JSON.stringify({
    sku: item.sku,
    quantity,
    currency: item.currency,
    unitPriceUsd: tier.unitPriceUsd,
    requestedDiscountPct,
    totalUsd,
    leadTimeDays: item.leadTimeDays,
  });
  const quoteHash = await sha256Hex(canonical);

  return {
    status: 200,
    payload: {
      ok: true,
      quote: {
        sku: item.sku,
        name: item.name,
        quantity,
        currency: item.currency,
        unitPriceUsd: tier.unitPriceUsd,
        subtotalUsd,
        discountPct: requestedDiscountPct,
        discountUsd,
        totalUsd,
        leadTimeDays: item.leadTimeDays,
        validUntil,
        quoteHash,
        sourceUrl: item.sourceUrl,
      },
    },
  };
}

function handleX402Sample(request, cfg) {
  const paymentProof = request.headers.get("payment-signature") || request.headers.get("x-payment");
  if (!paymentProof) {
    const requirement = {
      x402Version: 2,
      accepts: [
        {
          scheme: "exact",
          network: cfg.x402Network,
          asset: cfg.x402Asset,
          maxAmountRequired: cfg.x402PriceAtomic,
          payTo: cfg.x402PayTo,
          resource: `${cfg.origin}/api/premium-report`,
          description: "Sample machine-payable B2A specification dossier (replace placeholder payTo and verify proofs via facilitator in production).",
        },
      ],
    };
    const encoded = btoa(JSON.stringify(requirement));
    return json(
      {
        ok: false,
        error: "PAYMENT_REQUIRED",
        message: "Send a verified x402 payment header (PAYMENT-SIGNATURE or X-PAYMENT) to unlock this sample resource.",
        x402: requirement,
      },
      402,
      { "payment-required": encoded },
    );
  }

  // DEMO ONLY: production deployments MUST verify and settle paymentProof through an x402 facilitator.
  return json({
    ok: true,
    demoOnly: true,
    warning: "Production deployments must verify payment proofs via an x402 facilitator before releasing paid data.",
    report: {
      domain: cfg.domain,
      generatedAt: new Date().toISOString(),
      catalogSkus: SAMPLE_CATALOG.length,
    },
  });
}

async function handleMcp(request, cfg) {
  let msg;
  try {
    msg = await request.json();
  } catch {
    return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
  }

  const id = msg?.id ?? null;
  const method = msg?.method;
  const params = msg?.params || {};

  if (method === "initialize") {
    return json({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: MCP_PROTOCOL_VERSION,
        serverInfo: { name: `${cfg.name} AX 3.0 Starter`, version: "1.0.0" },
        capabilities: { tools: {} },
      },
    });
  }

  if (method === "notifications/initialized") {
    return new Response(null, { status: 204 });
  }

  if (method === "tools/list") {
    return json({
      jsonrpc: "2.0",
      id,
      result: {
        tools: [
          {
            name: "search_catalog",
            description: "Search verified SKUs with MOQ, lead times, specs, and tiered pricing.",
            inputSchema: {
              type: "object",
              properties: { query: { type: "string" } },
            },
          },
          {
            name: "calculate_quote",
            description: "Compute a deterministic tiered quote with SHA-256 hash and policy guardrails.",
            inputSchema: {
              type: "object",
              required: ["sku", "quantity"],
              properties: {
                sku: { type: "string" },
                quantity: { type: "integer", minimum: 1 },
                requestedDiscountPct: { type: "number", minimum: 0 },
              },
            },
          },
        ],
      },
    });
  }

  if (method === "tools/call") {
    const toolName = params?.name;
    const args = params?.arguments || {};
    if (toolName === "search_catalog") {
      const result = searchCatalog(args.query);
      return json({
        jsonrpc: "2.0",
        id,
        result: { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] },
      });
    }
    if (toolName === "calculate_quote") {
      const result = await calculateQuote(args, cfg);
      return json({
        jsonrpc: "2.0",
        id,
        result: {
          isError: result.status >= 400,
          content: [{ type: "text", text: JSON.stringify(result.payload, null, 2) }],
        },
      });
    }
    return json({ jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${toolName}` } }, 404);
  }

  return json({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } }, 404);
}

function renderLandingHtml(cfg) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${cfg.name} — AX 3.0 Edge Commerce Starter</title>
  <link rel="alternate" type="text/plain" href="/llms.txt" title="LLMs Guide">
  <script src="/webmcp.js" defer></script>
  <style>
    :root{color-scheme:light dark;font-family:system-ui,-apple-system,sans-serif}
    body{max-width:760px;margin:48px auto;padding:0 20px;line-height:1.6}
    code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.92em}
    li{margin:.35rem 0}
  </style>
</head>
<body>
  <h1>${cfg.name} — AX 3.0 Edge Commerce Starter</h1>
  <p>Zero-origin-change Cloudflare Worker serving machine-readable discovery and deterministic B2A commerce endpoints:</p>
  <ul>
    <li><a href="/llms.txt"><code>/llms.txt</code></a> — AI crawler &amp; assistant index</li>
    <li><a href="/.well-known/ucp.json"><code>/.well-known/ucp.json</code></a> — Universal Commerce Protocol manifest</li>
    <li><a href="/.well-known/mcp/server-card.json"><code>/.well-known/mcp/server-card.json</code></a> — MCP Server Card</li>
    <li><a href="/api/catalog"><code>/api/catalog</code></a> — Verified SKU catalog</li>
    <li><code>POST /api/quote</code> — Deterministic quote calculator with SHA-256 hash</li>
    <li><a href="/api/premium-report"><code>/api/premium-report</code></a> — x402 HTTP 402 Payment Required sample</li>
    <li><code>POST /api/mcp</code> — Streamable HTTP MCP <code>${MCP_PROTOCOL_VERSION}</code></li>
    <li><a href="/webmcp.js"><code>/webmcp.js</code></a> — Progressive-enhancement WebMCP helper</li>
  </ul>
  <p>Benchmark your domain on the <a href="https://pulseagent.io/leaderboard">PulseAgent AX 3.0 Leaderboard</a>.</p>
</body>
</html>
`;
}

export default {
  async fetch(request, env = {}) {
    const url = new URL(request.url);
    const cfg = getSiteConfig(env, request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-methods": "GET, POST, OPTIONS",
          "access-control-allow-headers": "content-type, authorization, x-payment, payment-signature",
        },
      });
    }

    if (url.pathname === "/llms.txt" && request.method === "GET") {
      return new Response(buildLlmsTxt(cfg), {
        status: 200,
        headers: { "content-type": "text/plain; charset=utf-8", "access-control-allow-origin": "*" },
      });
    }
    if (url.pathname === "/.well-known/ucp.json" && request.method === "GET") {
      return json(buildUcpManifest(cfg));
    }
    if (url.pathname === "/.well-known/mcp/server-card.json" && request.method === "GET") {
      return json(buildServerCard(cfg));
    }
    if (url.pathname === "/webmcp.js" && request.method === "GET") {
      return new Response(buildWebMcpScript(cfg), {
        status: 200,
        headers: { "content-type": "application/javascript; charset=utf-8", "access-control-allow-origin": "*" },
      });
    }
    if (url.pathname === "/api/catalog" && request.method === "GET") {
      return json(searchCatalog(url.searchParams.get("q") || ""));
    }
    if (url.pathname === "/api/quote" && request.method === "POST") {
      let body = null;
      try {
        body = await request.json();
      } catch {
        return json({ ok: false, error: "INVALID_JSON", message: "Request body must be valid JSON." }, 400);
      }
      const res = await calculateQuote(body, cfg);
      return json(res.payload, res.status);
    }
    if (url.pathname === "/api/premium-report" && request.method === "GET") {
      return handleX402Sample(request, cfg);
    }
    if (url.pathname === "/api/mcp" && request.method === "POST") {
      return handleMcp(request, cfg);
    }
    if (url.pathname === "/" && request.method === "GET") {
      return new Response(renderLandingHtml(cfg), {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }

    // Optional edge pass-through mode when placed in front of an existing origin.
    if (cfg.injectWebMcp && typeof HTMLRewriter === "function") {
      const originResp = await fetch(request);
      const ct = originResp.headers.get("content-type") || "";
      if (ct.includes("text/html")) {
        return new HTMLRewriter()
          .on("head", {
            element(el) {
              el.append('<link rel="alternate" type="text/plain" href="/llms.txt">', { html: true });
              el.append('<script src="/webmcp.js" defer></script>', { html: true });
            },
          })
          .transform(originResp);
      }
      return originResp;
    }

    return json({ ok: false, error: "NOT_FOUND" }, 404);
  },
};

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import worker from "../worker.js";

const ENV = {
  SITE_NAME: "Acme Test Co",
  SITE_DOMAIN: "acme.example",
  MAX_POLICY_DISCOUNT_PCT: "15",
  X402_PAY_TO: "0x0000000000000000000000000000000000000000",
};

async function req(path, init = {}) {
  return worker.fetch(new Request(`https://acme.example${path}`, init), ENV);
}

describe("ax3-edge-commerce-starter", () => {
  it("serves llms.txt, ucp.json, mcp server card, and webmcp.js", async () => {
    const llms = await req("/llms.txt");
    assert.equal(llms.status, 200);
    assert.ok((await llms.text()).includes("https://pulseagent.io/leaderboard"));

    const ucp = await req("/.well-known/ucp.json");
    assert.equal(ucp.status, 200);
    const ucpBody = await ucp.json();
    assert.equal(ucpBody.protocol, "ucp");
    assert.equal(ucpBody.endpoints.quote, "https://acme.example/api/quote");

    const card = await req("/.well-known/mcp/server-card.json");
    assert.equal(card.status, 200);
    const cardBody = await card.json();
    assert.equal(cardBody.protocolVersion, "2025-06-18");
    assert.equal(cardBody.transport.endpoint, "https://acme.example/api/mcp");

    const webmcp = await req("/webmcp.js");
    assert.equal(webmcp.status, 200);
    assert.ok((await webmcp.text()).includes("registerTool"));
  });

  it("computes deterministic quotes and enforces MOQ/discount policy", async () => {
    const okRes = await req("/api/quote", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sku: "EDGE-AX3-CORE", quantity: 10, requestedDiscountPct: 5 }),
    });
    assert.equal(okRes.status, 200);
    const okBody = await okRes.json();
    assert.equal(okBody.quote.unitPriceUsd, 89);
    assert.equal(okBody.quote.totalUsd, 845.5);
    assert.match(okBody.quote.quoteHash, /^[a-f0-9]{64}$/);

    const moqRes = await req("/api/quote", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sku: "IND-VALVE-316L", quantity: 5 }),
    });
    assert.equal(moqRes.status, 422);
    assert.equal((await moqRes.json()).error, "MOQ_NOT_MET");

    const discRes = await req("/api/quote", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sku: "EDGE-AX3-CORE", quantity: 10, requestedDiscountPct: 40 }),
    });
    assert.equal(discRes.status, 422);
    assert.equal((await discRes.json()).error, "DISCOUNT_OUT_OF_POLICY");
  });

  it("returns x402 HTTP 402 challenge header and handles MCP JSON-RPC", async () => {
    const payRes = await req("/api/premium-report");
    assert.equal(payRes.status, 402);
    const header = payRes.headers.get("payment-required");
    assert.ok(header);
    const decoded = JSON.parse(atob(header));
    assert.equal(decoded.x402Version, 2);

    const paidRes = await req("/api/premium-report", {
      headers: { "payment-signature": "demo-sig" },
    });
    assert.equal(paidRes.status, 200);
    assert.equal((await paidRes.json()).demoOnly, true);

    const initRes = await req("/api/mcp", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" }),
    });
    assert.equal(initRes.status, 200);
    assert.equal((await initRes.json()).result.protocolVersion, "2025-06-18");

    const callRes = await req("/api/mcp", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "calculate_quote", arguments: { sku: "EDGE-AX3-CORE", quantity: 5 } },
      }),
    });
    assert.equal(callRes.status, 200);
    const callBody = await callRes.json();
    assert.equal(callBody.result.isError, false);
    assert.ok(callBody.result.content[0].text.includes("quoteHash"));
  });
});

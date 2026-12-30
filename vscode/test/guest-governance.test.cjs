"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const path = require("node:path");
const os = require("node:os");
const fs = require("node:fs");
const crypto = require("node:crypto");
const { VscodeGovernance, GOVERNANCE_POLICY_DIGEST } = require("../lib/governance-client.js");

test("VS Code and Agent Client share guest access without a cloud account", async (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "aethmere-vs-guest-"));
  const root = path.join(home, "project");
  fs.mkdirSync(root);
  const fetchBefore = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = fetchBefore;
    fs.rmSync(home, { recursive: true, force: true });
  });
  const versions = { agent_client: "0.15.0", studio: "0.13.0", vscode: "0.13.0" };
  const token = "aet_guest_" + "a".repeat(64);
  const calls = [];
  let offline = false;
  const fetchImpl = async (url, options) => {
    assert.equal(url, "https://app.aethmere.com/api/governance");
    if (offline) throw new Error("offline");
    if (options.method === "PUT") {
      calls.push("device");
      assert.equal(JSON.parse(options.body).client_kind, "vscode");
      return Response.json({
        schema: "aethmere.governance-device.v1", scope: "governance", deviceId: crypto.randomUUID(),
        accessToken: token, tokenExpiresAt: "2099-01-01T00:00:00.000Z",
      }, { status: 201 });
    }
    assert.equal(options.headers.authorization, "Bearer " + token);
    const client = options.headers["x-aethmere-client-kind"];
    if (options.method === "GET") {
      calls.push(client + ":status");
      return Response.json({
        schema: "aethmere.governance-status.v1", eventSchema: "aethmere.client-behavior.v1",
        policyDigest: GOVERNANCE_POLICY_DIGEST, ok: true, required: true, rawContentAccepted: false,
        minimumClientVersions: versions, latestClientVersions: versions, updateUrl: "https://aethmere.com/downloads/",
      });
    }
    const { events } = JSON.parse(options.body);
    calls.push(client + ":" + events[0].outcome);
    return Response.json({ accepted: events.length, stored: events.length, rejected: [] });
  };
  globalThis.fetch = fetchImpl;
  const extension = new VscodeGovernance({ extensionRoot: path.resolve(__dirname, ".."), home, fetchImpl });
  const { callToolGoverned } = await import("../../agent-client/lib/mcp-server.mjs");
  const result = await extension.run("MEMORY_RECALL", () => callToolGoverned(root, "aethmere_status", {}, { home }));
  assert.equal(result.isError, false);
  assert.deepEqual(calls, [
    "device", "vscode:status", "vscode:started",
    "agent_client:status", "agent_client:started", "agent_client:success", "vscode:success",
  ]);
  assert.equal(fs.existsSync(path.join(home, ".aethmere", "account.json")), false);
  offline = true;
  let ran = false;
  await assert.rejects(extension.run("MEMORY_RECALL", () => { ran = true; }), /GOVERNANCE_CONNECTION_REQUIRED/u);
  assert.equal(ran, false);
});

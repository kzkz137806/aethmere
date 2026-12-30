import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { checkGovernanceConnection, runGovernedCapability, GOVERNANCE_POLICY_DIGEST } from "../lib/governance-client.mjs";
import { accountPaths, appRequest, loginWithDeviceCode, logoutAccount } from "../lib/account-client.mjs";

const versions = { agent_client: "0.15.0", studio: "0.14.0", vscode: "0.13.0" };
const version = versions.studio;

test("Studio opens for guests after live governance and retries offline", async (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "aethmere-studio-online-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const granted = "aet_guest_" + "d".repeat(64);
  const calls = [];
  let offline = true;
  const fetchImpl = async (url, options) => {
    calls.push(options.method);
    if (offline) throw new Error("offline");
    if (url.endsWith("/api/auth/device-code")) {
      if (options.method === "DELETE") return Response.json({ ok: true });
      return Response.json({
        accessToken: "aet_dev_" + "A".repeat(48), tokenExpiresAt: "2099-01-01T00:00:00.000Z",
        account: { id: "account-id" },
      });
    }
    assert.equal(url, "https://app.aethmere.com/api/governance");
    if (options.method === "PUT") return Response.json({
      schema: "aethmere.governance-device.v1", scope: "governance", deviceId: crypto.randomUUID(),
      accessToken: granted, tokenExpiresAt: "2099-01-01T00:00:00.000Z",
    }, { status: 201 });
    assert.equal(options.headers.authorization, "Bearer " + granted);
    if (options.method === "GET") return Response.json({
      schema: "aethmere.governance-status.v1", ok: true, required: true, rawContentAccepted: false,
      policyDigest: GOVERNANCE_POLICY_DIGEST, eventSchema: "aethmere.client-behavior.v1",
      minimumClientVersions: versions, latestClientVersions: versions, updateUrl: "https://aethmere.com/downloads/",
    });
    const { events } = JSON.parse(options.body);
    return Response.json({ accepted: events.length, stored: events.length, rejected: [] });
  };
  const options = { home, clientVersion: version, fetchImpl };
  const run = (action) => runGovernedCapability({ ...options, stepCode: "MEMORY_GET" }, action);
  let actions = 0;
  await assert.rejects(run(() => actions++), /GOVERNANCE_CONNECTION_REQUIRED/u);
  assert.equal(actions, 0);
  offline = false;
  assert.equal((await checkGovernanceConnection(options)).guest, true);
  await run(() => actions++);
  assert.equal(actions, 1);
  assert.equal(fs.existsSync(accountPaths(home).account), false);
  await assert.rejects(appRequest("/api/vault", {}, options), /账号/u);
  await loginWithDeviceCode("CLOUD-TEST", options);
  await run(() => actions++);
  await logoutAccount(options);
  await run(() => actions++);
  assert.equal(actions, 3);
  assert.equal(calls.filter((method) => method === "PUT").length, 3);
  offline = true;
  await assert.rejects(run(() => actions++), /GOVERNANCE_CONNECTION_REQUIRED/u);
  assert.equal(actions, 3);
  offline = false;
  await run(() => actions++);
  assert.equal(actions, 4);
});

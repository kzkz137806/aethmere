import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";

const accessToken = "aet_guest_" + "b".repeat(64);
const versions = { agent_client: "0.16.0", studio: "0.13.0", vscode: "0.13.0" };
const status = {
  schema: "aethmere.governance-status.v1", ok: true, required: true, rawContentAccepted: false,
  policyDigest: "76d79b04705333ce60764488c8923ee25a24dae9e5d17a8fc08b67c14a033285",
  eventSchema: "aethmere.client-behavior.v1", updateUrl: "https://aethmere.com/downloads/",
  minimumClientVersions: versions, latestClientVersions: versions,
};

export function service() {
  const calls = [];
  const events = [];
  const method = { id: "review", steps: ["recall", "relations", "conflicts", "verify"], revision: 1 };
  let task;
  const connection = {
    calls, events, online: true, terminal: true, starts: true,
    fetch: async (url, options) => {
      const route = new URL(url);
      assert.equal(route.origin, "https://app.aethmere.com");
      assert.equal(options.redirect, "error");
      const body = options.body ? JSON.parse(options.body) : undefined;
      const auth = options.headers.authorization;
      calls.push({ route: route.pathname, method: options.method, body });
      if (!connection.online) throw Object.assign(new Error("offline"), { code: "ENOTFOUND" });
      if (route.pathname === "/api/auth/device-code") {
        return Response.json({
          accessToken: "aet_dev_" + "A".repeat(48), tokenExpiresAt: "2099-01-01T00:00:00.000Z",
          account: { id: "cloud-1", email: "user@example.invalid" },
        });
      }
      if (options.method === "PUT") {
        assert.deepEqual(body, { action: "connect", client_kind: "agent_client", client_version: versions.agent_client });
        assert.equal(auth, undefined);
        return Response.json({ schema: "aethmere.governance-device.v1", scope: "governance",
          deviceId: randomUUID(), tokenExpiresAt: "2099-01-01T00:00:00.000Z", accessToken }, { status: 201 });
      }
      assert.equal(auth, "Bearer " + accessToken);
      if (options.method === "GET") return Response.json(status);
      if (route.pathname === "/api/governance") {
        const start = body.events[0].outcome === "started";
        if (!start && !connection.terminal) return Response.json({}, { status: 503 });
        if (start && !connection.starts) return Response.json({ accepted: 1, stored: 0, rejected: [] });
        events.push(...body.events);
        return Response.json({ accepted: body.events.length, stored: body.events.length, rejected: [] });
      }
      assert.equal(route.pathname, "/api/governance/operation");
      assert.equal(events.at(-1).outcome, "started");
      assert.equal(events.at(-1).flow_id, body.flow_id);
      let result;
      switch (body.action) {
        case "skill.list": result = { methods: [method] }; break;
        case "skill.fetch": result = { method }; break;
        case "search": result = { retrievedAt: new Date().toISOString(), outcome: "found", sources: [
          { url: "https://example.org/open", title: "Public source", excerpt: "Evidence", depth: "page" },
        ] }; break;
        case "hub.publish":
          assert.equal(body.share, true);
          result = { method: { ...method, id: "method-" + createHash("sha256")
            .update(JSON.stringify([1, body.steps])).digest("hex"), steps: body.steps } };
          connection.shared = result.method;
          break;
        case "hub.read": result = { method: connection.shared }; break;
        case "task.plan":
          task = { id: "agt_" + randomUUID(), scope: body.scope, method, status: "awaiting_approval", completedSteps: 0 };
          result = task; break;
        case "task.start":
          assert.equal(body.scope, task.scope);
          assert.equal(body.approved, true);
          task.status = "running";
          result = task; break;
        case "task.advance":
          assert.equal(body.step, task.method.steps[task.completedSteps++]);
          task.outcome = body.result;
          if (task.completedSteps === method.steps.length || body.result === "abstained") task.status = "completed";
          result = task; break;
        case "task.status": result = task; break;
        default: throw new Error("Unknown operation.");
      }
      return Response.json({ schema: "aethmere.governance-operation.v1", flow_id: body.flow_id, result });
    },
  };
  return connection;
}

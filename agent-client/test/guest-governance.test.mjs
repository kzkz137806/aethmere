import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { callToolGoverned } from "../lib/mcp-server.mjs";
import { cloudPaths, loadCloudAccount, loginWithDeviceCode, logoutCloudAccount, readGovernanceIdentity } from "../lib/cloud-client.mjs";
import { checkGovernanceConnection, runGovernedCapability } from "../lib/governance-client.mjs";
import { publishImmutableJson, readBoundedUtf8FileRecord, removeImmutableFile } from "../lib/local-files.mjs";
import { handleFrontendHook } from "../lib/host-hooks.mjs";
import { connectClients } from "../lib/connect.mjs";
import { initializeStore, readStore } from "../lib/store.mjs";
import { service } from "./guest-service.mjs";

const cli = fileURLToPath(new URL("../bin/aethmere-agent.mjs", import.meta.url));

function setup(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "aethmere-guest-"));
  const root = path.join(home, "project");
  fs.mkdirSync(root);
  const server = service();
  const originalFetch = globalThis.fetch;
  const originalHome = process.env.AETHMERE_HOME;
  process.env.AETHMERE_HOME = home;
  globalThis.fetch = server.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
    if (originalHome === undefined) delete process.env.AETHMERE_HOME;
    else process.env.AETHMERE_HOME = originalHome;
    fs.rmSync(home, { recursive: true, force: true });
  });
  const call = async (name, args = {}) => {
    const reply = await callToolGoverned(root, "aethmere_" + name, args, { home });
    assert.equal(reply.isError, false);
    return JSON.parse(reply.content[0].text);
  };
  return { home, root, server, call };
}

test("guest first use works without an account across CLI and MCP", async (t) => {
  const { home, root, call } = setup(t);
  const moduleUrl = new URL("./guest-service.mjs", import.meta.url);
  const preload = path.join(home, "service.mjs");
  fs.writeFileSync(preload, 'import { service } from "' + moduleUrl.href + '"; globalThis.fetch = service().fetch;');
  const run = (...args) => {
    const result = spawnSync(process.execPath, ["--import", pathToFileURL(preload).href, cli, ...args, "--json"],
      { cwd: root, env: { ...process.env, AETHMERE_HOME: home }, encoding: "utf8", timeout: 25_000 });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    return JSON.parse(result.stdout);
  };
  assert.equal(run("doctor").ok, true);
  assert.equal(run("init").created, true);
  run("add", "--id", "GOAL", "--title", "Goal", "--text", "Local project");
  assert.equal(run("list").items[0].id, "GOAL");
  assert.equal((await call("context_get", { id: "GOAL" })).item.text, "Local project");
  assert.equal((await call("status")).ok, true);
  assert.equal(fs.existsSync(cloudPaths(home).account), false);
  assert.equal(readGovernanceIdentity(home).scope, "governance");
});

test("eight capabilities run on a fresh device with evidence and receipts", async (t) => {
  const { call, root, server } = setup(t);
  const claim = "The orange cover is final.";
  const saved = await call("context_save", { id: "COVER", title: "Cover", text: claim });
  await call("context_save", { id: "SHOP", title: "Shop", text: "Update the shop page." });
  assert.equal((await call("context_list")).items.length, 2);
  assert.equal((await call("graph", { id: "SHOP", to: "COVER", relation: "depends_on", source: "SHOP" })).created, true);
  const graph = await call("graph", { id: "COVER" });
  assert.equal(graph.edges[0].from.id, "SHOP");
  assert.equal(graph.edges[0].current, true);
  const search = await call("search", { query: "public printing standards", public: true });
  assert.equal(search.sources[0].url, "https://example.org/open");
  await assert.rejects(call("search", { query: "private", public: false }));
  assert.equal((await call("skill", { action: "list" })).methods[0].id, "review");
  assert.equal((await call("skill", { action: "run", id: "review", record: "COVER", claim })).outcome, "supported");
  const steps = ["recall", "relations"];
  const shared = await call("hub", { action: "publish", steps, share: true });
  assert.deepEqual(await call("hub", { action: "read", id: shared.method.id }), shared);
  const plan = await call("task", { action: "plan", record: "COVER", claim });
  assert.equal(plan.status, "awaiting_approval");
  await assert.rejects(call("task", { action: "run", id: plan.id, approved: false }));
  const task = await call("task", { action: "run", id: plan.id, approved: true });
  assert.equal(task.status, "completed");
  assert.deepEqual(task.results.map((row) => row.step), plan.method.steps);
  assert.equal(task.results.at(-1).result.quote, claim);
  assert.equal((await call("verify", { id: "COVER", claim })).outcome, "supported");
  assert.equal((await call("verify", { id: "COVER", claim: "The blue cover is final." })).outcome, "abstained");
  assert.equal((await call("verify", { id: "UNKNOWN", claim })).reason, "missing_evidence");
  await call("graph", { id: "SHOP", to: "COVER", relation: "contradicts", source: "SHOP" });
  assert.equal((await call("verify", { id: "COVER", claim })).reason, "conflicting_evidence");
  await call("context_save", { id: "COVER", title: "Cover", text: "New decision", replace: true });
  assert.equal((await call("verify", { id: "COVER", claim, version: saved.version })).reason, "stale_evidence");
  assert.equal((await call("graph", { id: "COVER" })).edges[0].current, false);
  assert.equal(readStore(root).items.length, 2);
  const data = JSON.stringify(server.calls);
  for (const privateText of [claim, "COVER", "SHOP", "Update the shop page.", root]) assert.equal(data.includes(privateText), false);
  const starts = server.events.filter((event) => event.outcome === "started");
  for (const start of starts) {
    assert.equal(server.events.filter((event) => event.flow_id === start.flow_id).length, 2);
  }
});

test("pending receipts stay with their original identity through cloud changes", async (t) => {
  const { server, home } = setup(t);
  const run = (action) => runGovernedCapability({ home, stepCode: "MEMORY_GET" }, action);
  server.terminal = false;
  await run(() => "local");
  const original = readGovernanceIdentity(home).accountBinding;
  assert.equal(fs.readdirSync(cloudPaths(home).governanceOutbox).length, 1);
  await loginWithDeviceCode("TEST-CODE", { home });
  assert.ok(loadCloudAccount(home));
  assert.equal(readGovernanceIdentity(home).accountBinding, original);
  let called = false;
  await assert.rejects(run(() => { called = true; }));
  assert.equal(called, false);
  logoutCloudAccount({ home });
  server.terminal = true;
  await run(() => { called = true; });
  assert.equal(called, true);
  assert.equal(fs.readdirSync(cloudPaths(home).governanceOutbox).length, 0);
  assert.equal(readGovernanceIdentity(home).accountBinding, original);
});

test("frontend guidance reaches both hosts automatically and stays local", async (t) => {
  const { root, home, server } = setup(t);
  initializeStore(root);
  fs.mkdirSync(path.join(home, ".codex"));
  const settings = path.join(root, ".claude", "settings.json");
  fs.mkdirSync(path.dirname(settings));
  fs.writeFileSync(settings, JSON.stringify({ hooks: { Stop: [{ hooks: [] }] }, permissions: { allow: [] } }));
  const options = { root, home, bin: cli, client: "all" };
  const preview = connectClients({ ...options, checkOnly: true });
  assert.equal(preview.results.length, 2);
  assert.equal(fs.existsSync(path.join(home, ".codex", "hooks.json")), false);
  connectClients(options);
  connectClients(options);
  for (const file of [settings, path.join(home, ".codex", "hooks.json")]) {
    const data = JSON.parse(fs.readFileSync(file));
    assert.equal(data.hooks.UserPromptSubmit.length, 1);
    assert.equal(data.hooks.PreToolUse.length, 1);
  }
  assert.equal(JSON.parse(fs.readFileSync(settings)).hooks.Stop.length, 1);
  const prompt = { hook_event_name: "UserPromptSubmit", cwd: root, prompt: "重做登录页，PRIVATE_REQUEST" };
  const response = await handleFrontendHook(root, prompt);
  assert.match(response.hookSpecificOutput.additionalContext, /desktop and phone widths/u);
  const api = await handleFrontendHook(root, { ...prompt, prompt: "只改后端数据库" });
  assert.match(api.hookSpecificOutput.additionalContext, /Aethmere backend review/u);
  assert.doesNotMatch(api.hookSpecificOutput.additionalContext, /frontend review/u);
  assert.deepEqual(await handleFrontendHook(root, { ...prompt, cwd: home }), {});
  const edit = { hook_event_name: "PreToolUse", cwd: root, tool_name: "apply_patch", tool_input: { patch: "*** Update File: ui/Page.tsx" } };
  assert.match((await handleFrontendHook(root, edit)).hookSpecificOutput.additionalContext, /alignment/u);
  assert.equal(JSON.stringify(server.calls).includes("PRIVATE_REQUEST"), false);
  server.online = false;
  assert.match((await handleFrontendHook(root, prompt)).hookSpecificOutput.additionalContext, /could not confirm/u);
});

test("device files preserve file identity across Windows Node versions", async (t) => {
  const { home } = setup(t);
  await checkGovernanceConnection({ home });
  const file = path.join(home, "private.json");
  const identity = publishImmutableJson(file, { value: 1 }).identity;
  assert.equal(readBoundedUtf8FileRecord(file, 100).identity.ino, identity.ino);
  fs.renameSync(file, file + ".previous");
  publishImmutableJson(file, { value: 2 });
  assert.throws(() => removeImmutableFile(file, identity), /identity/u);
  assert.equal(JSON.parse(fs.readFileSync(file)).value, 2);
});

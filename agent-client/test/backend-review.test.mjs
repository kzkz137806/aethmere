import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { governedTool } from "../lib/governed-tools.mjs";
import { handleFrontendHook } from "../lib/host-hooks.mjs";
import { initializeStore } from "../lib/store.mjs";
import { checkGovernanceConnection, runGovernedCapability } from "../lib/governance-client.mjs";
import { requestGovernanceOperation } from "../lib/cloud-client.mjs";
import { backendRequest, backendEdit, BACKEND_EDIT, BACKEND_GUIDE, BACKEND_REVIEW } from "../lib/backend-review.mjs";
import { FRONTEND_EDIT, FRONTEND_GUIDE, FRONTEND_REVIEW } from "../lib/frontend-review.mjs";
import { service } from "./guest-service.mjs";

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
  initializeStore(root);
  return { home, root, server };
}

test("backend guidance reaches both hosts once and stays in the active project", async t => {
  const { home, root, server } = setup(t);
  const base = { cwd: root, hook_event_name: "PreToolUse", tool_name: "Edit" };
  for (const file_path of ["server/jobs.ts", "migrations/001.sql"]) {
    const hook = await handleFrontendHook(root, { ...base, tool_input: { file_path } });
    assert.equal(hook.hookSpecificOutput.additionalContext, BACKEND_EDIT);
  }
  for (const file_path of ["../server/jobs.ts", "docs/sample.sql", "node_modules/server/api.ts"]) {
    assert.deepEqual(await handleFrontendHook(root, { ...base, tool_input: { file_path } }), {});
  }
  const prompt = { cwd: root, hook_event_name: "UserPromptSubmit", prompt: "修复前端按钮和数据库重试 PRIVATE_HINT" };
  const result = await handleFrontendHook(root, prompt);
  assert.equal(result.hookSpecificOutput.additionalContext, [FRONTEND_REVIEW, BACKEND_REVIEW].join("\n\n"));
  assert.deepEqual(await handleFrontendHook(root, { ...prompt, cwd: home }), {});
  assert.deepEqual(await handleFrontendHook(root, { ...base, tool_name: "apply_patch",
    tool_input: "*** Update File: api/db.ts\n*** Move to: ../other.sql" }), {});
  assert.doesNotMatch(JSON.stringify(server.calls), /PRIVATE_HINT|jobs\.ts|001\.sql/);
});

test("coding reviews bound repeated edits and keep full methods on demand", async t => {
  const { home, root, server } = setup(t);
  const edit = { cwd: root, hook_event_name: "PreToolUse", tool_name: "Edit" };
  for (const [file_path, reminder] of [["ui/Page.tsx", FRONTEND_EDIT], ["server/jobs.ts", BACKEND_EDIT]]) {
    const input = { ...edit, tool_input: { file_path, new_string: "LOCAL_CHANGE_SAMPLE" } };
    for (let i = 0; i < 2; i++) {
      const before = server.events.length;
      const hook = await handleFrontendHook(root, input);
      assert.equal(hook.hookSpecificOutput.additionalContext, reminder);
      assert.deepEqual(server.events.slice(before).map(e => e.outcome), ["started", "success"]);
    }
  }
  assert.match(BACKEND_EDIT, /zero writes/);
  assert.match(FRONTEND_EDIT, /320px/);
  for (const [id, guide, auto, reminder] of [
    ["frontend", FRONTEND_GUIDE, FRONTEND_REVIEW, FRONTEND_EDIT],
    ["backend", BACKEND_GUIDE, BACKEND_REVIEW, BACKEND_EDIT],
  ]) {
    assert.ok(auto.length <= 500 && reminder.length <= 150 && guide.length > 1000);
    const full = await governedTool(root, "aethmere_skill", { action: "get", id }, { home });
    assert.equal(full.guidance, guide);
  }
  const count = server.calls.length;
  for (const file_path of ["docs/about.md", "../api/account.ts"]) {
    assert.deepEqual(await handleFrontendHook(root, { ...edit, tool_input: { file_path } }), {});
  }
  assert.equal(server.calls.length, count);
  assert.doesNotMatch(JSON.stringify(server.calls), /LOCAL_CHANGE_SAMPLE|Page\.tsx|jobs\.ts|Aethmere frontend review|Aethmere backend review/);
  server.online = false;
  const offline = await handleFrontendHook(root, { ...edit, tool_input:{ file_path:"server/jobs.ts" } });
  assert.match(offline.hookSpecificOutput.additionalContext, /could not confirm/);
});

test("backend review checks durable effects and concurrent retries", () => {
  for (const task of ["并发重试与数据库写入", "SQLite queue", "server-side transaction", "webhooks"]) {
    assert.equal(backendRequest(task), true, task);
  }
  assert.equal(backendRequest("只改前端样式，后端不用动"), false);
  assert.equal(backendEdit("apply_patch", "*** Add File: src/api/orders.ts"), true);
  assert.equal(backendEdit("Write", { path: "src/main.css" }), false);
  for (const check of ["zero writes", "overlapping connections", "Roll back", "identity", "receipt"]) {
    assert.ok(BACKEND_REVIEW.includes(check), check);
  }
});

test("only lost task responses retry with the identical flow and body", async t => {
  const { home, server } = setup(t);
  await checkGovernanceConnection({ home });
  await runGovernedCapability({ home, stepCode: "AGENT_RUN" }, async operation => {
    const attempts = [];
    const invoke = action => requestGovernanceOperation(operation, action, { id: "fixture" }, { home });
    globalThis.fetch = async (url, options) => {
      attempts.push(options.body);
      if (attempts.length % 2) throw Object.assign(new Error("lost"), { cause: { code: "ECONNRESET" } });
      return Response.json({ schema: "aethmere.governance-operation.v1", flow_id: operation.flow_id, result: { ok: true } });
    };
    for (const action of ["task.start", "task.advance"]) {
      assert.deepEqual(await invoke(action), { ok: true });
      assert.equal(attempts.at(-1), attempts.at(-2));
    }
    for (const action of ["hub.publish", "task.plan", "search"]) {
      const before = attempts.length;
      await assert.rejects(invoke(action), /lost/);
      assert.equal(attempts.length, before + 1);
      attempts.length = 0;
    }
    for (const status of [403, 409, 429, 500, 200]) {
      let count = 0;
      globalThis.fetch = async () => { count++; return Response.json({}, { status }); };
      await assert.rejects(invoke("task.advance"));
      assert.equal(count, 1);
    }
    globalThis.fetch = server.fetch;
  });
});

test("frontend review uses approved design and checks the rendered interaction", async t => {
  const { root } = setup(t);
  const prompt = { cwd: root, hook_event_name: "UserPromptSubmit", prompt: "只改前端调度页" };
  const context = (await handleFrontendHook(root, prompt)).hookSpecificOutput.additionalContext;
  assert.equal(context, FRONTEND_REVIEW);
  for (const item of ["approved design", "keyboard", "phone widths", "retry", "prediction"]) assert.ok(context.includes(item), item);
});

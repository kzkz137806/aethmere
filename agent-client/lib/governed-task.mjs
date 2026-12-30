import crypto from "node:crypto";
import path from "node:path";
import { getItem, projectRoot, contextFile } from "./store.mjs";
import { ensureUnredirectedDirectory, publishImmutableJson, readBoundedUtf8FileRecord } from "./local-files.mjs";
import { requestGovernanceOperation } from "./cloud-client.mjs";
import { relatedItems, evidenceCheck, versionOf } from "./knowledge.mjs";

const STEPS = new Set(["recall", "relations", "conflicts", "verify"]);
const TASK_ID = /^agt_[0-9a-f-]{36}$/u;

export function checkedMethod(method, expected) {
  if (!method || typeof method !== "object" || method.id !== expected || method.revision !== 1
    || !Array.isArray(method.steps) || method.steps.length < 2 || method.steps[0] !== "recall"
    || new Set(method.steps).size !== method.steps.length || !method.steps.every((step) => STEPS.has(step))
    || (method.steps.includes("verify") && method.steps.at(-1) !== "verify")) {
    throw new Error("The server returned an unsupported method.");
  }
  if (method.id.startsWith("method-")) {
    const digest = crypto.createHash("sha256").update(JSON.stringify([1, method.steps])).digest("hex");
    if (method.id !== "method-" + digest) throw new Error("The shared method does not match its reference.");
  }
  return method;
}

function planFile(root, id) {
  if (!TASK_ID.test(id)) throw new Error("Expected the task ID returned by plan.");
  return path.join(path.dirname(contextFile(root)), "tasks", id + ".json");
}

function scopeOf(plan) {
  return crypto.createHash("sha256").update(JSON.stringify([
    plan.nonce, plan.accountBinding, plan.root, plan.method.id, plan.method.revision,
    plan.record, plan.version, plan.claim,
  ])).digest("hex");
}

function readPlan(root, id, operation) {
  const file = planFile(root, id);
  ensureUnredirectedDirectory(path.dirname(contextFile(root)));
  ensureUnredirectedDirectory(path.dirname(file));
  const plan = JSON.parse(readBoundedUtf8FileRecord(file, 64_000).text);
  if (plan.id !== id || plan.root !== projectRoot(root) || plan.accountBinding !== operation.accountBinding
    || plan.scope !== scopeOf(plan)) {
    throw new Error("The requested task does not belong to this project and device.");
  }
  checkedMethod(plan.method, plan.method.id);
  return plan;
}

function prepare(root, args, method, operation) {
  const item = getItem(root, args.record);
  const claim = args.claim || "";
  if (claim.length > 20_000 || (method.steps.includes("verify") && !claim.trim())) {
    throw new Error("Provide the exact claim to review.");
  }
  return {
    nonce: crypto.randomBytes(32).toString("hex"),
    accountBinding: operation.accountBinding, root: projectRoot(root),
    method, record: item.id, version: versionOf(item), claim,
  };
}

function executeStep(root, plan, step) {
  const record = getItem(root, plan.record);
  if (versionOf(record) !== plan.version) throw new Error("The record changed. Review the new version and plan again.");
  switch (step) {
    case "recall": return record;
    case "relations": return relatedItems(root, record.id);
    case "conflicts": return relatedItems(root, record.id).edges.filter((edge) =>
      edge.relation === "contradicts" || edge.relation === "supersedes" || !edge.current);
    case "verify": return evidenceCheck(root, { id: plan.record, version: plan.version, claim: plan.claim });
    default: throw new Error("Unsupported task step.");
  }
}

export function runMethod(root, args, method, operation) {
  const plan = prepare(root, args, method, operation);
  const results = method.steps.map((step) => ({ step, result: executeStep(root, plan, step) }));
  return { method, results, outcome: results.at(-1).result?.outcome || "success" };
}

export async function runTask(root, args, operation, home) {
  const request = (action, fields) => requestGovernanceOperation(operation, action, fields, { home });
  if (args.action === "plan") {
    const id = args.method || "review";
    const plan = prepare(root, args, { id, revision: 1, steps: [] }, operation);
    const scope = scopeOf(plan);
    const task = await request("task.plan", { scope, method: id });
    const method = checkedMethod(task.method, id);
    if (method.steps.includes("verify") && !plan.claim.trim()) throw new Error("Provide the exact claim to review.");
    plan.method = method;
    if (task.status !== "awaiting_approval" || task.scope !== scope || task.method.id !== id) {
      throw new Error("The server did not issue the requested plan.");
    }
    publishImmutableJson(planFile(root, task.id), { ...plan, id: task.id, scope });
    return { id: task.id, status: task.status, method, record: plan.record, version: plan.version, claim: plan.claim };
  }
  const plan = readPlan(root, args.id, operation);
  if (args.action === "status" || args.action === "cancel") return request("task." + args.action, { id: plan.id });
  if (args.action !== "run" || args.approved !== true) throw new Error("Review the plan and explicitly approve its ID before running.");
  if (versionOf(getItem(root, plan.record)) !== plan.version) throw new Error("The record changed. Plan again.");
  let task = await request("task.start", { id: plan.id, approved: true, scope: plan.scope });
  if (task.status !== "running" || task.scope !== plan.scope || task.completedSteps !== 0
    || JSON.stringify(task.method) !== JSON.stringify(plan.method)) throw new Error("The execution scope changed.");
  const results = [];
  for (const step of plan.method.steps) {
    let result;
    try {
      result = executeStep(root, plan, step);
    } catch (error) {
      await request("task.advance", { id: plan.id, step, result: "failure" });
      throw error;
    }
    const outcome = result?.outcome === "abstained" ? "abstained" : "success";
    task = await request("task.advance", { id: plan.id, step, result: outcome });
    results.push({ step, result });
    if (task.completedSteps !== results.length || task.outcome !== outcome || task.id !== plan.id) {
      throw new Error("The server did not acknowledge the task step.");
    }
    if (outcome === "abstained") break;
  }
  if (task.status !== "completed") throw new Error("The task is still awaiting a final receipt.");
  return { id: plan.id, status: task.status, outcome: task.outcome, results };
}

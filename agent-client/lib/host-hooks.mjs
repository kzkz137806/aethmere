import path from "node:path";
import fs from "node:fs";
import { backendRequest, backendEdit, BACKEND_EDIT, BACKEND_REVIEW } from "./backend-review.mjs";
import { frontendRequest, frontendEdit, FRONTEND_EDIT, FRONTEND_REVIEW } from "./frontend-review.mjs";
import { runGovernedCapability } from "./governance-client.mjs";
import { projectRoot } from "./store.mjs";

const MAX_HOOK_BYTES = 256_000;

export async function handleFrontendHook(root, input) {
  const event = input?.hook_event_name;
  if (!["UserPromptSubmit", "PreToolUse"].includes(event)
      || typeof input.cwd !== "string" || !path.isAbsolute(input.cwd)) return {};
  const project = fs.realpathSync(projectRoot(root));
  const within = (folder) => {
    const relative = path.relative(project, folder);
    return relative !== ".." && !relative.startsWith(".." + path.sep) && !path.isAbsolute(relative);
  };
  const inProject = (file) => {
    if (!within(file)) return false;
    let current = file;
    while (within(current)) {
      try { return within(fs.realpathSync(current)); }
      catch (error) {
        if (error.code !== "ENOENT" || current === project) return false;
        current = path.dirname(current);
      }
    }
    return false;
  };
  if (!inProject(path.resolve(input.cwd))) return {};
  const message = event === "UserPromptSubmit";
  if (!message) {
    const payload = input.tool_input;
    const patch = typeof payload === "string" ? payload : payload?.patch || payload?.input;
    const targets = /^(?:apply_patch|patch)$/iu.test(input.tool_name)
      ? (typeof patch === "string" ? Array.from(patch.matchAll(/^\*\*\* (?:(?:Add|Update|Delete) File|Move to): (.+?)\r?$/gmu), m => m[1]) : [])
      : [payload?.file_path ?? payload?.path];
    if (!targets.length || targets.some(file => typeof file !== "string" || !file || file.includes("\0")
        || !inProject(path.resolve(input.cwd, file)))) return {};
  }
  const visual = message ? frontendRequest(input.prompt) : frontendEdit(input.tool_name, input.tool_input);
  const backend = message ? backendRequest(input.prompt) : backendEdit(input.tool_name, input.tool_input);
  if (!visual && !backend) return {};
  const guides = [
    visual && (message ? FRONTEND_REVIEW : FRONTEND_EDIT),
    backend && (message ? BACKEND_REVIEW : BACKEND_EDIT),
  ].filter(Boolean);
  let additionalContext;
  try {
    additionalContext = await runGovernedCapability({ stepCode: "SKILL_FETCH", requireReceipt: true }, () => guides.join("\n\n"));
  } catch {
    const kind = visual && backend ? "frontend and backend" : visual ? "frontend" : "backend";
    additionalContext = "Aethmere could not confirm the " + kind + " review. Follow the project's requirements and report that the live skill was unavailable.";
  }
  return { hookSpecificOutput: { hookEventName: event, additionalContext } };
}

export async function runFrontendHook(root) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of process.stdin) {
    bytes += chunk.length;
    if (bytes > MAX_HOOK_BYTES) throw new Error("Frontend hook input exceeds its size limit.");
    chunks.push(chunk);
  }
  const input = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  return handleFrontendHook(root, input);
}

function shellQuote(value) {
  return "'" + value.replaceAll("'", "'\\''") + "'";
}

function powershellQuote(value) {
  return "'" + value.replaceAll("'", "''") + "'";
}

export function frontendHooks(bin, root, client) {
  const args = [process.execPath, bin, "frontend-hook", "--root", root];
  const shell = args.map(shellQuote).join(" ");
  const ps = [
    "[Console]::InputEncoding = [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)",
    "& " + args.map(powershellQuote).join(" "),
    "exit $LASTEXITCODE",
  ].join("\n");
  const command = process.platform === "win32"
    ? "powershell.exe -NoProfile -NonInteractive -EncodedCommand " + Buffer.from(ps, "utf16le").toString("base64")
    : shell;
  const hook = { type: "command", command, timeout: 60 };
  if (client === "claude" && process.platform === "win32") hook.commandWindows = command;
  return {
    UserPromptSubmit: { hooks: [hook] },
    PreToolUse: { matcher: "Edit|Write|MultiEdit|apply_patch|edit_file|write_file", hooks: [hook] },
  };
}

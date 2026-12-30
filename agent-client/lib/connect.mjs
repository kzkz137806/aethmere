import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { frontendHooks } from "./host-hooks.mjs";
import { ensureUnredirectedDirectory, readBoundedUtf8FileRecord, sameFileIdentity } from "./local-files.mjs";
import { contextFile, projectRoot } from "./store.mjs";

function planHooks(root, home, bin, client) {
  const file = client === "codex" ? path.join(home, ".codex", "hooks.json") : path.join(root, ".claude", "settings.json");
  const dir = path.dirname(file);
  const present = ensureUnredirectedDirectory(dir) && fs.existsSync(file);
  const old = present ? readBoundedUtf8FileRecord(file, 1024 * 1024) : null;
  const settings = old ? JSON.parse(old.text) : {};
  if (!settings || typeof settings !== "object" || Array.isArray(settings)) throw new Error("Invalid host settings.");
  settings.hooks ??= {};
  if (!settings.hooks || typeof settings.hooks !== "object" || Array.isArray(settings.hooks)) {
    throw new Error("Invalid host hooks.");
  }
  let updated = false;
  for (const [event, group] of Object.entries(frontendHooks(bin, root, client))) {
    const groups = settings.hooks[event] ??= [];
    if (!Array.isArray(groups)) throw new Error("Invalid host event hooks.");
    const command = group.hooks[0].command;
    if (groups.some((existing) => existing.hooks?.some((hook) => hook.command === command))) continue;
    groups.push(group);
    updated = true;
  }
  const preview = { client, file, state: !updated ? "already" : present ? "would-update" : "would-create" };
  return {
    preview,
    apply() {
      if (!updated) return preview;
      ensureUnredirectedDirectory(dir, { create: true });
      if (old) {
        const latest = readBoundedUtf8FileRecord(file, 1024 * 1024);
        if (!sameFileIdentity(old.identity, latest.identity) || latest.text !== old.text) {
          throw new Error("Host settings changed during connection. Preview the new configuration first.");
        }
      } else if (fs.existsSync(file)) throw new Error("Host settings appeared during connection.");
      const backup = old ? file + ".bak-aethmere-connect-" + crypto.randomUUID() : null;
      if (backup) fs.writeFileSync(backup, old.text, { mode: 0o600, flag: "wx" });
      const temp = file + "." + crypto.randomUUID() + ".tmp";
      fs.writeFileSync(temp, JSON.stringify(settings, null, 2) + "\n", { mode: 0o600, flag: "wx" });
      fs.renameSync(temp, file);
      return { ...preview, state: old ? "updated" : "created", backup };
    },
  };
}

function quoted(value) {
  return JSON.stringify(String(value));
}

function serverEntry(bin, root) {
  return { command: process.execPath, args: [bin, "mcp", "--root", root] };
}

function connectClaude(root, bin, checkOnly) {
  const file = path.join(root, ".mcp.json");
  let value = { mcpServers: {} };
  let state = "created";
  if (fs.existsSync(file)) {
    value = JSON.parse(fs.readFileSync(file, "utf8"));
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(".mcp.json must contain a JSON object");
    if (value.mcpServers?.aethmere) return { client: "claude", state: "already", file };
    state = "updated";
  }
  if (checkOnly) return { client: "claude", state: `would-${state}`, file };
  if (fs.existsSync(file)) fs.copyFileSync(file, `${file}.bak-aethmere-connect`);
  value.mcpServers = value.mcpServers && typeof value.mcpServers === "object" ? value.mcpServers : {};
  value.mcpServers.aethmere = serverEntry(bin, root);
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  return { client: "claude", state, file, backup: state === "updated" ? `${file}.bak-aethmere-connect` : null };
}

function connectCodex(root, bin, checkOnly, home) {
  const directory = path.join(home, ".codex");
  const file = path.join(directory, "config.toml");
  if (!fs.existsSync(directory)) return { client: "codex", state: "not-installed", file };
  const current = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  if (/^\[mcp_servers\.aethmere\]$/mu.test(current)) return { client: "codex", state: "already", file };
  if (checkOnly) return { client: "codex", state: "would-update", file };
  if (fs.existsSync(file)) fs.copyFileSync(file, `${file}.bak-aethmere-connect`);
  const block = [
    "",
    "[mcp_servers.aethmere]",
    `command = ${quoted(process.execPath)}`,
    `args = [${quoted(bin)}, \"mcp\", \"--root\", ${quoted(root)}]`,
    "",
  ].join("\n");
  fs.writeFileSync(file, `${current}${block}`, "utf8");
  return { client: "codex", state: current ? "updated" : "created", file, backup: current ? `${file}.bak-aethmere-connect` : null };
}

export function connectClients(options = {}) {
  const root = projectRoot(options.root || ".");
  const bin = path.resolve(String(options.bin || process.argv[1]));
  const client = String(options.client || "all").toLowerCase();
  const checkOnly = Boolean(options.checkOnly);
  const home = path.resolve(String(options.home || os.homedir()));
  if (!fs.existsSync(contextFile(root))) throw new Error("run `aethmere-agent init` in this project before connecting a client");
  if (!new Set(["all", "claude", "codex"]).has(client)) throw new Error("--client must be all, claude, or codex");
  const results = [];
  const clients = client === "all" ? ["claude", "codex"] : [client];
  const plans = clients.map((kind) => {
    const connect = kind === "claude" ? (preview) => connectClaude(root, bin, preview)
      : (preview) => connectCodex(root, bin, preview, home);
    const preview = connect(true);
    const hooks = preview.state === "not-installed" ? null : planHooks(root, home, bin, kind);
    return { preview, connect, hooks };
  });
  for (const { preview, connect, hooks } of plans) {
    const result = checkOnly ? preview : connect(false);
    results.push({ ...result, ...(hooks ? { frontend: checkOnly ? hooks.preview : hooks.apply() } : {}) });
  }
  return { schema: "aethmere.local-connect.v1", root, check_only: checkOnly, results };
}

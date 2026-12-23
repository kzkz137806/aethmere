import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";

export const HOST_NAMES = Object.freeze({ claude: "Claude Code", codex: "Codex" });
export const canReadCompressed = typeof zlib.createZstdDecompress === "function";

const CHUNK_BYTES = 2 * 1024 * 1024;
const MAX_LINE_BYTES = 64 * 1024 * 1024;
const MARK_BYTES = 256;
const LARGE_RECORD_BYTES = 256 * 1024;
const STAT_CONCURRENCY = 64;

export function sourceRoots({ home = os.homedir(), env = process.env } = {}) {
  const claude = env.CLAUDE_CONFIG_DIR || path.join(home, ".claude");
  const codex = env.CODEX_HOME || path.join(home, ".codex");
  return [
    { host: "claude", directory: path.join(claude, "projects") },
    { host: "codex", directory: path.join(codex, "sessions") },
    { host: "codex", directory: path.join(codex, "archived_sessions") },
  ];
}

// Codex moves a finished rollout to the archive and may compress it. The file
// name survives both, so it identifies the session. Claude Code reuses names
// across projects, so its relative path is the identity.
function sourceKey(host, root, file) {
  if (host === "codex") return "codex:" + path.basename(file).replace(/\.zst$/u, "");
  return "claude:" + path.relative(root, file).replaceAll("\\", "/");
}

export async function listSources(roots) {
  const found = new Map();
  const unreadable = [];
  async function walk(host, root, directory) {
    let entries;
    try {
      entries = await fs.promises.readdir(directory, { withFileTypes: true });
    } catch (error) {
      if (error.code !== "ENOENT") unreadable.push(directory);
      return;
    }
    await Promise.all(entries.map(async (entry) => {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) return walk(host, root, file);
      if (!entry.isFile() || !/\.jsonl(?:\.zst)?$/u.test(entry.name)) return undefined;
      const compressed = entry.name.endsWith(".zst");
      const key = sourceKey(host, root, file);
      if (!found.has(key) || !compressed) found.set(key, { key, host, file, compressed });
      return undefined;
    }));
  }
  for (const { host, directory } of roots) await walk(host, directory, directory);

  const files = [...found.values()];
  let next = 0;
  await Promise.all(Array.from({ length: STAT_CONCURRENCY }, async () => {
    while (next < files.length) {
      const source = files[next++];
      try {
        const stat = await fs.promises.stat(source.file);
        source.size = stat.size;
        source.mtime = Math.round(stat.mtimeMs);
      } catch (error) {
        if (error.code === "ENOENT") source.missing = true;
        else unreadable.push(source.file);
      }
    }
  }));
  return { files: files.filter((source) => !source.missing), unreadable };
}

function markOf(tail) {
  return crypto.createHash("sha256").update(tail).digest("hex").slice(0, 32);
}

async function* chunksOf(source, offset) {
  if (source.compressed) {
    const input = fs.createReadStream(source.file, { highWaterMark: CHUNK_BYTES });
    const output = input.pipe(zlib.createZstdDecompress({ chunkSize: CHUNK_BYTES }));
    input.on("error", (error) => output.destroy(error));
    try {
      yield* output;
    } finally {
      input.destroy();
      output.destroy();
    }
    return;
  }
  const descriptor = fs.openSync(source.file, "r");
  try {
    let position = offset;
    for (;;) {
      const chunk = Buffer.allocUnsafe(CHUNK_BYTES);
      const read = fs.readSync(descriptor, chunk, 0, CHUNK_BYTES, position);
      if (read === 0) return;
      position += read;
      yield chunk.subarray(0, read);
    }
  } finally {
    fs.closeSync(descriptor);
  }
}

export class SourceRewrittenError extends Error {}

// Yields complete lines only. `offset` always points just past a newline of the
// decompressed text, and `mark` fingerprints the bytes before it, so a session
// that was rewritten in place is noticed instead of being read from the middle.
export async function* readBlocks(source, { offset = 0, mark = "" } = {}) {
  let tail = Buffer.alloc(0);
  const remember = (bytes) => {
    tail = Buffer.concat([tail, bytes.subarray(-MARK_BYTES)]).subarray(-MARK_BYTES);
  };
  let skip = 0;
  if (offset > 0 && source.compressed) skip = offset;
  if (offset > 0 && !source.compressed) {
    if (source.size < offset) throw new SourceRewrittenError();
    const length = Math.min(MARK_BYTES, offset);
    const before = Buffer.alloc(length);
    const descriptor = fs.openSync(source.file, "r");
    try { fs.readSync(descriptor, before, 0, length, offset - length); } finally { fs.closeSync(descriptor); }
    if (markOf(before) !== mark) throw new SourceRewrittenError();
    remember(before);
  }

  let position = offset;
  let carry = [];
  let carryBytes = 0;
  let oversized = false;
  for await (let chunk of chunksOf(source, offset)) {
    if (skip > 0) {
      const head = chunk.subarray(0, skip);
      remember(head);
      skip -= head.length;
      if (skip > 0) continue;
      if (markOf(tail) !== mark) throw new SourceRewrittenError();
      chunk = chunk.subarray(head.length);
    }
    const last = chunk.lastIndexOf(10);
    if (last < 0) {
      carryBytes += chunk.length;
      oversized ||= carryBytes > MAX_LINE_BYTES;
      carry.push(oversized ? chunk.subarray(-MARK_BYTES) : chunk);
      continue;
    }
    const lines = [];
    let start = 0;
    while (start <= last) {
      const end = chunk.indexOf(10, start);
      const piece = chunk.subarray(start, end);
      if (start === 0 && carry.length) {
        if (!oversized) lines.push(Buffer.concat([...carry, piece]));
      } else if (piece.length) lines.push(piece);
      start = end + 1;
    }
    for (const piece of carry) remember(piece);
    remember(chunk.subarray(0, last + 1));
    position += carryBytes + last + 1;
    carry = last + 1 < chunk.length ? [chunk.subarray(last + 1)] : [];
    carryBytes = chunk.length - last - 1;
    oversized = false;
    yield { lines, offset: position, mark: markOf(tail) };
  }
  if (skip > 0) throw new SourceRewrittenError();
}

function parseJson(line) {
  try {
    const value = JSON.parse(line.toString("utf8"));
    return value && typeof value === "object" ? value : null;
  } catch {
    return null;
  }
}

function timeOf(value) {
  const time = Date.parse(value ?? "");
  return Number.isFinite(time) ? time : null;
}

function textOf(content, types) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .filter((block) => types.includes(block?.type) && typeof block.text === "string")
    .map((block) => block.text)
    .join("\n");
}

const CLAUDE_TITLES = { "custom-title": ["customTitle", 3], "ai-title": ["aiTitle", 2], summary: ["summary", 1] };
const CLAUDE_INJECTED = /<(system-reminder|local-command-stdout|local-command-stderr|local-command-caveat|command-message|task-notification)>[\s\S]*?<\/\1>/gu;
const COMPACT_SUMMARY = "This session is being continued from a previous conversation";

function claudeUserText(record) {
  if (record.isMeta || record.isCompactSummary || record.isVisibleInTranscriptOnly) return "";
  if (record.origin?.kind && record.origin.kind !== "human") return "";
  const text = textOf(record.message?.content, ["text"])
    .replace(CLAUDE_INJECTED, "")
    .replace(/<\/?command-(?:name|args)>/gu, " ")
    .trim();
  return text.startsWith(COMPACT_SUMMARY) || /^\[Request interrupted by user[^\]]*\]$/u.test(text) ? "" : text;
}

function parseClaude(line) {
  const leading = /^\{"type":"([^"]+)"/u.exec(line.toString("latin1", 0, 64))?.[1];
  if (leading && leading !== "user" && leading !== "assistant" && !CLAUDE_TITLES[leading]) return null;
  if (!leading && line.indexOf('"type":"assistant"') < 0 && line.indexOf('"type":"user"') < 0) return null;
  // Large tool results carry images and command output, never typed text.
  if (line.length > LARGE_RECORD_BYTES && line.indexOf('"tool_use_id"') >= 0 && line.indexOf('"usage"') < 0) return null;
  const record = parseJson(line);
  if (!record) return null;
  if (CLAUDE_TITLES[record.type]) {
    const [field, rank] = CLAUDE_TITLES[record.type];
    return typeof record[field] === "string" ? { title: record[field], titleRank: rank } : null;
  }
  if (record.type !== "user" && record.type !== "assistant") return null;
  const event = {
    sessionId: record.sessionId,
    project: record.cwd,
    subagent: Boolean(record.isSidechain || record.agentId),
    at: timeOf(record.timestamp),
  };
  if (record.type === "user") {
    const text = claudeUserText(record);
    return text ? { ...event, role: "user", text } : event;
  }
  const { message } = record;
  const usage = message?.usage;
  if (usage && message.id) {
    event.usage = {
      key: message.id,
      tokens: ["input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens", "output_tokens"]
        .reduce((total, field) => total + (Number(usage[field]) || 0), 0),
    };
  }
  if (record.isApiErrorMessage || message?.model === "<synthetic>") return event;
  const text = textOf(message?.content, ["text"]).trim();
  return text ? { ...event, role: "assistant", text } : event;
}

const CODEX_INJECTED = /^\s*(?:# AGENTS\.md instructions|<\/?(?:environment_context|user_instructions|permissions|collaboration_mode|recommended_plugins|codex_internal_context|heartbeat|hook_prompt|turn_aborted|subagent_notification|skill|skills_instructions|apps_instructions|plugins_instructions|model_switch|personality_spec|image)\b)/u;

function codexText(payload) {
  if (!Array.isArray(payload.content)) return "";
  return payload.content
    .filter((block) => ["input_text", "output_text", "text"].includes(block?.type) && typeof block.text === "string")
    .map((block) => block.text)
    .filter((text) => !CODEX_INJECTED.test(text))
    .join("\n")
    .trim();
}

function parseCodex(line) {
  const head = line.toString("latin1", 0, 400);
  const payloadType = /"payload":\{"type":"([^"]+)"/u.exec(head)?.[1];
  if (payloadType && payloadType !== "message" && payloadType !== "token_count") return null;
  if (!payloadType && !/"type":"(?:session_meta|response_item|event_msg|message)"/u.test(head)) return null;
  const record = parseJson(line);
  if (!record) return null;
  const at = timeOf(record.timestamp);
  const payload = record.type === "message" ? record : record.payload;
  if (!payload || typeof payload !== "object") return null;
  if (record.type === "session_meta") {
    return {
      at,
      sessionId: payload.id,
      project: payload.cwd,
      subagent: payload.thread_source === "subagent" || Boolean(payload.source?.subagent),
    };
  }
  if (payload.type === "token_count") {
    const total = payload.info?.total_token_usage;
    const last = payload.info?.last_token_usage;
    if (!total || !last) return null;
    // Codex repeats the same reading when only rate limits change, and a derived
    // session starts with a copy of its parent. Both repeat the same totals.
    return { at, usage: { key: JSON.stringify([total, last]), tokens: Number(last.total_tokens) || 0 } };
  }
  if (payload.type !== "message" || (payload.role !== "user" && payload.role !== "assistant")) return null;
  const text = codexText(payload);
  return text ? { at, role: payload.role, text } : null;
}

export function parseLine(host, line) {
  return host === "claude" ? parseClaude(line) : parseCodex(line);
}

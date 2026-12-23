import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { PassThrough } from "node:stream";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import zlib from "node:zlib";
import {
  GOVERNANCE_EVENT_SCHEMA,
  GOVERNANCE_POLICY_DIGEST,
  GOVERNANCE_STATUS_SCHEMA,
  UPDATE_URL,
} from "../lib/governance-client.mjs";
import { callToolGoverned, runMcpServer } from "../lib/mcp-server.mjs";
import {
  clearSessionIndex,
  indexSessions,
  openSessionIndex,
  readSession,
  refreshSessionIndex,
  searchSessions,
  sessionIndexPaths,
  sessionIndexStatus,
  termsOf,
} from "../lib/session-index.mjs";
import { canReadCompressed, sourceRoots } from "../lib/session-sources.mjs";

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const packageVersion = JSON.parse(fs.readFileSync(path.join(packageRoot, "package.json"), "utf8")).version;
const hasSqlite = await import("node:sqlite").then(() => true, () => false);
const needsSqlite = { skip: hasSqlite ? false : "this Node.js has no node:sqlite" };
const START = Date.parse("2026-06-18T02:00:00.000Z");

const homes = [];
test.after(() => { for (const home of homes) fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 }); });

function workspace() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "aethmere-sessions-"));
  homes.push(home);
  const env = { CLAUDE_CONFIG_DIR: path.join(home, "claude"), CODEX_HOME: path.join(home, "codex") };
  return { home, env, roots: sourceRoots({ home, env }) };
}

function write(file, records, { append = false } = {}) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const text = records.map((record) => JSON.stringify(record) + "\n").join("");
  if (append) fs.appendFileSync(file, text);
  else fs.writeFileSync(file, text);
  return file;
}

function claude(sessionId, minute, role, content, extra = {}) {
  return {
    parentUuid: null,
    isSidechain: false,
    ...(role === "user" ? { type: "user", message: { role, content } } : {
      message: { id: crypto.randomUUID(), model: "claude-test", role, content: [{ type: "text", text: content }] },
      type: "assistant",
    }),
    timestamp: new Date(START + minute * 60_000).toISOString(),
    cwd: "E:\\site",
    sessionId,
    ...extra,
  };
}

function codexMeta(id, extra = {}) {
  return { timestamp: new Date(START).toISOString(), type: "session_meta", payload: { id, cwd: "/work/player", source: "cli", thread_source: "user", ...extra } };
}

function codex(minute, role, text) {
  return {
    timestamp: new Date(START + minute * 60_000).toISOString(),
    type: "response_item",
    payload: { type: "message", role, content: [{ type: role === "user" ? "input_text" : "output_text", text }] },
  };
}

const claudeFile = (space, name) => path.join(space.env.CLAUDE_CONFIG_DIR, "projects", "E--site", name + ".jsonl");
const codexFile = (space, name) => path.join(space.env.CODEX_HOME, "sessions", "2026", "06", "18", name + ".jsonl");
const search = (space, query, options = {}) => searchSessions({ ...space, query, ...options });
const snippets = (report) => report.items.map((item) => item.snippet);

test("indexes what people and assistants said, and nothing that was injected", needsSqlite, async () => {
  const space = workspace();
  write(claudeFile(space, "one"), [
    claude("one", 0, "user", "首页封面就用第三版，定稿了。<system-reminder>隐藏提醒甲</system-reminder>"),
    claude("one", 1, "assistant", "好，封面已换成第三版。"),
    claude("one", 2, "user", [{ type: "tool_result", tool_use_id: "t", content: "工具输出乙" }]),
    claude("one", 3, "user", "元信息丙", { isMeta: true }),
    claude("one", 4, "user", "压缩摘要丁", { isCompactSummary: true }),
    claude("one", 5, "user", "后台通知戊", { origin: { kind: "task-notification" } }),
    { type: "attachment", attachment: { type: "file", content: "附件己" } },
    { type: "custom-title", customTitle: "官网首页改版", sessionId: "one" },
  ]);
  write(codexFile(space, "rollout-a"), [
    codexMeta("a"),
    codex(1, "user", "<environment_context>环境庚</environment_context>"),
    codex(2, "user", "# AGENTS.md instructions for /work\n说明辛"),
    codex(3, "user", "播放器拖动进度条会卡住"),
    codex(4, "developer", "开发者消息壬"),
    codex(5, "assistant", "卡顿来自重复解码，已经改成只解码一次。"),
  ]);
  const built = await indexSessions(space);
  assert.deepEqual([built.sessions, built.pending], [2, 0]);

  const cover = await search(space, "封面 第三版");
  assert.equal(cover.items.length, 2);
  assert.equal(cover.items[0].session_title, "官网首页改版");
  assert.equal(cover.items[0].project, "E:\\site");
  assert.match(cover.notice, /只作资料|reference only/u);
  assert.deepEqual(cover.coverage, { sessions: 2, pending: 0 });

  const player = await search(space, "进度条");
  assert.deepEqual([player.items[0].host, player.items[0].role, player.items[0].session_title], ["codex", "user", "播放器拖动进度条会卡住"]);
  for (const hidden of ["隐藏提醒甲", "工具输出乙", "元信息丙", "压缩摘要丁", "后台通知戊", "附件己", "环境庚", "说明辛", "开发者消息壬"]) {
    assert.deepEqual((await search(space, hidden)).items.filter((item) => item.match === "all"), [], hidden);
  }
});

test("removes credentials before anything is stored", needsSqlite, async () => {
  const space = workspace();
  const secrets = [
    "sk-ant-api03-" + "a".repeat(40), "ghp_" + "b".repeat(36), "glpat-" + "c".repeat(20), "xoxb-" + "1".repeat(24),
    "AKIA" + "D".repeat(16), "eyJhbGciOiJI." + "e".repeat(24) + "." + "f".repeat(24), "hunter2-secret-value", "Mima9988",
  ];
  write(claudeFile(space, "one"), [
    claude("one", 0, "user", "部署记录 " + secrets.slice(0, 6).join(" ") + " password=" + secrets[6] + " 密码是 " + secrets[7] + " 部署完成"),
  ]);
  await indexSessions(space);
  const { items } = await search(space, "部署记录");
  assert.equal(items.length, 1);
  assert.match(items[0].snippet, /部署记录/u);
  const { directory } = sessionIndexPaths(space.home);
  for (const name of fs.readdirSync(directory)) {
    const bytes = fs.readFileSync(path.join(directory, name));
    for (const secret of secrets) assert.equal(bytes.includes(secret), false, name + " keeps " + secret.slice(0, 6));
  }
});

test("reads only the new part of a growing session and waits for a complete line", needsSqlite, async () => {
  const space = workspace();
  const file = write(claudeFile(space, "one"), [claude("one", 0, "user", "第一句话说苹果")]);
  await indexSessions(space);
  const first = (await search(space, "苹果")).items[0].id;
  write(file, [claude("one", 1, "assistant", "第二句话说香蕉")], { append: true });
  const half = JSON.stringify(claude("one", 2, "user", "第三句话说葡萄"));
  fs.appendFileSync(file, half.slice(0, 40));
  assert.equal((await search(space, "香蕉")).items.length, 1);
  assert.equal((await search(space, "葡萄")).items.length, 0);
  fs.appendFileSync(file, half.slice(40) + "\n");
  assert.equal((await search(space, "葡萄")).items.length, 1);
  assert.equal((await search(space, "苹果")).items[0].id, first);
});

test("starts over when a session file was rewritten", needsSqlite, async () => {
  const space = workspace();
  const file = write(claudeFile(space, "one"), [claude("one", 0, "user", "原来的内容说苹果"), claude("one", 1, "user", "还有一句")]);
  await indexSessions(space);
  write(file, [claude("one", 0, "user", "改写后的内容说香蕉"), claude("one", 1, "user", "后面补的一大段文字，比原来长"), claude("one", 2, "user", "再补一句")]);
  assert.deepEqual((await search(space, "苹果")).items, []);
  assert.equal((await search(space, "香蕉")).items.length, 1);
  assert.equal((await sessionIndexStatus(space)).messages, 3);
});

test("forgets a session as soon as its file is deleted, and never reuses its message IDs", needsSqlite, async () => {
  const space = workspace();
  const file = write(claudeFile(space, "one"), [claude("one", 0, "user", "要删掉的会话说苹果")]);
  await indexSessions(space);
  const { id } = (await search(space, "苹果")).items[0];
  fs.rmSync(file);
  await assert.rejects(readSession({ ...space, id }), { code: "SESSION_MESSAGE_NOT_FOUND" });
  assert.deepEqual((await search(space, "苹果")).items, []);
  write(claudeFile(space, "two"), [claude("two", 0, "user", "新的会话说苹果")]);
  assert.ok((await search(space, "苹果")).items[0].id > id);
});

test("keeps the index when a history folder cannot be read", needsSqlite, async () => {
  const space = workspace();
  write(claudeFile(space, "one"), [claude("one", 0, "user", "苹果还在")]);
  await indexSessions(space);
  const projects = path.join(space.env.CLAUDE_CONFIG_DIR, "projects");
  fs.renameSync(projects, projects + "-moved");
  fs.writeFileSync(projects, "not a directory");
  assert.equal((await search(space, "苹果")).items.length, 1);
  fs.rmSync(projects);
  assert.equal((await search(space, "苹果")).items.length, 0);
});

test("recognises a Codex session after it is archived and compressed", {
  skip: hasSqlite && canReadCompressed ? false : "this Node.js cannot read Zstandard",
}, async () => {
  const space = workspace();
  const file = write(codexFile(space, "rollout-a"), [codexMeta("a"), codex(1, "user", "归档之前说苹果")]);
  await indexSessions(space);
  const { id } = (await search(space, "苹果")).items[0];
  const archived = path.join(space.env.CODEX_HOME, "archived_sessions", "rollout-a.jsonl.zst");
  fs.mkdirSync(path.dirname(archived), { recursive: true });
  const complete = Buffer.concat([fs.readFileSync(file), Buffer.from(JSON.stringify(codex(2, "assistant", "归档之后说香蕉")) + "\n")]);
  fs.writeFileSync(archived, zlib.zstdCompressSync(complete));
  fs.rmSync(file);
  const waiting = await search(space, "苹果");
  assert.deepEqual([waiting.items[0].id, waiting.coverage.pending], [id, 1]);
  await indexSessions(space);
  assert.equal((await search(space, "苹果")).items[0].id, id);
  assert.equal((await search(space, "香蕉")).coverage.pending, 0);
  assert.equal((await search(space, "香蕉")).items.length, 1);
  assert.equal((await sessionIndexStatus(space)).messages, 2);
});

test("filters by project, host, speaker and date, and leaves out the running session", needsSqlite, async () => {
  const space = workspace();
  const now = Date.now();
  write(claudeFile(space, "one"), [claude("one", 0, "user", "苹果甲"), claude("one", 1, "assistant", "苹果乙")]);
  write(claudeFile(space, "live"), [claude("live", 0, "user", "苹果丙", { timestamp: new Date(now).toISOString() })]);
  write(codexFile(space, "rollout-a"), [codexMeta("a"), codex(1, "user", "苹果丁")]);
  await indexSessions(space);
  const found = async (options) => snippets(await search(space, "苹果", options)).sort();
  assert.deepEqual(await found({}), ["苹果丁", "苹果丙", "苹果乙", "苹果甲"].sort());
  assert.deepEqual(await found({ host: "codex" }), ["苹果丁"]);
  assert.deepEqual(await found({ project: "e:/SITE", role: "assistant" }), ["苹果乙"]);
  assert.deepEqual(await found({ until: "2026-06-30" }), ["苹果丁", "苹果乙", "苹果甲"].sort());
  assert.deepEqual(await found({ since: "2026-07-01" }), ["苹果丙"]);
  assert.deepEqual(await found({ excludeSession: "one" }), ["苹果丁", "苹果丙"].sort());
  assert.deepEqual(await found({ currentSession: "live" }), ["苹果丁", "苹果乙", "苹果甲"].sort());
  assert.deepEqual(await found({ currentSession: "live", includeCurrent: true }), ["苹果丁", "苹果丙", "苹果乙", "苹果甲"].sort());
  assert.equal((await found({ currentSession: "one" })).length, 4, "a session that ended long ago is not the running one");
  await assert.rejects(search(space, "苹果", { host: "other" }), /host must be one of/u);
  await assert.rejects(search(space, "苹果", { since: "昨天" }), /since must be a date/u);
  await assert.rejects(search(space, "   "), /needs a query/u);
});

test("finds Chinese without spaces, ranks exact wording first and falls back to partial matches", needsSqlite, async () => {
  assert.deepEqual(termsOf("首页封面 v3 橘"), { terms: ["首页", "页封", "封面", "v3"], single: ["橘"] });
  const space = workspace();
  write(claudeFile(space, "one"), [claude("one", 0, "user", "封面放在首页，标题用 Sessions 这个词")]);
  write(claudeFile(space, "two"), [claude("two", 0, "user", "前面有很多别的字。".repeat(60) + "首页封面定稿是橘子那张。" + "后面也有很多别的字。".repeat(60))]);
  write(claudeFile(space, "three"), [claude("three", 0, "user", "完全无关的一句话")]);
  await indexSessions(space);
  const exact = await search(space, "首页封面");
  assert.match(exact.items[0].snippet, /首页封面定稿是橘子那张/u);
  assert.equal(exact.items[0].match, "all");
  const loose = await search(space, "官网首页封面最后定稿的是哪张");
  assert.match(loose.items[0].snippet, /首页封面定稿/u);
  assert.equal(loose.items[0].match, "partial");
  assert.equal((await search(space, "session")).items.length, 1);
  assert.equal((await search(space, "橘")).items.length, 1);
  assert.deepEqual(termsOf("हिन्दी ภาษาไทย").terms, ["हिन्दी", "ภาษาไทย".normalize("NFKC")]);
  assert.deepEqual(termsOf("让GPT照着论文写v2版"), { terms: ["gpt", "照着", "着论", "论文", "文写", "v2"], single: ["让", "版"] });
  assert.deepEqual((await search(space, "zzqx")).items, []);
  assert.deepEqual((await search(space, '"') ).items.filter((item) => item.match !== "all"), []);
});

test("a spoken question finds the message that shares its rare words, not the newest one", needsSqlite, async () => {
  const space = workspace();
  write(claudeFile(space, "target"), [claude("target", 0, "user", "用GPT把播放器的进度条改成可以拖动")]);
  for (let index = 0; index < 400; index += 1) {
    write(claudeFile(space, "noise-" + index), [claude("noise-" + index, 10 + index, "user", "上次说的第" + index + "件事后来怎么定的，你再看看")]);
  }
  await indexSessions(space);
  const { items } = await search(space, "上次说的进度条拖动后来怎么定的");
  assert.match(items[0].snippet, /进度条改成可以拖动/u);
});

test("lists copied text once and at most three messages of one session", needsSqlite, async () => {
  const space = workspace();
  write(claudeFile(space, "one"), Array.from({ length: 6 }, (_, index) => claude("one", index, "user", "苹果第" + index + "次")));
  write(claudeFile(space, "copy"), [claude("copy", 0, "user", "苹果第0次"), claude("copy", 9, "user", "苹果在副本里")]);
  await indexSessions(space);
  const { items } = await search(space, "苹果", { limit: 30 });
  assert.equal(items.filter((item) => item.session_id === "one").length, 3);
  assert.equal(new Set(items.map((item) => item.snippet)).size, items.length);
});

test("reads the messages around a hit and pages through a long one", needsSqlite, async () => {
  const space = workspace();
  const long = "长".repeat(7000) + "结尾";
  write(claudeFile(space, "one"), [0, 1, 2, 3, 4, 5, 6, 7].map((index) => claude("one", index, index % 2 ? "assistant" : "user", index === 3 ? long : "第" + index + "句")));
  await indexSessions(space);
  const [{ id }] = (await search(space, "结尾")).items;
  const near = await readSession({ ...space, id });
  assert.deepEqual(near.messages.map((message) => message.text.slice(0, 3)), ["第1句", "第2句", "长长长", "第4句", "第5句", "第6句", "第7句"]);
  assert.equal(near.messages[2].next_from, 6000);
  const rest = await readSession({ ...space, id, before: 0, after: 0, from: 6000 });
  assert.equal(rest.messages[0].text, long.slice(6000));
  assert.equal(rest.messages[0].next_from, undefined);
  assert.equal(rest.session.messages, 8);
});

test("adds up recorded usage without counting copied requests twice", needsSqlite, async () => {
  const space = workspace();
  const answer = (id, output) => {
    const record = claude("one", 1, "assistant", "回答");
    Object.assign(record.message, { id, usage: { input_tokens: 10, cache_creation_input_tokens: 20, cache_read_input_tokens: 30, output_tokens: output } });
    return record;
  };
  write(claudeFile(space, "one"), [answer("m1", 1), answer("m1", 40), answer("m2", 5)]);
  write(claudeFile(space, "fork"), [answer("m1", 40)]);
  const reading = (total, last) => ({ timestamp: new Date(START).toISOString(), type: "event_msg", payload: { type: "token_count", info: { total_token_usage: { total_tokens: total }, last_token_usage: { total_tokens: last } } } });
  write(codexFile(space, "rollout-a"), [codexMeta("a"), reading(100, 100), reading(100, 100), reading(250, 150)]);
  write(codexFile(space, "rollout-b"), [codexMeta("b"), reading(100, 100), reading(250, 150), reading(300, 50)]);
  await indexSessions(space);
  assert.equal((await sessionIndexStatus(space)).recorded_tokens, 100 + 65 + 100 + 150 + 50);
  fs.rmSync(claudeFile(space, "one"));
  await search(space, "回答");
  assert.equal((await sessionIndexStatus(space)).recorded_tokens, 100 + 100 + 150 + 50);
});

test("indexing finishes what a search started meanwhile, and counts it as done", needsSqlite, async () => {
  const space = workspace();
  const now = Math.floor(Date.now() / 1000);
  for (const [age, name] of ["one", "two", "three"].entries()) {
    const file = write(claudeFile(space, name), Array.from({ length: 1500 }, (_, index) => claude(name, index, "user", name + "第" + index + "句")));
    fs.utimesSync(file, now - age, now - age);
  }
  // Another process, once the list of changed sessions has been made: it
  // completes the newest session and runs out of time inside the second one.
  const other = `
    import { openSessionIndex, refreshSessionIndex } from ${JSON.stringify(pathToFileURL(path.join(packageRoot, "lib", "session-index.mjs")).href)};
    const [home, roots] = JSON.parse(process.argv[1]);
    const database = await openSessionIndex({ home });
    const finished = () => database.prepare("SELECT count(*) AS n FROM sources WHERE size >= 0").get().n;
    let looks = 0;
    Date.now = () => (finished() === 1 && ++looks > 1 ? 10 : 0);
    await refreshSessionIndex(database, { roots, deadline: 5 });
    console.log(JSON.stringify(database.prepare("SELECT size < 0 AS unfinished FROM sources ORDER BY id").all().map((row) => row.unfinished)));
    database.close();
  `;
  let left;
  const report = await indexSessions({
    ...space,
    onProgress: () => {
      left ??= spawnSync(process.execPath, ["--input-type=module", "-e", other, JSON.stringify([space.home, space.roots])], { encoding: "utf8" });
    },
  });
  assert.deepEqual(JSON.parse(left.stdout), [0, 1], left.stderr);
  assert.deepEqual([report.sessions, report.pending], [3, 0]);
  const status = await sessionIndexStatus(space);
  assert.deepEqual([status.messages, status.pending], [4500, 0]);
});

test("two processes indexing the same session do not store it twice", needsSqlite, async () => {
  const space = workspace();
  write(claudeFile(space, "one"), Array.from({ length: 2500 }, (_, index) => claude("one", index, "user", "并行第" + index + "句")));
  await (await openSessionIndex({ home: space.home, create: true })).close();
  const left = await openSessionIndex({ home: space.home });
  const right = await openSessionIndex({ home: space.home });
  const reports = await Promise.all([refreshSessionIndex(left, space), refreshSessionIndex(right, space)]);
  left.close();
  right.close();
  assert.deepEqual(reports.map((report) => report.pending), [0, 0]);
  await indexSessions(space);
  assert.equal((await sessionIndexStatus(space)).messages, 2500);
});

test("clearing removes the whole index and leaves the sessions alone", needsSqlite, async () => {
  const space = workspace();
  const file = write(claudeFile(space, "one"), [claude("one", 0, "user", "苹果")]);
  await indexSessions(space);
  assert.equal(clearSessionIndex(space).removed, true);
  assert.equal(fs.existsSync(sessionIndexPaths(space.home).directory), false);
  assert.equal(fs.existsSync(file), true);
  assert.equal(clearSessionIndex(space).removed, false);
  await assert.rejects(search(space, "苹果"), { code: "SESSION_INDEX_MISSING" });
});

test("reports a damaged index instead of failing obscurely", needsSqlite, async () => {
  const space = workspace();
  await indexSessions(space);
  clearSessionIndex(space);
  fs.mkdirSync(sessionIndexPaths(space.home).directory);
  fs.writeFileSync(sessionIndexPaths(space.home).file, "this is not a database, but it is long enough to look like one".repeat(40));
  await assert.rejects(search(space, "苹果"), { code: "SESSION_INDEX_DAMAGED" });
  clearSessionIndex(space);
  assert.equal((await indexSessions(space)).ok, true);
});

function writeAccount(home) {
  const directory = path.join(home, ".aethmere");
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(path.join(directory, "account.json"), JSON.stringify({
    schema: "aethmere.desktop-account.v1",
    server: "https://app.aethmere.com",
    accessToken: "aet_dev_" + "A".repeat(48),
    accountBinding: crypto.createHash("sha256").update("account-test-primary", "utf8").digest("hex"),
    tokenExpiresAt: "2099-01-01T00:00:00.000Z",
    linkedAt: "2026-09-02T00:00:00.000Z",
  }), "utf8");
}

const versions = { agent_client: "0.12.0", studio: "0.12.0", vscode: "0.12.0" };
const STATUS = {
  schema: GOVERNANCE_STATUS_SCHEMA,
  ok: true,
  required: true,
  policyDigest: GOVERNANCE_POLICY_DIGEST,
  eventSchema: GOVERNANCE_EVENT_SCHEMA,
  rawContentAccepted: false,
  minimumClientVersions: versions,
  latestClientVersions: versions,
  updateUrl: UPDATE_URL,
};

// Runs in this process and, through --import, inside the command-line tests.
function fakeFetch(status, sent) {
  return async (_input, options = {}) => {
    const json = (value) => new Response(JSON.stringify(value), { status: 200, headers: { "content-type": "application/json" } });
    if ((options.method || "GET") === "GET") return json(status);
    sent.push(options.body);
    const count = JSON.parse(options.body).events.length;
    return json({ accepted: count, stored: count, rejected: [] });
  };
}

async function withFetch(replacement, action) {
  const original = globalThis.fetch;
  globalThis.fetch = replacement;
  try { return await action(); } finally { globalThis.fetch = original; }
}

async function withEnvironment(values, action) {
  const before = Object.fromEntries(Object.keys(values).map((key) => [key, process.env[key]]));
  Object.assign(process.env, values);
  try { return await action(); } finally {
    for (const [key, value] of Object.entries(before)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test("MCP search and read need a live acknowledgement and never send conversation text", needsSqlite, async () => {
  const space = workspace();
  writeAccount(space.home);
  write(claudeFile(space, "one"), [claude("one", 0, "user", "首页封面定稿"), claude("one", 1, "assistant", "收到")]);
  const call = (name, args) => callToolGoverned(space.home, name, args, { home: space.home });
  const body = (reply) => JSON.parse(reply.content[0].text);
  const sent = [];
  await withEnvironment({ ...space.env, CLAUDE_CODE_SESSION_ID: "" }, async () => {
    await withFetch(fakeFetch(STATUS, sent), async () => {
      await assert.rejects(call("aethmere_session_search", { query: "封面" }), { code: "SESSION_INDEX_MISSING" });
      assert.equal(fs.existsSync(sessionIndexPaths(space.home).directory), false, "MCP must not start reading history on its own");
    });
    await indexSessions(space);
    await withFetch(fakeFetch(STATUS, sent), async () => {
      const found = body(await call("aethmere_session_search", { query: "封面" }));
      assert.equal(found.items.length, 1);
      const read = body(await call("aethmere_session_read", { id: found.items[0].id }));
      assert.deepEqual(read.messages.map((message) => message.text), ["首页封面定稿", "收到"]);
    });
    await withFetch(async () => { throw Object.assign(new Error("offline"), { code: "ENOTFOUND" }); }, async () => {
      await assert.rejects(call("aethmere_session_search", { query: "封面" }), { code: "GOVERNANCE_CONNECTION_REQUIRED" });
      await assert.rejects(call("aethmere_session_read", { id: 1 }), { code: "GOVERNANCE_CONNECTION_REQUIRED" });
    });
  });
  assert.ok(sent.length > 0);
  for (const text of ["封面", "收到", "E:\\\\site", "one.jsonl"]) assert.equal(sent.join("").includes(text), false);
});

test("the MCP server lists both tools and reports the package version", async () => {
  const input = new PassThrough();
  const output = new PassThrough();
  output.setEncoding("utf8");
  runMcpServer(".", input, output);
  const replies = [];
  const done = new Promise((resolve) => output.on("data", (chunk) => {
    replies.push(...chunk.trim().split("\n").map((line) => JSON.parse(line)));
    if (replies.length === 2) resolve();
  }));
  input.write('{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}\n{"jsonrpc":"2.0","id":2,"method":"tools/list"}\n');
  await done;
  assert.equal(replies[0].result.serverInfo.version, packageVersion);
  const names = replies[1].result.tools.map((tool) => tool.name);
  assert.ok(names.includes("aethmere_session_search") && names.includes("aethmere_session_read"));
});

function command(space, args, { nodeOptions = [], entry = path.join(packageRoot, "bin", "aethmere-agent.mjs") } = {}) {
  const preload = path.join(space.home, "fake-fetch.mjs");
  fs.writeFileSync(preload, "globalThis.fetch = (" + fakeFetch.toString() + ")(" + JSON.stringify(STATUS) + ", []);\n");
  return spawnSync(process.execPath, [
    "--import", pathToFileURL(preload).href, ...nodeOptions, entry, ...args,
  ], {
    encoding: "utf8",
    env: { ...process.env, ...space.env, AETHMERE_HOME: space.home, CLAUDE_CODE_SESSION_ID: "" },
  });
}

test("the command line builds, searches, reads, reports and clears", needsSqlite, () => {
  const space = workspace();
  writeAccount(space.home);
  write(claudeFile(space, "one"), [claude("one", 0, "user", "首页封面定稿\u001b[31m红字"), claude("one", 1, "assistant", "收到")]);

  const early = command(space, ["sessions", "search", "--query", "封面"]);
  assert.equal(early.status, 1);
  assert.match(early.stderr, /SESSION_INDEX_MISSING[\s\S]*aethmere-agent sessions index/u);

  const built = command(space, ["sessions", "index"]);
  assert.equal(built.status, 0, built.stderr);
  assert.match(built.stderr, /1 \/ 1/u);

  const found = command(space, ["sessions", "search", "--query", "封面 定稿"]);
  assert.equal(found.status, 0, found.stderr);
  assert.match(found.stdout, /^#\d+ {2}Claude Code {2}2026-06-18 {2}E:\\site/u);
  assert.equal(found.stdout.includes("\u001b"), false);
  assert.equal(found.stderr, "");
  const id = /^#(\d+)/u.exec(found.stdout)[1];

  const read = command(space, ["sessions", "read", "--id", id]);
  assert.match(read.stdout, /收到/u);
  assert.equal(read.stdout.includes("\u001b"), false);

  const status = JSON.parse(command(space, ["sessions", "status", "--json"]).stdout);
  assert.deepEqual([status.sessions, status.messages, status.pending], [1, 2, 0]);

  assert.equal(command(space, ["sessions", "clear"]).status, 1);
  assert.equal(JSON.parse(command(space, ["sessions", "clear", "--yes"]).stdout).removed, true);
});

test("the package installs without a network and searches from its installed copy", needsSqlite, () => {
  const space = workspace();
  writeAccount(space.home);
  write(claudeFile(space, "one"), [claude("one", 0, "user", "首页封面定稿")]);
  const npmCli = [
    process.env.npm_execpath,
    path.join(path.dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js"),
    path.join(path.dirname(process.execPath), "..", "lib", "node_modules", "npm", "bin", "npm-cli.js"),
  ].find((file) => file && fs.existsSync(file));
  const npm = (...args) => {
    const run = spawnSync(process.execPath, [npmCli, ...args], { encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);
    return run.stdout;
  };
  const [{ filename }] = JSON.parse(npm("pack", packageRoot,"--pack-destination", space.home, "--ignore-scripts", "--json"));
  const prefix = path.join(space.home, "installed");
  fs.mkdirSync(prefix);
  npm("install", "--offline", "--no-audit", "--no-fund", "--ignore-scripts", "--prefix", prefix, path.join(space.home, filename));
  assert.deepEqual(fs.readdirSync(path.join(prefix, "node_modules")).filter((name) => !name.startsWith(".")), ["aethmere-agent"]);
  const entry = path.join(prefix, "node_modules", "aethmere-agent", "bin", "aethmere-agent.mjs");
  assert.match(command(space, ["--version"], { entry }).stdout, new RegExp(packageVersion.replaceAll(".", "\\."), "u"));
  assert.equal(command(space, ["sessions", "index"], { entry }).status, 0);
  assert.match(command(space, ["sessions", "search", "--query", "封面"], { entry }).stdout, /首页封面定稿/u);
});

test("a Node.js without SQLite gets a clear message and keeps everything else", () => {
  const space = workspace();
  writeAccount(space.home);
  const options = { nodeOptions: hasSqlite ? ["--no-experimental-sqlite"] : [] };
  const refused = command(space, ["sessions", "index"], options);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /SESSION_SEARCH_NODE_UNSUPPORTED[\s\S]*22\.13/u);
  const listed = command(space, ["list", "--root", space.home, "--json"], options);
  assert.equal(listed.status, 0, listed.stderr);
});

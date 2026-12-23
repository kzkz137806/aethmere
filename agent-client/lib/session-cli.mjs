import {
  clearSessionIndex,
  indexSessions,
  readSession,
  say,
  searchSessions,
  sessionIndexStatus,
} from "./session-index.mjs";
import { HOST_NAMES } from "./session-sources.mjs";

const PROGRESS_MS = 2000;
const day = (at) => (at ? new Date(at).toLocaleDateString("sv-SE") : "----------");
// Stored text may contain terminal control sequences from pasted output.
const printable = (text) => String(text ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/gu, "");
const speaker = (role) => (role === "user" ? say("用户：", "User: ") : say("助手：", "Assistant: "));

function coverageLine({ sessions, pending }) {
  if (!pending) return say("会话 " + sessions + " 个，已全部收录", sessions + " sessions, all indexed");
  return say(
    "会话 " + sessions + " 个，还有 " + pending + " 个没收完。运行 aethmere-agent sessions index 补齐",
    sessions + " sessions, " + pending + " not fully indexed yet. Run aethmere-agent sessions index",
  );
}

function searchText({ items, coverage }) {
  const lines = items.flatMap((item) => [
    "#" + item.id + "  " + HOST_NAMES[item.host] + "  " + day(item.at) + "  " + printable(item.project)
      + "  " + say("“", '"') + printable(item.session_title) + say("”", '"') + (item.subagent ? say("  子代理", "  subagent") : ""),
    "  " + speaker(item.role) + printable(item.snippet),
  ]);
  if (!items.length) lines.push(say("没有找到。", "Nothing found."));
  return [...lines, "", coverageLine(coverage)].join("\n");
}

function readText({ notice, session, messages }) {
  const lines = [
    notice,
    HOST_NAMES[session.host] + "  " + day(session.started) + "  " + printable(session.project) + "  " + printable(session.title),
    "",
  ];
  for (const message of messages) {
    lines.push("#" + message.id + "  " + speaker(message.role) + printable(message.text));
    if (message.next_from) {
      const command = "aethmere-agent sessions read --id " + message.id + " --from " + message.next_from;
      lines.push(say("  （没完，接着看：" + command + "）", "  (continues: " + command + ")"));
    }
  }
  return lines.join("\n");
}

function progress() {
  let printed = 0;
  return ({ total, done }) => {
    if (done < total && Date.now() - printed < PROGRESS_MS) return;
    printed = Date.now();
    console.error("  " + done + " / " + total + say(" 个会话", " sessions"));
  };
}

export async function runSessionsCommand({ args, asJson, option, flag, governed }) {
  const [action] = args;
  const json = (value) => console.log(JSON.stringify(value, null, 2));
  if (action === "index") {
    // Reading everything takes minutes. The machine-wide operation lock is only
    // held while the account and policy are verified, not while files are read.
    await governed("CLIENT_START", () => null);
    if (!asJson) {
      console.error(say("已核对账号和策略", "Account and policy verified"));
      console.error(say("读取 Claude Code 和 Codex 的历史会话，新的先读", "Reading Claude Code and Codex sessions, newest first"));
    }
    json(await indexSessions({ onProgress: asJson ? undefined : progress() }));
  } else if (action === "search") {
    const report = await governed("MEMORY_RECALL", () => searchSessions({
      query: option(args, "query"),
      limit: option(args, "limit"),
      project: option(args, "project"),
      host: option(args, "host"),
      role: option(args, "role"),
      since: option(args, "since"),
      until: option(args, "until"),
      excludeSession: option(args, "exclude-session"),
      currentSession: process.env.CLAUDE_CODE_SESSION_ID,
      includeCurrent: flag(args, "include-current"),
    }));
    if (asJson) json(report);
    else console.log(searchText(report));
  } else if (action === "read") {
    const report = await governed("MEMORY_GET", () => readSession({
      id: option(args, "id"),
      before: option(args, "before"),
      after: option(args, "after"),
      from: option(args, "from"),
    }));
    if (asJson) json(report);
    else console.log(readText(report));
  } else if (action === "status") {
    json(await governed("CLIENT_START", () => sessionIndexStatus()));
  } else if (action === "clear") {
    if (!flag(args, "yes")) throw new Error("clearing the session index requires --yes");
    json(clearSessionIndex());
  } else {
    throw new Error("use: aethmere-agent sessions index | search | read | status | clear");
  }
}

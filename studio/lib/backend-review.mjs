// Only the host supplies model names. This method works without a model switch.
const SERVICE_INTENT = /(?:后端|服务端|后台任务|事务回滚|并发|重试|幂等|数据库|数据表|重复(?:扣款|扣减|写入|入库|消费|提交)|回执|死锁|行锁|乐观锁|写入冲突|队列|租约|订单去重|接口开发|接口报错|服务接口|服务故障|接口重放|消息重放|重试机制|限流|缓存击穿|请求超时|批量导入|任务领取|定时任务|数据库迁移|\b(?:back[- ]?end|server[- ]?side|serverless|sql(?:ite)?|stored procedure|postgres(?:ql)?|mysql|transaction(?:al|s)?|idempoten\w*|race condition|concurren\w*|retry|retries|deduplicat\w*|duplicate (?:write|insert|request)s?|webhooks?|deadlock|database|api (?:endpoint|handler|route|server)|rest api|message queue|outbox)\b)/iu;
const SERVICE_PATH = /(?:\.(?:sql|prisma)|(?:^|[/\\])(?:server|backend|workers?|handlers?|controllers?|repositories|migrations?|services?|db|database|api|routers?)[/\\].+\.(?:[cm]?[jt]s|py|go|rs|rb|java|kt|php|cs)|(?:^|[/\\])(?:server|migration|repository|controller|worker|handler|route|schema|database|dao)(?:[._-][\w-]+)?\.(?:[cm]?[jt]s|py|go|rs|rb|java|kt|php|cs))$/iu;
const ONLY_UI = /(?:只|仅)(?:修改|改|动|做|处理|修复|调整)?(?:前端|样式|视图|布局|配色|文案)|\b(?:front[- ]?end|ui|css|copy) only\b/iu;

export function backendRequest(text) {
  return typeof text === "string" && !ONLY_UI.test(text)
    && (SERVICE_INTENT.test(text) || text.split(/[\s"'，。、,]+/u).some(backendSource));
}

function backendSource(file) {
  return typeof file === "string" && !/(?:^|[/\\])(?:node_modules|dist|vendor|out|docs)(?:[/\\]|$)/iu.test(file)
    && SERVICE_PATH.test(file);
}

export function backendEdit(name, input) {
  if (!input || (typeof input !== "object" && typeof input !== "string")) return false;
  if (/^(?:Edit|Write|MultiEdit|edit_file|write_file)$/iu.test(name)) {
    return backendSource(input.file_path || input.path);
  }
  if (!/^(?:apply_patch|patch)$/iu.test(name)) return false;
  const patch = typeof input === "string" ? input : input.patch || input.input;
  return typeof patch === "string" && patch.split(/\r?\n/u).some((line) => {
    const target = line.match(/^\*\*\* (?:(?:Update|Add|Delete) File|Move to): (.+)$/u);
    return target && backendSource(target[1]);
  });
}

// Automatic context is fixed text. Full checks are available on explicit request.
export const BACKEND_REVIEW = "Aethmere backend review. Respect output and tool limits. Test the contract first. Bind owner, identity and intent. Replay the saved receipt before checking changed state. Require zero writes even for no-op updates. Reject conflicts. Recheck under a transaction with a unique key and conditional write. Roll back together. Test overlapping connections, lost replies and partial failure. Count actual writes and side effects. Report only observed results.";
export const BACKEND_EDIT = "DB: verify owner and intent. Replay the receipt with zero writes. Check races, rollback and trigger counts. Respect tool limits.";

export const BACKEND_GUIDE = [
  "Aethmere backend review. Use the project contract and the user's constraints. Plan the outcome, the executor's scope and a falsifiable acceptance test before code. Apply only relevant checks.",
  "For durable effects specify the business key, owner and request identity, the original receipt and permitted writes. Separate identical replay from changed input or a competing owner. Read the saved receipt before re-evaluating a changed balance or expiry. A successful replay performs zero writes, including no-op UPDATE, triggers, new notifications or lease renewal.",
  "Choose a single commit point. Recheck conditions under the write transaction, use a unique constraint and a conditional transition, and inspect affected rows. If another writer wins, re-read the winning state and compare the full intent. Roll back all writes together on failure. Bound retries to transient errors with the same identity.",
  "Verify with real overlapping connections, a dropped response, a conflicting retry and a failure between writes. Count inserts, updates and deletes with database triggers, inspect stored state and ordered side effects, and check a competing tenant. Report measured results separately from untested assumptions.",
  "Use approved project evidence only. Do not disclose local inputs. A guide grants no new permissions.",
].join("\n");

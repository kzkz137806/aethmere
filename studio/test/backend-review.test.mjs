import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { backendRequest, BACKEND_REVIEW } from "../lib/backend-review.mjs";
import { frontendRequest, FRONTEND_REVIEW } from "../lib/frontend-review.mjs";

test("Studio uses the same scoped backend and visual reviews as the agent", () => {
  const main = readFileSync(new URL("../main.mjs", import.meta.url), "utf8");
  for (const kind of ["backend", "frontend"]) {
    const guide = kind.toUpperCase() + "_REVIEW";
    assert.ok(main.includes(kind + "Request(messages.at(-1).content) ? [{ role: \"system\", content: " + guide));
    const read = folder => readFileSync(new URL(folder + "/lib/" + kind + "-review.mjs", import.meta.url), "utf8");
    assert.equal(read(".."), read("../../agent-client"));
  }
  assert.ok(backendRequest("数据库重复写入"));
  assert.ok(!frontendRequest("只改后端数据库"));
  assert.ok(frontendRequest("检查调度页的交互反馈"));
  assert.ok(FRONTEND_REVIEW.length <= 500 && BACKEND_REVIEW.length <= 500);
  assert.ok(BACKEND_REVIEW.includes("zero writes"));
  assert.ok(FRONTEND_REVIEW.includes("phone widths"));
});

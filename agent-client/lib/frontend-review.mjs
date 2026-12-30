// This guidance ships with the client. Only a matched frontend task receives it.
// The user's request, project style and approved design always take precedence.
const FRONTEND_WORDS = /(?:前端|页面|界面|美感|皮肤|视觉反馈|交互反馈|调度页|页面风格|桌面端布局|网页|排版|配色|视觉|美学|审美|品味|动效|卡片|侧栏|按钮|表单|导航栏|移动端|响应式|落地页|官网|登录页|组件(?:样式|布局)|\b(?:ui|ux|front[- ]?end|landing page|dashboard|typography|responsive|layout|stylesheet|css|tailwind|navbar|webpage|web design|visual design|design system|design tokens?|hero section|page design|user interface)\b)/iu;
const UI_FILE = /(?:^|[\s/"'\\:])[^\s"'<>:]+\.(?:tsx|jsx|css|scss|sass|less|svelte|vue|html?|astro)(?=$|[\s"'\\,:>])/iu;
const NON_VISUAL = /(?:仅|只)(?:改|做|处理|修复|检查|测试)?(?:后端|服务端|接口|数据库)|\b(?:backend only|server only|api only|database only)\b/iu;

export function frontendRequest(text) {
  return typeof text === "string" && !NON_VISUAL.test(text)
    && (FRONTEND_WORDS.test(text) || UI_FILE.test(text));
}

export function frontendEdit(name, input) {
  if (!input || (typeof input !== "object" && typeof input !== "string")) return false;
  if (/^(?:Edit|Write|MultiEdit|edit_file|write_file)$/iu.test(name)) {
    return UI_FILE.test(input.file_path || input.path || "");
  }
  if (!/^(?:apply_patch|patch)$/iu.test(name)) return false;
  const patch = typeof input === "string" ? input : input.patch || input.input || "";
  return typeof patch === "string" && patch.split("\n").some((line) =>
    /^\*\*\* (?:Add|Update|Delete) File: /u.test(line) && UI_FILE.test(line));
}

// Automatic context is fixed text. Full checks are available on explicit request.
export const FRONTEND_REVIEW = "Aethmere frontend review. Respect output-only requests and tool limits. Follow the approved design. Make a prediction about the primary action, compare one alternative, then verify only as authorized. Check alignment, focus and keyboard retry at desktop and phone widths. Try a long heading beside the action at 390px and 320px. Check wrapping, overflow and visible feedback. Report only observed results.";
export const FRONTEND_EDIT = "UI: keep approved alignment. Check long labels beside actions at 320px, keyboard focus and retry. Respect tool limits.";

export const FRONTEND_GUIDE = [
  "Aethmere frontend review. Start with the user's goal, the approved design and the project's existing visual language.",
  "Before changing anything, choose a primary action and a visual alternative. Compare both with an approved example and name one observable trade-off. Preserve a user's rejection as a constraint only in the relevant project. Example: if every row competes with the heading, try a quieter row before introducing more containers.",
  "Review the plan as its lead. State the evidence, the user's constraint and the acceptance criterion. Hand off only a bounded change and verify it independently. If you are the executor, make your own prediction before reading a reviewer's verdict, then resolve disagreements against the rendered page.",
  "Identify what the user must notice or do first. Let contrast, size and spacing establish that priority. Remove distractions and avoid adding ornamental sections or repeated labels.",
  "Use the project's components, type scale, colors and spacing. Check left edges, text baselines, icon alignment and the relationship between labels and controls.",
  "Inspect the actual page at desktop and phone widths. Check short and long labels, wrapping, overflow, keyboard focus and the main interaction. Compare before and after, fix visible problems and inspect the result again.",
  "Test loading, error, success and retry feedback with keyboard and pointer. Try one counterexample, such as a long localized name or an empty list. Keep only visual decisions backed by the user's explicit preferences or a verified result. Never store a preference autonomously.",
  "Report what was actually checked and any missing evidence. For advice or review alone, respect the requested scope.",
].join("\n");

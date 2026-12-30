# Changelog

## Agent Client 0.16.0 and Agent Studio 0.14.0 — 2026-12-30

- Review database writes and retry behavior on backend tasks. For frontend work, compare the approved design with the rendered page and check keyboard and phone interactions.
- The Agent Client retries a lost task start or progress response once with the same request. The service returns the last matching receipt without repeating the write.
- After upgrading `aethmere-agent`, restart Claude Code, Codex, or any MCP host so long-lived stdio server processes pick up the new version.

## Agent Client 0.15.0, Agent Studio 0.13.0 and VS Code 0.13.0 — 2026-12-29

- Connect a new device without signing up. Cloud storage uses a separate account login.
- Check local records against their current evidence (`aethmere_verify`), inspect record links (`aethmere_graph`), and plan or run approved read-only tasks (`aethmere_task`, `aethmere_skill`).
- Retrieve public search results (`aethmere_search`) and share a sequence of allowed method steps (`aethmere_hub`) without copying project content.
- Load frontend review guidance for matching tasks in connected hosts and in Studio.

## Agent Client 0.14.0 — 2026-12-23

- Added search across past Claude Code and Codex sessions on the same computer. Run `aethmere-agent sessions index` once, then search from the command line or let the agent use the new `aethmere_session_search` and `aethmere_session_read` MCP tools.
- The index holds only what people and assistants wrote. Tool output, injected reminders and compaction summaries are left out, credentials are removed before storage, and nothing is uploaded. History is not read until you build the index yourself.
- Deleting a session file removes it from results on the next search. `aethmere-agent sessions clear --yes` deletes the whole index without needing a connection.
- Session search needs Node.js 22.13 or later. Every other command still runs on Node.js 20.
- Failure records now also remove AWS, Slack, GitLab, npm, Google and Stripe credentials, JSON Web Tokens, and passwords written after Chinese labels.

## Agent Client 0.12.1 — 2026-10-11

- Added opt-in, task-bound local failure records containing the input, observed result and next check. SessionStart can resume the same diagnosis in a new process without rerunning the failed command. Changed, expired or incomplete conditions require a new check.
- Added strict archive and runtime import validation before producing the zero-dependency Agent package; real isolated npm installation and Windows shim were verified on Node 24.18.0.
- Hook definitions are previews for explicit host configuration. Formal project operations still require live first-party authorization. Studio and VS Code retain their 0.12.0 releases.


## 0.12.0 — 2026-09-02

- Connected Agent Client, Agent Studio and the VS Code extension to the same first-party account and governance policy before formal project actions; governed actions fail closed when that connection is unavailable.
- Kept account recovery and data-sovereignty operations available: login, logout, revoke, diagnostics, update, rollback, backup, export and delete.
- Added bounded, content-free governance events for transport and outcome diagnosis. Prompts, answers, project content, paths, URLs, IP addresses, user agents, credentials, tokens and secrets are not accepted by the event contract.
- Added one-time computer linking, account-scoped context transfer and local resumable queues with duplicate-safe acknowledgement.
- Updated all public-client copies to the `Aethmere Public Client and Verification License 1.0` and published fresh SHA-256 checksums. The Windows Studio launcher and Electron runtime remain unsigned.

## Unreleased — 2026-08-26

- Restored the user-facing `aethmere-agent` CLI as the GitHub product entry point and moved the separately versioned `aethmere` benchmark verifier out of the primary download path.

## 0.10.2 — 2026-08-25

- Corrected every public V5 comparison label to name the same 7B model with Aethmere versus without memory.
- Kept all V3/V5 counts, denominators and source-receipt hashes unchanged.
- Released only the verification CLI and aggregate wording update; Agent Client, VS Code and Agent Studio artifacts remain unchanged.

## 0.10.1 — 2026-08-24

- Added an auditable Windows x64 Agent Studio public preview for managing `.aethmere/context.json` and chatting through a loopback Ollama model.
- Added a small native launcher that keeps the extracted portable directory unchanged after startup; verified a fresh extracted ZIP before and after launch against 84 artifact hashes.
- Kept the private service runtime, retrieval/ranking implementation, internal prompts, private evaluations and project material out of the desktop package.
- Published the Studio as an unsigned portable ZIP with an explicit unknown-publisher notice and SHA-256 checksum; no installer or code-signing claim is made.

## 0.10.0 — 2026-08-24

- Added a zero-dependency local Agent Client with real MCP handshake, local context management and Codex/Claude Code connection commands.
- Added a minimal VS Code plugin for saving selected text to the local context store and connecting the current workspace.
- Published the full same-question V5 comparison between a 7B model with Aethmere and the same 7B model without memory: Chinese, English and combined correct/total counts and rates.
- Kept private service runtime, recall/ranking implementation, internal workflows, prompts, cases and raw outputs outside public artifacts.

## 0.9.0 — 2026-08-24

- Published the reviewed V3/V5 sealed evaluation aggregate and method boundary.
- Added `aethmere eval` plus online hash checks for the website and GitHub copies.
- Kept raw questions, prompts, model outputs and private runtime source outside the public release.

## 0.8.1 — 2026-08-24

- Published the zero-dependency local verification CLI.
- Added strict evidence-ID positive and adversarial examples, a checker for user-supplied JSON, and release-integrity checks.
- Kept private runtime source, private cases, prompts, raw outputs, customer data, and project material outside the public repository and package.

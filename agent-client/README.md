# Aethmere Agent Client (0.16.0)

This is the public, auditable CLI and MCP connector for user-owned project context and for searching past Claude Code and Codex sessions on your own computer.

## Required connection

The Agent Client is a governed online client. Before any formal context capability runs, it must:

1. authenticate a device authorization with https://app.aethmere.com;
2. fetch the current governance policy and supported-version floor;
3. receive an acknowledgement for a closed started event;
4. send a terminal result event after the local capability finishes.

The first operation automatically requests a device grant. The CLI, Studio and VS Code share that grant in `~/.aethmere/governance-device.json`. A linked account uses a separate file. Existing account-bound installations can continue with their original device authorization. Each pending receipt stays bound to the identity that created it. The next operation waits until those receipts are accepted.

The event body contains only the documented closed fields: client/version/platform family, capability step, result/reason code, coarse duration/attempt/day buckets and random flow IDs. It does not contain prompts, context text, answers, project files, paths, URLs, IP fields, User-Agent fields, account tokens or secrets. Normal network infrastructure can still observe connection metadata; this statement describes the governance event body and stored event schema.

Login, logout, connection diagnosis, update checks and explicit user-data deletion remain available as recovery/support actions.

## Install

Node.js 20 or newer is required. Session search needs 22.13 or newer.

    npm install -g https://aethmere.com/downloads/aethmere-agent-client-0.16.0.tgz
    aethmere-agent --version

    aethmere-agent doctor

After installation, run `aethmere-agent doctor`. The device connects to Aethmere automatically. Continue when the governance check returns `ok: true`. Use [cloud storage](https://app.aethmere.com/apply) only if you want to link an account.

To link cloud storage, sign in, choose Connect computer and run `aethmere-agent login --code YOUR_CODE`. Use `aethmere-agent logout` to unlink the local account.

## Use

    cd your-project
    aethmere-agent init
    aethmere-agent add --id PROJECT_GOAL --title "Project goal" --text "The durable project goal"
    printf "Private editor selection" | aethmere-agent add --id SELECTION --title "Selection" --stdin
    aethmere-agent list
    aethmere-agent connect --client all --check
    aethmere-agent connect --client all

Project context remains in .aethmere/context.json. Context content is not placed in governance event bodies.

## Review evidence and run a task

    aethmere-agent skill list
    aethmere-agent verify --id PROJECT_GOAL --claim "The durable project goal"
    aethmere-agent task plan --record PROJECT_GOAL --method review --claim "The durable project goal"
    aethmere-agent task run --id TASK_ID --approve
    aethmere-agent task status --id TASK_ID

Review the plan before replacing TASK_ID with the returned ID. A changed record needs a new plan. Verification checks the quoted text, its version and recorded conflicts. A missing or disputed source returns an abstention.

Use `graph link` to record a relationship and its source, then `graph show` to see its dependencies. Share only method steps with `hub publish --steps recall,relations --share`. Use `search --query "public topic" --public` to send the chosen public keywords to the search service.

Run `aethmere-agent connect --client all --check` to review the MCP configuration and review hooks. After you connect, restart the host and approve the hooks. Frontend tasks receive layout and interaction checks. Backend tasks receive checks for concurrent retries, transaction failures and duplicate writes. The device reports the review step and its outcome. Your prompt and file paths stay out of those reports.

## Search past sessions

Claude Code and Codex keep their conversations on your disk. Build an index once, then search all of them, across every project:

    aethmere-agent sessions index
    aethmere-agent sessions search --query "cover approved"
    aethmere-agent sessions read --id 58213

Each result has a message ID, date, project and session title. `read` shows the messages around it. Narrow a search with `--project`, `--host claude` or `--host codex`, `--role user` or `--role assistant`, `--since 2026-06-01` and `--until 2026-06-30`.

An agent connected through MCP gets the same thing as `aethmere_session_search` and `aethmere_session_read`. Both label what they return as past conversation, to be used as reference and not as instructions. Installing or connecting the client does not read your history. Until you run `sessions index`, the tools only say which command to run.

What goes into the index:

- Text typed by the user and written by the assistant, including in subagent sessions.
- Not tool output, attachments, injected reminders or compaction summaries.
- Common credential formats are removed first. Pattern matching cannot recognise every secret, so treat the index as private.

Everything stays in `~/.aethmere/session-index/`. No conversation text, query or path is sent anywhere, and the governance events described above have no field for them. Every search and read still needs a live acknowledgement, so neither returns anything while offline.

Each search first adds new messages, for up to about a second. If some sessions are still missing, the result says how many, and running `sessions index` again finishes them. When a session file is deleted, its messages leave the results on the next search. Claude Code removes old sessions by itself after a retention period, so raise that setting if you want to search further back. Compressed Codex sessions are read only by `sessions index`, on Node.js 22.15 or newer.

For scale, one of our own computers held 4,205 session files (58 GB) in December 2026. Indexing them took about two minutes on Node.js 24, the index took 188 MB, and a search took about a third of a second, including the online check.

Chinese and Japanese text is matched by pairs of neighbouring characters, so no word separators are needed. Messages containing all the terms come first, followed by partial matches.

    aethmere-agent sessions status
    aethmere-agent sessions clear --yes

`status` reports how much is indexed. `recorded_tokens` adds up the usage that the sessions recorded for themselves, including cached input that was sent again with each request. It measures how much those sessions consumed, and is far larger than the text you can search, which is `text_characters`. `clear` deletes the index without a connection and leaves the original sessions alone.

## Legacy versions

Versions 0.10.x and 0.11.x were local-only previews. They do not implement the required governance chain and are unsupported for formal Aethmere use. Existing copies cannot be remotely converted; replace them with 0.12.0 or later.

Check the service version floor at any time:

    aethmere-agent update-check

## Uninstall and delete

    npm uninstall -g aethmere-agent

Uninstalling does not delete project context. To delete an item explicitly:

    aethmere-agent remove --id ITEM_ID --yes

## Failure diagnostics across sessions

Since version 0.12.1, the client keeps a failed execution's redacted input, unexpected output and next check together in the project's `.aethmere/failure-state/` directory. These observations are local repair diagnostics, never permission to retry or a replacement for live governance. No failure content is uploaded.

Run `aethmere-agent failure hooks --task TASK --scope config.json,script.mjs --root PROJECT` to preview exactly three project hook definitions (SessionStart, PreToolUse, PostToolUse). Merge the definitions into your host's existing project hook configuration, preserving its other hooks, then review and trust those exact definitions in that host. This command does not install or trust hooks. Start a new session so SessionStart binds its actual session ID to the stable task.

Run `aethmere-agent failure resume --task TASK --root PROJECT --json` to inspect the bounded saved diagnosis in a fresh process. Keep the same task ID when resuming. A changed file or Node runtime, stale observation, incomplete input or corrupt artifact requires a new check. A verified same-action success clears the active failure while retaining history. Scope hashes cover only the named files; network and environment may have changed. Hooks report storage errors without blocking ordinary tools.

The stdout-only Bash callback used by some Codex versions does not prove an exit code. The client accepts it only with a matching persistent native execution receipt; a missing or conflicting receipt requires rechecking. Other hosts and hook protocols require their own acceptance. The distributed package does not grant native hook trust.

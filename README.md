# Aethmere-OS · 识宙

**English** | [简体中文](README.zh-CN.md)

**Aethmere-OS has processed over 400 billion tokens and supports unlimited context in theory. Keep withdrawn memories out of AI answers.**

[![A source revokes fact A. A new session asks for it and the release is denied, while valid fact B still goes through.](https://aethmere.com/og-governance.png)](https://aethmere.com/en/research/revoked-state.html)

[Website](https://aethmere.com/en/) · [Watch the demo](https://aethmere.com/en/research/revoked-state.html) · [Read the paper](https://arxiv.org/abs/2608.12476) · [Benchmarks](EVALUATION.md) · [Install](#install-the-agent-client) · [Releases](https://github.com/kzkz137806/aethmere/releases)

## Try local session search in 60 seconds

Index the Claude Code and Codex conversations already on your computer, check your local token total, and connect MCP without creating an account (Node.js 22.13+ for session search, Node.js 20+ for local context and MCP):

```bash
npm install --global https://aethmere.com/downloads/aethmere-agent-client-0.16.0.tgz
aethmere-agent sessions index
aethmere-agent sessions status
aethmere-agent sessions search --query "deployment target"
aethmere-agent connect --client all
```

Restart Claude Code or Codex after `connect` so the MCP process loads the tools. The index stays in `~/.aethmere/session-index/` with credentials removed, and project context stays in `.aethmere/context.json` without uploading project files.

## Published benchmark summary

Full setups, readers, latencies, and open gaps are documented in [EVALUATION.md](EVALUATION.md) and the [GPM paper](https://arxiv.org/abs/2608.12476).

| Suite | Scope | Aethmere | Reference baseline |
|---|---|---:|---:|
| **GPM frozen rule suite** | 3,600 state-governance cases | 3,600/3,600 (100.0%) | 1,800/3,600 (strongest simple policy) |
| **BABILong qa3 (32k–128k)** | 300 3-hop stories, 5-chunk budget, rule reader | 300/300 (100.0%) | 8/300 multi-round vector RAG, 1/300 BM25 |
| **BABILong qa3 (256k–1M)** | 48 paired 3-hop stories, 5-chunk budget, rule reader | 48/48 (100.0%) | 0/48 BM25 and TF-IDF |
| **LongMemEval-S retrieval** | 470 answerable questions across 246,750 messages | 94.9% top-20 hit, 81.7% full-session cover | 307 ms median search latency |
| **MemoryAgentBench (FactConsolidation-SH)** | 400 conflict-resolution questions, 25,677 facts | 368/400 (92.0%) | 181/400 (45.25%) BM25 |
| **V5 sealed same-question set** | 4,800 bilingual cases | 4,800/4,800 (100.0%) | 1,982/4,800 (41.3%) Qwen2.5 7B direct |

## Over 400 billion tokens processed

Start a new chat and find the cover you approved six months ago, along with the notes you left on it.

As of December 30, 2026, usage reported for two Codex accounts plus usage recorded in Claude Code sessions exceeded 400 billion tokens. When a request includes context from an earlier request, those tokens count again.

The search code sets no limit on the total, so you can keep as much as your disk holds. When you ask a question, Aethmere finds the parts you need and puts them in your model's context window.

From version 0.14.0, the [Agent Client](#install-the-agent-client) in this repository searches past sessions too. It indexes the Claude Code and Codex conversations already on your computer, and you can search them from the command line or through MCP. Once the index is built, run `aethmere-agent sessions status` to see the figure for your own computer.

## Memory governance for AI agents

A project lead approves a deployment target, then replaces it. The old record is still in memory, and a search can still find it. An agent in a new session should not treat it as current.

Governed Persistent Memory (GPM) checks the current state of a fact before releasing it. We recorded five requests in Claude Code and Codex on a test project:

| Client and stage | Requested target | Current state | Result |
|---|---|---|---|
| Claude Code, before the change | `staging-blue` | Valid | Released |
| Claude Code, new session | `staging-blue` | Revoked | **Denied** |
| Claude Code, same new session | `staging-green` | Valid | Released |
| Codex, after the change | `staging-blue` | Revoked | **Denied** |
| Codex, same session | `staging-green` | Valid | Released |

[Inspect the requests and download the receipts](https://aethmere.com/en/research/revoked-state.html#evidence).

The [GPM paper](https://arxiv.org/abs/2608.12476) defines five rules for an agent's long-term memory:

- **Ledger integrity.** The history of changes can be verified.
- **Source binding.** A fact is admitted together with its source.
- **Conflict isolation.** Contradictory records are kept apart.
- **No revival.** A retracted or deleted fact stays out of later releases.
- **Exact release.** Every released claim needs support in the current state. If support is missing, the release is refused.

On a frozen set of 3,600 test cases, GPM matched every expected outcome. The strongest of three deliberately simple policies matched 1,800. The [paper](https://arxiv.org/abs/2608.12476) has the test design and full results.

Inspect the five recorded Claude Code and Codex requests, policy rules, and downloadable SHA-256 receipts on the [revoked-fact demo page](https://aethmere.com/en/research/revoked-state.html#evidence), or read the full formal specification in the [GPM paper](https://arxiv.org/abs/2608.12476).

## Eight parts, one governance system

Memory is one of eight parts in Aethmere-OS. Each part governs a different way an agent can go wrong.

| Part | What it governs |
|---|---|
| **Unified command** | The order of work, who has the authority to decide, and whether a result is released, withheld or blocked. Currently runs in audit mode |
| **Agent Core** | What the user asked for, which actions need approval, and a receipt for each action taken |
| **Search** | Which outside sources are admitted, how fresh they are, and where each piece of evidence came from |
| **Memory** | Project context that lasts across sessions, and which recorded facts are still valid |
| **Skills** | Procedures an agent has learned, with evidence that they work before they are promoted |
| **Knowledge graph** | Typed links between concepts, used to find related material. A link alone never counts as proof |
| **Hub** | Authenticated sharing between devices and teams, tenant separation, and an append-only record of changes |
| **Anti-hallucination** | Whether each claim has support, where sources disagree, and when the system should decline to answer |

## What you can use today

| Capability | Status |
|---|---|
| Full eight-part governance system | Runs inside Aethmere-OS. The service code is private |
| Search past Claude Code and Codex sessions on your computer | [Agent Client 0.16.0](#search-your-past-sessions), in this repository |
| Local project context, evidence checks, and governed tasks over MCP | [Agent Client 0.16.0](#install-the-agent-client), in this repository |
| Live device and policy check before each formal action | Built into Agent Client, Studio and the VS Code extension |
| GPM release control | [Paper](https://arxiv.org/abs/2608.12476) and [recorded run](https://aethmere.com/en/research/revoked-state.html) |
| Over 400 billion tokens processed | [How we counted Codex and Claude Code usage](#over-400-billion-tokens-processed) |

## Install the Agent Client

Use Node.js 20 or later (22.13 or later for session search). No account is required for local governance, session search, or MCP tools. Run `aethmere-agent doctor` after installation and the device connects to Aethmere automatically; link an [Aethmere account](https://app.aethmere.com/apply) only if you want cloud storage.

```bash
npm install --global https://aethmere.com/downloads/aethmere-agent-client-0.16.0.tgz
aethmere-agent --version
aethmere-agent doctor
cd your-project
aethmere-agent init
aethmere-agent add --id PROJECT_GOAL --title "Project goal" --text "Add the background you want your AI to retain"
aethmere-agent list
aethmere-agent connect --client all --check
aethmere-agent connect --client all
```

The `--check` line previews the MCP configuration and frontend/backend review hooks, and the final command writes them while keeping backups of existing config files. Restart Claude Code or Codex after connecting or upgrading so the running MCP process switches to the new version, then approve the hooks when prompted. To link optional cloud storage, sign in at `app.aethmere.com`, open your context space to get a one-time computer code, and run `aethmere-agent login --code CODE`.

For any other MCP-compatible host (such as a custom harness or editor), register `aethmere-agent` over stdio:

```json
{
  "mcpServers": {
    "aethmere": {
      "command": "aethmere-agent",
      "args": ["mcp", "--root", "/path/to/your-project"]
    }
  }
}
```

Through MCP, your agent can list and read saved project context, search past sessions, verify quoted claims against current records (`aethmere_verify`), run public keyword search (`aethmere_search`), inspect record links (`aethmere_graph`), and plan or run approved read-only tasks (`aethmere_task`, `aethmere_skill`). Project context stays in `.aethmere/context.json` inside the project, and your files do not need to be uploaded. See the [five-minute quick start](QUICKSTART.md) for the complete guide.

### Search your past sessions

```bash
aethmere-agent sessions index
aethmere-agent sessions search --query "cover approved"
aethmere-agent sessions read --id 58213
```

The first command reads the Claude Code and Codex sessions on this computer. After that, new messages are picked up during each search, and an agent connected through MCP can search on its own when you mention earlier work. The index stays in `~/.aethmere/session-index/`. It holds only what you and the assistant wrote, with credentials removed. [See how it works](agent-client/README.md#search-past-sessions).

## Product downloads

| Download | Purpose | Install |
|---|---|---|
| **Aethmere Agent Client 0.16.0 (`aethmere-agent`)** | Search past sessions, save local project context, verify claims, and connect to MCP hosts | `npm install -g https://aethmere.com/downloads/aethmere-agent-client-0.16.0.tgz` |
| **Aethmere Studio 0.14.0 (Windows x64)** | Optional visual context management and local Ollama chat | Download [`aethmere-studio-0.14.0-windows-x64.zip`](https://github.com/kzkz137806/aethmere/releases/download/v0.16.0/aethmere-studio-0.14.0-windows-x64.zip) |
| **VS Code extension 0.13.0** | Save selected text and inspect local context through the Agent Client | Download [`aethmere-vscode-0.13.0.vsix`](https://github.com/kzkz137806/aethmere/releases/download/v0.16.0/aethmere-vscode-0.13.0.vsix) |

Every release file includes a SHA-256 checksum. Studio is an unsigned portable Windows preview. Extract the complete ZIP before running `Aethmere Agent Studio.exe`. Windows may display an “Unknown publisher” warning. Formal capabilities connect automatically as a governed device to `https://app.aethmere.com` without requiring sign-up, while cloud storage uses a separate account login. Studio can also contact loopback Ollama at `http://127.0.0.1:11434` after a user requests local-model work. Governance events use a closed schema containing result metadata only. They never include prompts, answers, project content, context text, paths, URLs, IP addresses, user-agent strings, account tokens, or secrets. If authorization, policy, version, or event delivery cannot be verified, the formal capability stops. Source is available in [`studio/`](studio/), [`agent-client/`](agent-client/), and [`vscode/`](vscode/).

## Windows desktop app (optional)

1. Download the Studio ZIP and `.sha256.txt` from the [v0.16.0 release](https://github.com/kzkz137806/aethmere/releases/tag/v0.16.0) or [aethmere.com/downloads](https://aethmere.com/downloads/).
2. Verify the SHA-256 checksum, then extract the complete archive instead of moving the EXE by itself.
3. Run `Aethmere Agent Studio.exe`, select a project, and save context.
4. To chat with a local model, start Ollama and install at least one model. Context management remains available without Ollama.

Studio and the command-line Agent Client share the same `.aethmere/context.json`, so you can use either or both.

## Sealed same-question evaluation

[Browse all 4,800 V5 questions and conversation histories](EVALUATION.md#v5-questions). The two sets contain 2,400 cases each, grouped by the language of the recorded history.

| Test | Passed | Pass rate |
|---|---:|---:|
| Aethmere memory decisions (V5) | 4,800/4,800 | 100.0% |
| Qwen2.5 7B answering directly | 1,982/4,800 | 41.3% |

V5 required 2,240 exact answers, 2,260 abstentions and 300 handoffs to ordinary Q&A. The two runs used identical inputs. See the [evaluation notes](EVALUATION.md) for the different checks used for each run.

## Optional benchmark verifier

The separately versioned `aethmere` command reproduces public aggregate evaluation data and release-integrity checks. Install it only if you want to audit those published receipts:

```bash
npm install --global https://aethmere.com/downloads/aethmere-cli-0.10.2.tgz
aethmere eval
```

This verifier does not provide project memory or MCP integration. For normal use, install `aethmere-agent` from the product-download table above.

## Cite the paper

```bibtex
@misc{xu2026gpm,
  title         = {Governed Persistent Memory: Source-Bound State Semantics and Fail-Closed Release for Long-Horizon Agents},
  author        = {Guodong Xu},
  year          = {2026},
  eprint        = {2608.12476},
  archivePrefix = {arXiv},
  primaryClass  = {cs.AI},
  url           = {https://arxiv.org/abs/2608.12476}
}
```

## Questions and counterexamples

If you know a sequence of events where the GPM rules would release a withdrawn fact, or block a valid one, [open an issue](https://github.com/kzkz137806/aethmere/issues/new) with the steps.

## Public scope

The primary product in this repository is the publicly auditable local Aethmere CLI (`aethmere-agent`), accompanied by the optional Studio and VS Code interfaces. A separate benchmark verifier, aggregate evaluations, and their documentation are included for reproducibility, but they are not the product entry point. Aethmere's private service runtime, internal prompts, retrieval-ranking algorithms, private evaluation items, raw model outputs, customer data, and project materials are not included.

- Website: [aethmere.com](https://aethmere.com)
- Downloads: [GitHub Releases](https://github.com/kzkz137806/aethmere/releases)
- Private security reports: [GitHub private vulnerability reporting](https://github.com/kzkz137806/aethmere/security/advisories/new)

See [LICENSE.txt](LICENSE.txt) for license terms.

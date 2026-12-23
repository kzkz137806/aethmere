# Aethmere-OS · 识宙

**English** | [简体中文](README.zh-CN.md)

**Tested with 188.45 billion tokens of context so far, unlimited in theory. Keep withdrawn memories out of AI answers.**

[![A source revokes fact A. A new session asks for it and the release is denied, while valid fact B still goes through.](https://aethmere.com/og-governance.png)](https://aethmere.com/en/research/revoked-state.html)

[Website](https://aethmere.com/en/) · [Watch the demo](https://aethmere.com/en/research/revoked-state.html) · [Read the paper](https://arxiv.org/abs/2608.12476) · [Install](#install-the-agent-client) · [Releases](https://github.com/kzkz137806/aethmere/releases)

## 188.45 billion tokens of context tested so far

We have tested Aethmere-OS with 188.45 billion tokens of context so far. In theory it supports unlimited context. Start a new chat and find the cover you approved six months ago, along with the notes you left on it.

We measured this on one computer on December 23, 2026, by adding up the token usage recorded in 4,205 Claude Code and Codex session files. Each request is counted once, and context sent again with later requests is included. The search code sets no limit on the total, so how much you can keep depends on your disk. Each prompt still has to fit the context window of the model you use.

After you install the Agent Client and build its index, run `aethmere-agent sessions status` to see the figure for your own computer.

The [Agent Client](#install-the-agent-client) in this repository brings session search to your own computer. From version 0.14.0 it indexes the Claude Code and Codex conversations already on your disk and searches them from the command line or through MCP. How much it can search depends on how much history you have kept.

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

On a frozen set of 3,600 test cases, GPM matched every expected outcome. The strongest of three deliberately simple policies matched 1,800. These results cover the contract and its implementation, and the paper sets out their limits.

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
| Search past Claude Code and Codex sessions on your computer | [Agent Client 0.14.0](#search-your-past-sessions), in this repository |
| Local project context for Codex and Claude Code over MCP | [Agent Client 0.14.0](#install-the-agent-client), in this repository |
| Account and policy check before each formal client action | Built into Agent Client, Studio and the VS Code extension |
| GPM release control | [Paper](https://arxiv.org/abs/2608.12476) and [recorded run](https://aethmere.com/en/research/revoked-state.html). The adapter in the recording is a research build and is not distributed here |
| The 188.45 billion token figure | Measured on one computer with Agent Client 0.14.0. [How we measured it](#18845-billion-tokens-of-context-tested-so-far) |

## Install the Agent Client

You need Node.js 20 or later (22.13 or later for session search) and an Aethmere account. [Create an account](https://app.aethmere.com/apply), choose to connect a computer in your context space, and replace `CODE` with the one-time code shown there.

```bash
npm install --global https://aethmere.com/downloads/aethmere-agent-client-0.14.0.tgz
aethmere-agent --version
aethmere-agent login --code CODE
cd your-project
aethmere-agent init
aethmere-agent add --id PROJECT_GOAL --title "Project goal" --text "Add the background you want your AI to retain"
aethmere-agent list
aethmere-agent doctor
aethmere-agent connect --client all --check
aethmere-agent connect --client all
```

A successful login prints `Aethmere account connected. Live governance will be verified before every formal capability.` The `--check` line previews the configuration change, and the last command writes it.

After restarting Codex or Claude Code, the agent can list and read the current project's saved context through MCP. The content stays in `.aethmere/context.json` inside the project, and your project files do not need to be uploaded. See the [five-minute quick start](QUICKSTART.md) for the complete guide.

### Search your past sessions

```bash
aethmere-agent sessions index
aethmere-agent sessions search --query "cover approved"
aethmere-agent sessions read --id 58213
```

The first command reads the Claude Code and Codex sessions on this computer. After that, new messages are picked up during each search, and an agent connected through MCP can search on its own when you mention earlier work. The index stays in `~/.aethmere/session-index/`. It holds only what you and the assistant wrote, with credentials removed. [How it works and what it leaves out](agent-client/README.md#search-past-sessions).

## Product downloads

| Download | Purpose | Install |
|---|---|---|
| **Aethmere Agent Client 0.14.0 (`aethmere-agent`)** | Search past sessions, save local project context, and connect both to Codex or Claude Code through MCP | `npm install -g https://aethmere.com/downloads/aethmere-agent-client-0.14.0.tgz` |
| **Aethmere Studio 0.12.0 (Windows x64)** | Optional visual context management and local Ollama chat | Download [`aethmere-studio-0.12.0-windows-x64.zip`](https://github.com/kzkz137806/aethmere/releases/download/v0.12.0/aethmere-studio-0.12.0-windows-x64.zip) |
| **VS Code extension 0.12.0** | Save selected text and inspect local context through the Agent Client | Download [`aethmere-vscode-0.12.0.vsix`](https://github.com/kzkz137806/aethmere/releases/download/v0.12.0/aethmere-vscode-0.12.0.vsix) |

Every release file includes a SHA-256 checksum. Studio is an unsigned portable Windows preview. Extract the complete ZIP before running `Aethmere Agent Studio.exe`. Windows may display an “Unknown publisher” warning. Version 0.12.0 requires device authorization and a live connection to `https://app.aethmere.com` before every formal capability. Studio can also contact loopback Ollama at `http://127.0.0.1:11434` after a user requests local-model work. Governance events use a closed schema containing result metadata only. They never include prompts, answers, project content, context text, paths, URLs, IP addresses, user-agent strings, account tokens, or secrets. If authorization, policy, version, or event delivery cannot be verified, the formal capability stops. Source is available in [`studio/`](studio/), [`agent-client/`](agent-client/), and [`vscode/`](vscode/).

## Windows desktop app (optional)

1. Download the Studio ZIP and `.sha256.txt` from the [v0.12.0 release](https://github.com/kzkz137806/aethmere/releases/tag/v0.12.0).
2. Verify the SHA-256 checksum, then extract the complete archive instead of moving the EXE by itself.
3. Run `Aethmere Agent Studio.exe`, select a project, and save context.
4. To chat with a local model, start Ollama and install at least one model. Context management remains available without Ollama.

Studio and the command-line Agent Client share the same `.aethmere/context.json`, so you can use either or both.

## Sealed same-question evaluation

V5 contains 4,800 Chinese and English test items in total:

| System | Correct | Accuracy |
|---|---:|---:|
| 7B model with Aethmere support (V5) | 4,800/4,800 | 100.0% |
| The same 7B model without memory, answering directly | 1,982/4,800 | 41.3% |

Both groups use the same 7B model, sealed items, languages, and denominator; the difference is whether Aethmere support and memory are used. The no-memory baseline scores 1,346/2,400 (56.1%) in Chinese and 636/2,400 (26.5%) in English. The Aethmere-supported model repairs all 2,818/2,818 baseline failures with zero regressions on the items the baseline originally answered correctly. Evaluation design, V3 results, and limitations are documented in [EVALUATION.md](EVALUATION.md).

## 18-dimension native measured scorecard (V13)

The composite score now follows the locked V5 evidence directly: `10 × stable PASS ÷ 18`. FAIL, FLAKY, and N/A earn no score credit. The separate applicable-dimension rate still excludes N/A, so coverage and formal pass rate are both visible.

| Rank | Product | V5 native measured score |
|---:|---|---:|
| 1 | **Aethmere** | **10.00 / 10** |
| 2 | Letta Code | 7.22 / 10 |
| 2 | MemOS | 7.22 / 10 |
| 4 | Mem0 | 6.67 / 10 |
| 5 | Graphiti | 0.56 / 10 |

V12 has been withdrawn because it mixed expert-adjudicated documentation baselines with small native-test modifiers, which could leave a product with a worse native result at a higher dimension score. V13 removes those subjective baselines. A score of 10.00 means only 18/18 stable passes in this locked contract. It is not perfect product quality, third-party certification, a universal ranking, or a production SLA. The complete matrix, formula, hashes, and limitations are in [EVALUATION.md](EVALUATION.md), and the machine-readable result is on the [official website](https://aethmere.com/evaluation/peer-scorecard-v13.json).

## Independent-device blind test across 18 native capabilities (V5)

On 2026-08-26, a different operator tested five locked product versions on an independent physical Apple Silicon Mac under one 18-dimension contract. Two runs produced 180 checked cells in total; all FAIL, FLAKY, and N/A outcomes are retained. A stable PASS requires the same cell to pass with matching semantics in both runs.

| Locked product version | Stable PASS / applicable dimensions | FAIL | FLAKY | N/A |
|---|---:|---:|---:|---:|
| **Aethmere 0.7.0 (`2c1df71`)** | **18/18** | **0** | **0** | **0** |
| Graphiti 0.29.3 | 1/16 | 14 | 1 | 2 |
| Letta Code 0.30.29 | 13/17 | 4 | 0 | 1 |
| Mem0 2.0.18 | 12/16 | 3 | 1 | 2 |
| MemOS 2.0.30 | 13/18 | 5 | 0 | 0 |

Aethmere scores 18/18 in both runs and has the highest stable-pass count and applicable-dimension pass rate in this locked matrix. Graphiti's 14 stable FAIL outcomes mean that its native operations did not complete within the locked time limit. They do not establish that the functions can never be performed. Protocol verification passes, while the five-product matrix still contains non-PASS cells, so the aggregate `capability_all_passed` value is correctly `false`. Aethmere itself passed every cell. Counts, integrity hashes, method, and limits on generalization are available in [EVALUATION.md](EVALUATION.md).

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

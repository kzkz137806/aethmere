# Aethmere-OS · 识宙

[English](README.md) | **简体中文**

**目前已测试 1884.5 亿 Token 上下文，理论支持无限上下文。记忆一旦撤销，AI 的回答里就不该再出现它。**

[![来源撤销了事实 A，新会话再查 A 时被拒绝，仍然有效的事实 B 照常返回](https://aethmere.com/og-governance.png)](https://aethmere.com/research/revoked-state.html)

[官网](https://aethmere.com/) · [看演示](https://aethmere.com/research/revoked-state.html) · [读论文](https://arxiv.org/abs/2608.12476) · [GPM 复现代码](https://github.com/kzkz137806/GPM) · [安装](#安装-agent-client) · [下载](https://github.com/kzkz137806/aethmere/releases)

## 目前已测试 1884.5 亿 Token 上下文

识宙目前已测试 1884.5 亿 Token 上下文，理论支持无限上下文。换个新对话，也能找回半年前定稿的封面和你当时写的批注。

这个数取自 2026 年 12 月 23 日的 4205 个 Claude Code 和 Codex 会话文件，是它们记下的 Token 用量之和。同一次请求只算一遍，后续请求重复带上的上下文也算在内。检索代码不设总量上限，硬盘有多大就能存多少。提问时，识宙先找出用得上的内容，再放进你所用模型的上下文窗口。

从 0.14.0 起，本仓库的 [Agent Client](#安装-agent-client) 也能搜历史会话。它给你电脑上已有的 Claude Code 和 Codex 对话建索引，命令行和 MCP 都能搜。建好索引后运行 `aethmere-agent sessions status`，就能看到你自己电脑上的数。

## AI 记忆治理

项目负责人批准了一个部署目标，后来又换掉了。旧记录还在记忆里，也还搜得到。新会话里的 AI 不该再把它当成现行方案。

GPM（Governed Persistent Memory，受治理的持久记忆）在放行一条事实之前，先核对它现在的状态。我们在测试项目里用 Claude Code 和 Codex 录下了五次请求：

| 客户端与阶段 | 请求的目标 | 当前状态 | 结果 |
|---|---|---|---|
| Claude Code，变更前 | `staging-blue` | 有效 | 放行 |
| Claude Code，新会话 | `staging-blue` | 已撤销 | **拒绝** |
| Claude Code，同一新会话 | `staging-green` | 有效 | 放行 |
| Codex，变更后 | `staging-blue` | 已撤销 | **拒绝** |
| Codex，同一会话 | `staging-green` | 有效 | 放行 |

[逐条查看请求并下载回执](https://aethmere.com/research/revoked-state.html#evidence)。

[GPM 论文](https://arxiv.org/abs/2608.12476)给 AI 的长期记忆定了五条规则：

- **账本完整**：每次变更的历史都能校验。
- **绑定来源**：事实和它的来源一起录入。
- **隔离冲突**：互相矛盾的记录分开处理。
- **撤销后不复活**：撤回或删除的事实不再放行。
- **逐条放行**：放行的每条论断都要有当前有效的依据，缺了就拒绝。

在预先冻结的 3,600 个测试用例上，GPM 的结果全部符合预期。用来对照的三种简单策略里，最好的一种符合 1,800 个。测试设计和完整结果见[论文](https://arxiv.org/abs/2608.12476)。

[在本地跑 GPM-ReleaseBench](https://github.com/kzkz137806/GPM)。公开开发集有 360 个合成用例，上述 3,600 个隐藏用例未公开。使用 Node.js 22 或更新版本，在 GPM 仓库根目录运行 `node evaluate.mjs`，即可对比四种策略。

## 八个部分，一套治理系统

记忆是识宙治理系统的八个部分之一。每个部分管住 AI 容易出错的一个环节。

| 部分 | 管什么 |
|---|---|
| **统一指挥** | 先做什么、谁有权决定，结果该放行、暂缓还是拦下。目前以审计模式运行 |
| **Agent Core** | 用户要办什么事，哪些操作要先批准，每次操作留下回执 |
| **搜索** | 哪些外部来源可以采用，资料够不够新，每条证据出自哪里 |
| **记忆** | 跨会话保留项目上下文，分清哪些事实现在仍然有效 |
| **技能** | AI 学到的做事步骤，有证据证明管用才能转正 |
| **知识图谱** | 概念之间的关系，用来查找相关资料。单凭一条关系不能当证据 |
| **Hub** | 设备和团队之间的认证共享，租户隔离，变更记录只增不改 |
| **反幻觉** | 每条论断有没有依据，来源之间有没有矛盾，什么时候该拒绝回答 |

## 现在能用到什么

| 能力 | 状态 |
|---|---|
| 完整的八部分治理系统 | 在识宙系统内运行，服务端代码不公开 |
| 搜索自己电脑上 Claude Code 和 Codex 的历史会话 | [Agent Client 0.14.0](#搜索历史会话)，就在本仓库 |
| 通过 MCP 给 Codex 和 Claude Code 提供本地项目上下文 | [Agent Client 0.14.0](#安装-agent-client)，就在本仓库 |
| 客户端每次正式操作前核对账号和策略 | Agent Client、Studio 和 VS Code 插件都已内置 |
| GPM 放行控制 | 可看[论文](https://arxiv.org/abs/2608.12476)和[实录](https://aethmere.com/research/revoked-state.html) |
| 1884.5 亿 Token 这个数字 | 4205 个会话文件记下的 Token 用量之和，[算法](#目前已测试-18845-亿-token-上下文) |

## 安装 Agent Client

需要 Node.js 20 或更高版本（搜索历史会话要 22.13 以上），以及一个识宙账号。先[注册账号](https://app.aethmere.com/apply)，在你的上下文空间里选择连接电脑，再用页面给出的一次性连接码替换 `CODE`。

```bash
npm install --global https://aethmere.com/downloads/aethmere-agent-client-0.14.0.tgz
aethmere-agent --version
aethmere-agent login --code CODE
cd your-project
aethmere-agent init
aethmere-agent add --id PROJECT_GOAL --title "项目目标" --text "写入你希望 AI 长期接得上的背景"
aethmere-agent list
aethmere-agent doctor
aethmere-agent connect --client all --check
aethmere-agent connect --client all
```

登录成功会显示：`Aethmere account connected. Live governance will be verified before every formal capability.` 带 `--check` 的那条命令只预览配置改动，最后一条才写入。

重启 Codex 或 Claude Code 后，AI 就能通过 MCP 列出和读取当前项目里保存的上下文。内容放在项目目录下的 `.aethmere/context.json`，项目文件不必上传。完整步骤见[五分钟快速开始](QUICKSTART.md)。

### 搜索历史会话

```bash
aethmere-agent sessions index
aethmere-agent sessions search --query "首页封面 定稿"
aethmere-agent sessions read --id 58213
```

第一条命令读取这台电脑上 Claude Code 和 Codex 的历史会话。以后每次搜索会顺手补上新内容。通过 MCP 接入的 AI，在你提到以前的事时也能自己去搜。索引放在 `~/.aethmere/session-index/`，只收你和助手写的文字，密钥先去掉再存。[看它怎么工作](agent-client/README.md#search-past-sessions)。

## 产品下载

| 下载 | 用途 | 安装 |
|---|---|---|
| **Aethmere Agent Client 0.14.0（`aethmere-agent`）** | 搜索历史会话，保存本地项目上下文，并通过 MCP 接入 Codex 或 Claude Code | `npm install -g https://aethmere.com/downloads/aethmere-agent-client-0.14.0.tgz` |
| **Aethmere Studio 0.12.0（Windows x64）** | 可选的可视化上下文管理 + 本机 Ollama 对话 | 下载 [`aethmere-studio-0.12.0-windows-x64.zip`](https://github.com/kzkz137806/aethmere/releases/download/v0.12.0/aethmere-studio-0.12.0-windows-x64.zip) |
| **VS Code 插件 0.12.0** | 通过 Agent Client 保存选中文字、查看本地上下文 | 下载 [`aethmere-vscode-0.12.0.vsix`](https://github.com/kzkz137806/aethmere/releases/download/v0.12.0/aethmere-vscode-0.12.0.vsix) |

所有发行文件同时提供 SHA-256。Studio 是未签名的 Windows 便携预览版：请先完整解压 ZIP，再运行 `Aethmere Agent Studio.exe`；Windows 可能显示“未知发布者”。0.12.0 的每次正式能力都必须先完成设备授权，并在线连接 `https://app.aethmere.com`；用户主动调用本机模型时，Studio 还会访问 `http://127.0.0.1:11434` 的 Ollama。治理事件采用封闭字段，只包含客户端、版本、平台、策略摘要、步骤、结果、结构化原因、粗粒度耗时／次数／日期桶和随机事件标识，不包含提示词、回答、项目内容、上下文正文、路径、URL、IP、User-Agent、账号令牌或密钥。授权、策略、版本或事件送达无法验证时，正式能力停止。源码见 [`studio/`](studio/)、[`agent-client/`](agent-client/) 和 [`vscode/`](vscode/)。

## Windows 桌面端（可选）

1. 从 [v0.12.0 Release](https://github.com/kzkz137806/aethmere/releases/tag/v0.12.0) 下载 Studio ZIP 和 `.sha256.txt`；
2. 校验 SHA-256 后完整解压，不要单独移动 EXE；
3. 双击 `Aethmere Agent Studio.exe`，选择项目并保存上下文；
4. 如需本机对话，先启动 Ollama 并安装至少一个模型。没有 Ollama 时，上下文管理仍可使用。

Studio 与命令行 Agent Client 使用同一份 `.aethmere/context.json`，可以按需要组合使用。

## 同题封存评测

[查看全部 4,800 条 V5 题目和前置对话](EVALUATION.md#v5-questions)。中文记录和英文记录各 2,400 条，每条保留原来的提问。

| 测试对象 | 通过数 | 通过率 |
|---|---:|---:|
| 识宙的记忆判定（V5） | 4,800/4,800 | 100.0% |
| Qwen2.5 7B 直接回答 | 1,982/4,800 | 41.3% |

识宙这组有 2,240 条需要给出指定答案，2,260 条应当拒答，300 条应当交回普通问答。两组使用相同的输入，判定方法见[评测说明](EVALUATION.md)。

## 18 维原生实测综合分（V13）

综合分现在直接服从锁定 V5 证据：`10 × 两轮稳定 PASS ÷ 18`。FAIL、FLAKY 与 N/A 都不加分；另列的适用维度通过率仍排除 N/A，因此覆盖度和正式通过率都能看见。

| 排名 | 产品 | V5 原生实测综合分 |
|---:|---|---:|
| 1 | **Aethmere** | **10.00 / 10** |
| 2 | Letta Code | 7.22 / 10 |
| 2 | MemOS | 7.22 / 10 |
| 4 | Mem0 | 6.67 / 10 |
| 5 | Graphiti | 0.56 / 10 |

V12 已撤回：它把专家判断的文档底分与幅度很小的原生实测修正混在一起，可能出现原生实测更差、单维分却更高。V13 已去掉这些主观底分。10.00 只表示在这份锁定合同中 18/18 两轮稳定通过，不表示任意产品质量满分、第三方认证、全行业绝对总榜或生产 SLA。完整矩阵、公式、哈希和限制见 [EVALUATION.md](EVALUATION.md)，机器可读结果见 [官网 JSON](https://aethmere.com/evaluation/peer-scorecard-v13.json)。

## 原生能力 18 维独立设备盲测（V5）

2026-08-26，由不同操作者在独立物理 Apple Silicon Mac 上，将五个锁定版本放入统一 18 维合同，使用全新实例完成两轮测试。每轮 90 格，共核对 180 格；所有 FAIL、FLAKY 和 N/A 都保留。稳定 PASS 要求同一格两轮都通过且语义一致。

| 锁定产品版本 | 稳定 PASS / 适用维度 | FAIL | FLAKY | N/A |
|---|---:|---:|---:|---:|
| **Aethmere 0.7.0 (`2c1df71`)** | **18/18** | **0** | **0** | **0** |
| Graphiti 0.29.3 | 1/16 | 14 | 1 | 2 |
| Letta Code 0.30.29 | 13/17 | 4 | 0 | 1 |
| Mem0 2.0.18 | 12/16 | 3 | 1 | 2 |
| MemOS 2.0.30 | 13/18 | 5 | 0 | 0 |

Aethmere 两轮均为 18/18，在本次锁定矩阵中的稳定通过数与适用维度通过率均最高。Graphiti 的 14 个稳定 FAIL 都表示原生操作未在锁定时限内完成，不能据此断言功能不存在。协议校验通过，但五产品矩阵仍有非 PASS 项，因此整体 `capability_all_passed` 如实为 `false`；这不表示 Aethmere 未通过。两轮计数、完整性哈希、方法和不可外推边界见 [EVALUATION.md](EVALUATION.md)。

## 可选的评测复核工具

单独版本化的 `aethmere` 命令只用于复核公开聚合评测与发行文件完整性。仅在你确实要审计这些公开凭据时安装：

```bash
npm install --global https://aethmere.com/downloads/aethmere-cli-0.10.2.tgz
aethmere eval
```

这个复核工具不提供项目记忆或 MCP 接入。日常使用请安装上方产品下载表里的 `aethmere-agent`。

## 引用论文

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

## 提问和反例

如果你知道某种操作顺序会让 GPM 的规则放行已撤销的事实，或者拦下有效的事实，请[提一个 Issue](https://github.com/kzkz137806/aethmere/issues/new)，写明步骤。

## 公开边界

这个仓库的主产品入口是可公开审计的本地 Aethmere CLI（`aethmere-agent`），并提供可选的 Studio 与 VS Code 界面。另附独立的评测复核工具、聚合评测及说明用于复现，但它们不是产品入口。Aethmere 的私有服务运行时、内部提示词、召回排序算法、私有评测题、原始模型输出、客户数据和项目资料不在这里。

- 官网：[aethmere.com](https://aethmere.com)
- 下载：[GitHub Releases](https://github.com/kzkz137806/aethmere/releases)
- 私密安全报告：[GitHub private vulnerability reporting](https://github.com/kzkz137806/aethmere/security/advisories/new)

许可范围见 [LICENSE.txt](LICENSE.txt)。

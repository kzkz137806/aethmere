# Aethmere-OS · 识宙

[English](README.md) | **简体中文**

**累计处理超过 4000 亿 Token，理论支持无限上下文。记忆一旦撤销，AI 的回答里就不该再出现它。**

[![来源撤销了事实 A，新会话再查 A 时被拒绝，仍然有效的事实 B 照常返回](https://aethmere.com/og-governance.png)](https://aethmere.com/research/revoked-state.html)

[官网](https://aethmere.com/) · [看演示](https://aethmere.com/research/revoked-state.html) · [读论文](https://arxiv.org/abs/2608.12476) · [评测数据](EVALUATION.md) · [安装](#安装-agent-client) · [下载](https://github.com/kzkz137806/aethmere/releases)

## 1 分钟试跑本机历史会话搜索

免注册，直接为你电脑上已有的 Claude Code 和 Codex 历史对话建本地索引、查看本机累计 Token 并接入 MCP（历史会话搜索需 Node.js 22.13 以上，本地上下文与 MCP 需 Node.js 20 以上）：

```bash
npm install --global https://aethmere.com/downloads/aethmere-agent-client-0.16.0.tgz
aethmere-agent sessions index
aethmere-agent sessions status
aethmere-agent sessions search --query "首页封面 定稿"
aethmere-agent connect --client all
```

执行 `connect` 后重启 Claude Code 或 Codex 让 MCP 进程生效。索引保存在 `~/.aethmere/session-index/` 且自动去除密钥，项目上下文保存在 `.aethmere/context.json`，项目源码不上传。

## 公开基准实测一览

完整测试设置、读题器、耗时与当前短板见 [EVALUATION.md](EVALUATION.md) 和 [GPM 论文](https://arxiv.org/abs/2608.12476)。

| 评测集 | 范围与条件 | Aethmere | 基线对照 |
|---|---|---:|---:|
| **GPM 冻结规则集** | 3,600 条状态治理用例 | 3,600/3,600（100.0%） | 1,800/3,600（最强简单策略） |
| **BABILong qa3（32k–128k）** | 300 道三步题，五段预算，规则读题器 | 300/300（100.0%） | 多轮向量 RAG 8/300，BM25 1/300 |
| **BABILong qa3（256k–1M）** | 48 道配对三步题，五段预算，规则读题器 | 48/48（100.0%） | BM25 与 TF-IDF 均为 0/48 |
| **LongMemEval-S 检索** | 470 道可答题，246,750 条消息 | 前 20 条命中 94.9%，找齐 81.7% | 检索中位数耗时 307 ms |
| **MemoryAgentBench 冲突更新** | 400 道单跳更新题，25,677 条事实 | 368/400（92.0%） | BM25 181/400（45.25%） |
| **V5 同题封存评测** | 4,800 道双语用例 | 4,800/4,800（100.0%） | Qwen2.5 7B 直答 1,982/4,800（41.3%） |

## 累计处理超过 4000 亿 Token

换个新对话，也能找回半年前定稿的封面和你当时写的批注。

截至 2026 年 12 月 30 日，两个 Codex 账号的累计用量加上 Claude Code 会话记录中的用量，合计已超过 4000 亿 Token。同一段上下文随多次请求发送时，每次都会计入用量。

检索代码不设总量上限，硬盘有多大就能存多少。提问时，识宙先找出用得上的内容，再放进你所用模型的上下文窗口。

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

五次 Claude Code 与 Codex 请求实录、规则说明和带 SHA-256 摘要的可下载回执见[撤销事实演示页](https://aethmere.com/research/revoked-state.html#evidence)，完整形式化定义见 [GPM 论文](https://arxiv.org/abs/2608.12476)。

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
| 搜索自己电脑上 Claude Code 和 Codex 的历史会话 | [Agent Client 0.16.0](#搜索历史会话)，就在本仓库 |
| 通过 MCP 提供本地项目上下文、证据核验与受治理任务 | [Agent Client 0.16.0](#安装-agent-client)，就在本仓库 |
| 客户端每次正式操作前核对设备授权和策略 | Agent Client、Studio 和 VS Code 插件都已内置 |
| GPM 放行控制 | 可看[论文](https://arxiv.org/abs/2608.12476)和[实录](https://aethmere.com/research/revoked-state.html) |
| 累计处理超过 4000 亿 Token | [查看 Codex 和 Claude Code 的用量统计方法](#累计处理超过-4000-亿-token) |

## 安装 Agent Client

需要 Node.js 20 或更高版本（搜索历史会话要 22.13 以上）。本地治理、历史会话搜索和 MCP 工具都不需要注册账号，安装后运行 `aethmere-agent doctor` 即可自动连接服务器；只有需要使用云盘时才需要[注册识宙账号](https://app.aethmere.com/apply)。

```bash
npm install --global https://aethmere.com/downloads/aethmere-agent-client-0.16.0.tgz
aethmere-agent --version
aethmere-agent doctor
cd your-project
aethmere-agent init
aethmere-agent add --id PROJECT_GOAL --title "项目目标" --text "写入你希望 AI 长期接得上的背景"
aethmere-agent list
aethmere-agent connect --client all --check
aethmere-agent connect --client all
```

`--check` 只预览 MCP 和前后端评审钩子的配置，最后一条命令会先保留旧配置备份再写入。接入或升级 Agent Client 后，请重启 Claude Code、Codex 或你的 MCP 宿主，让常驻的 MCP 进程切到新版本，并按提示确认钩子。如果需要使用云盘，登录 `app.aethmere.com` 后在上下文空间里生成一次性连接码，再运行 `aethmere-agent login --code CODE`。

如果使用其他支持 stdio MCP 的客户端或自建 Agent 宿主，可直接加入下面的配置：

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

接入后，AI 可以通过 MCP 读写本地项目上下文、搜索历史会话，也可以用 `aethmere_verify` 按现行记录核验论断、用 `aethmere_search` 发起公开关键词检索、用 `aethmere_graph` 查记录关系，或通过 `aethmere_skill` 和 `aethmere_task` 规划并运行经确认的只读任务。项目上下文留在当前目录的 `.aethmere/context.json`，项目文件不必上传。完整步骤见[五分钟快速开始](QUICKSTART.md)。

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
| **Aethmere Agent Client 0.16.0（`aethmere-agent`）** | 搜索历史会话，保存本地项目上下文，核验论断并通过 MCP 接入 AI 客户端 | `npm install -g https://aethmere.com/downloads/aethmere-agent-client-0.16.0.tgz` |
| **Aethmere Studio 0.14.0（Windows x64）** | 可选的可视化上下文管理 + 本机 Ollama 对话 | 下载 [`aethmere-studio-0.14.0-windows-x64.zip`](https://github.com/kzkz137806/aethmere/releases/download/v0.16.0/aethmere-studio-0.14.0-windows-x64.zip) |
| **VS Code 插件 0.13.0** | 通过 Agent Client 保存选中文字、查看本地上下文 | 下载 [`aethmere-vscode-0.13.0.vsix`](https://github.com/kzkz137806/aethmere/releases/download/v0.16.0/aethmere-vscode-0.13.0.vsix) |

所有发行文件同时提供 SHA-256。Studio 是未签名的 Windows 便携预览版，请先完整解压 ZIP 再运行 `Aethmere Agent Studio.exe`，Windows 可能显示“未知发布者”。每次正式操作都会自动以设备授权在线连接 `https://app.aethmere.com`，不需要先注册账号，云盘才需要单独登录账号。用户主动调用本机模型时，Studio 还会访问 `http://127.0.0.1:11434` 的 Ollama。治理事件采用封闭字段，只包含客户端、版本、平台、策略摘要、步骤、结果、结构化原因、粗粒度耗时／次数／日期桶和随机事件标识，不包含提示词、回答、项目内容、上下文正文、路径、URL、IP、User-Agent、账号令牌或密钥。授权、策略、版本或事件送达无法验证时，正式能力停止。源码见 [`studio/`](studio/)、[`agent-client/`](agent-client/) 和 [`vscode/`](vscode/)。

## Windows 桌面端（可选）

1. 从 [v0.16.0 Release](https://github.com/kzkz137806/aethmere/releases/tag/v0.16.0) 或[官网下载页](https://aethmere.com/downloads/)下载 Studio ZIP 和 `.sha256.txt`；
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

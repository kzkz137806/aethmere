# Quick start

## 安装给用户用的 Aethmere CLI

`aethmere-agent` 是面向日常使用的产品 CLI，负责在项目中保存你明确选择的上下文、搜索历史会话，并通过 MCP 接给 Codex、Claude Code 或其他 MCP 宿主。另一个 `aethmere` 命令只是可选的公开评测复核工具，不提供项目记忆或 MCP 接入。

需要 Node.js 20 或更高版本，搜索历史会话需要 Node.js 22.13 或更高版本。

### 1. 检查 Node.js

```bash
node --version
npm --version
```

如果找不到命令，请先从 Node.js 官网安装 LTS 版本，再关闭并重新打开终端。

### 2. 安装或升级 Agent Client

```bash
npm install --global https://aethmere.com/downloads/aethmere-agent-client-0.16.0.tgz
aethmere-agent --version
```

看到 `Aethmere Agent Client 0.16.0` 就表示安装成功。如果你此前已把旧版本通过 MCP 接入了 Claude Code、Codex 或其他宿主，升级后请重启宿主或重连 MCP，让常驻的 stdio 进程切换到新版本。

### 3. 免注册连接识宙

```bash
aethmere-agent doctor
```

客户端会自动向 `https://app.aethmere.com` 申请受限设备凭据并核对在线治理，不需要先注册账号。看到治理检查返回 `ok: true` 后，就能使用项目记忆、历史会话检索、证据核验和受治理任务工具。如果以后需要使用云盘，再到 [app.aethmere.com](https://app.aethmere.com/apply) 登录账号，在上下文空间里生成一次性连接码后运行 `aethmere-agent login --code CODE`。

### 4. 在项目中保存第一条上下文

```bash
cd your-project
aethmere-agent init
aethmere-agent add --id PROJECT_GOAL --title "项目目标" --text "在这里写入你希望 AI 长期接得上的背景"
aethmere-agent list
```

上下文保存在当前项目的 `.aethmere/context.json`。每次正式能力都必须先连接 `https://app.aethmere.com`，刷新治理策略、送达此前待发终态，并取得本次开始事件的持久化确认；任一步失败都会在读取或修改上下文前停止。封闭治理事件不包含上下文正文、项目路径或账号令牌。运行 `aethmere-agent doctor` 可以随时检查设备、版本与在线治理状态。

### 5. 接入 Codex、Claude Code 或其他 MCP 宿主

```bash
aethmere-agent connect --client all --check
aethmere-agent connect --client all
```

`--check` 只预览将要修改的配置，确认无误后再运行第二条命令。命令会为现有配置保留备份，写入名为 `aethmere` 的本地 MCP 服务以及前后端评审钩子。重启 AI 客户端并确认钩子后，处理前端任务会自动加载页面布局和交互检查，处理后端任务会自动加载并发重试、事务与重复写入检查。

如果使用其他支持 stdio MCP 的客户端或自建 Agent 宿主，可以在其 MCP 配置里加入：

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

接入后，宿主可以使用以下 MCP 工具：

- `aethmere_context_list`、`aethmere_context_get`、`aethmere_context_save`、`aethmere_evidence_check`：列出、读取、保存和核对本地上下文条目；
- `aethmere_session_search`、`aethmere_session_read`：搜索本机 Claude Code 和 Codex 历史会话并查看前后文（需先完成第 6 步建索引）；
- `aethmere_verify`：对照现行记录、版本和冲突状态核验一句引述论断，缺失或有争议时自动拒答；
- `aethmere_search`：在明确指定 `public: true` 时向检索服务发起公开关键词检索；
- `aethmere_graph`、`aethmere_skill`、`aethmere_hub`、`aethmere_task`：查看记录关联、读取评审方法、分享允许的公开步骤，以及规划并运行经人工确认的只读任务；
- `aethmere_status`：查看当前项目的本地存储与治理连接状态。

命令行同样可以直接试用证据核验、任务流和公开检索：

```bash
aethmere-agent verify --id PROJECT_GOAL --claim "在这里写入你希望 AI 长期接得上的背景"
aethmere-agent task plan --record PROJECT_GOAL --method review --claim "在这里写入你希望 AI 长期接得上的背景"
aethmere-agent task run --id TASK_ID --approve
aethmere-agent search --query "public topic" --public
```

运行 `task plan` 后先查看生成的计划，再把返回的编号填入 `TASK_ID` 批准执行。原记录一旦改动，需要重新生成计划。

### 6. 搜索以前的会话

```bash
aethmere-agent sessions index
aethmere-agent sessions search --query "首页封面 定稿"
aethmere-agent sessions read --id 58213
```

`sessions index` 读取这台电脑上 Claude Code 和 Codex 的历史会话，历史多的话要几分钟，中途停掉再运行会从停下的地方接着读。以后每次搜索会顺手补上新内容，`read` 后面的编号换成搜索结果里的编号。

没运行过 `sessions index` 前，历史会话不会被读取。索引放在 `~/.aethmere/session-index/`，不上传，只收你和助手写的文字，常见格式的密钥先去掉再存。原会话删掉后，下次搜索就搜不到了。想把索引全部删掉，运行 `aethmere-agent sessions clear --yes`，原会话不受影响。

## Windows 桌面端（可选）

如果你更喜欢图形界面，可以从 [v0.16.0 Release](https://github.com/kzkz137806/aethmere/releases/tag/v0.16.0) 或[官网下载页](https://aethmere.com/downloads/)下载：

- `aethmere-studio-0.14.0-windows-x64.zip`
- `aethmere-studio-0.14.0-windows-x64.zip.sha256.txt`

校验后完整解压 ZIP，双击 `Aethmere Agent Studio.exe`。这是未签名的便携预览版，Windows 可能显示“未知发布者”，不要把 EXE 单独移出解压目录。

Studio 可以免注册启动，用来选择项目、创建和勾选本地上下文。若本机已启动 Ollama，Studio 还可以把你明确勾选的上下文发送给 `127.0.0.1:11434` 上的本机模型。Studio 不会自动扫描其他项目文件，每次正式能力仍须先在 `app.aethmere.com` 完成在线治理，且发送的封闭治理事件不含项目内容、上下文正文、路径或令牌。

## VS Code 插件

从 [v0.16.0 Release](https://github.com/kzkz137806/aethmere/releases/tag/v0.16.0) 或[官网下载页](https://aethmere.com/downloads/)下载 `aethmere-vscode-0.13.0.vsix`，然后运行：

```bash
code --install-extension aethmere-vscode-0.13.0.vsix
```

插件可以把编辑器里选中的文字保存为本地上下文，并显示当前项目已有的条目。插件先以自身 0.13.0 版本完成在线治理，再通过已安装的官方 Agent Client 执行上下文操作，任一层失败都不会继续读取选区或调用正式 Agent 能力。

## 可选：核验公开评测和发行文件

下面的 `aethmere` 是单独的评测复核工具，正常使用 Aethmere 不需要安装它。

```bash
npm install --global https://aethmere.com/downloads/aethmere-cli-0.10.2.tgz
aethmere --version
aethmere doctor --online
aethmere eval
aethmere trial
```

评测边界见 [EVALUATION.md](EVALUATION.md)。

## 常见问题

- **找不到 `aethmere-agent`**：关闭并重新打开终端；Windows PowerShell 若阻止脚本，可运行 `aethmere-agent.cmd --version`，或改用命令提示符。
- **升级后 MCP 还是旧版本**：运行 `aethmere-agent --version` 确认全局 CLI 已更新，然后重启 Claude Code、Codex 或你的 MCP 宿主，结束旧的 stdio 常驻进程。
- **项目资料会不会上传**：项目上下文保存在当前项目的 `.aethmere/context.json`，不会放入治理事件。正式能力会向 `app.aethmere.com` 发送不含正文、路径或令牌的封闭治理事件；Studio 只有在你主动调用本机模型时，才把你明确选择的内容发送给本机 Ollama。
- **换项目怎么办**：进入另一个项目目录后重新运行 `aethmere-agent init`，每个项目维护自己的上下文文件。

## 卸载

```bash
npm uninstall -g aethmere-agent aethmere-cli
```

卸载不会删除项目里的 `.aethmere/context.json`。如需删除上下文，请先确认内容已不再需要，再由你自己处理该文件。

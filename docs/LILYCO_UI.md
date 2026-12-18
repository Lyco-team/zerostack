# lilyco-ui

Lilyco 框架为 zerostack fork 提供的 **Web 配置与引导前端**。

- 技术栈：React 19 + TypeScript + Vite 6 + Tailwind CSS v4 + **shadcn/ui**（Radix UI 原语）+ `@lyco-team/lilyco-ui`（MoonlightBeams 品牌动效）
- 构建产物位于 `lilyco-ui/dist/`，由 Rust 侧 `include_dir!` 内嵌进 `zerostack` 单文件二进制，无需额外部署
- 所有接口均为同源 `/api/*`，默认只监听 `127.0.0.1`

## 功能

| 页面 | 能力 |
| --- | --- |
| 引导向导（首次启动自动进入） | 欢迎 → 选择供应商 → 填写 API Key → 实时获取并选择模型 → 测试连接并保存为快捷模型 |
| 概览 | 当前默认模型/供应商、就绪状态、快捷命令 |
| 供应商 | 内置 7 家供应商（OpenRouter / OpenAI / Anthropic / Gemini / Ollama / OpenCode Zen / OpenCode Go）与自定义 OpenAI 兼容网关；Key 的新增/更换/移除；打开模型列表直接切换默认模型 |
| 模型 | 选择供应商后实时拉取 `/models`（含上下文窗口与价格），切换默认模型，保存/切换/删除快捷模型；支持未保存 Key 的临时试拉取 |
| 设置 | `provider`、`model`、`max_tokens`、`temperature`、`context_window`、`default_prompt`、`default_permission_mode` |
| 引导文档 | 四步配置说明、环境变量、安全说明、重新运行引导 |

## 安装

包名 `lzerostack`（crates.io / cargo-binstall），安装后的 CLI 命令仍为 `zerostack`：

```bash
# 预编译二进制（推荐）
cargo binstall lzerostack

# 从 crates.io 源码编译
cargo install lzerostack --locked

# 从 fork 仓库直接安装
cargo install --git https://github.com/Lyco-team/zerostack --bin zerostack --locked
```

`cargo binstall lzerostack` 会从 GitHub Release `v<version>` 下载 `lzerostack-<target>.tar.gz`（含 `.sha256` 校验）并解压出 `zerostack` 二进制。需要启用了 `lilyco-ui` 的完整特性构建，release 资产均由 `--all-features` 编译。

## 启动

```bash
# 启动 Web 配置界面（默认 http://127.0.0.1:38765/）
zerostack --lilyco-ui

# 自定义端口 / 监听地址
zerostack --lilyco-ui --lilyco-ui-port 8080
zerostack --lilyco-ui --lilyco-ui-host 0.0.0.0 --lilyco-ui-token "$(openssl rand -hex 16)"
```

| 参数 | 环境变量 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `--lilyco-ui` | — | 关闭 | 启动 Web 配置服务器并退出（不进入 TUI） |
| `--lilyco-ui-host` | — | `127.0.0.1` | 监听地址；非回环地址必须配合 token |
| `--lilyco-ui-port` | — | `38765` | 监听端口 |
| `--lilyco-ui-token` | `LILYCO_UI_TOKEN` | 无 | 访问令牌，支持 `?token=...` 或 `X-Lilyco-Token` 请求头 |

监听回环地址时，服务会校验 `Host` 头（仅允许 `localhost` / `127.0.0.1` / `::1`）以防御 DNS 重绑定。

## 国际化和无障碍（遵循 Lilyco 框架约定）

对齐的框架文档：
- `lilyco/docs/ui/05-react-shadcn-mapping.md` §5.1 主题 / §5.2 i18n / §5.3 缩放 / §6 无障碍
- `lilyco/docs/ui/03-design-language.md` §8 无障碍细则
- `lilyco/docs/rapid/reference/api.md`（OpenAPI + 错误信封）
- `lilyco/docs/ui/06-ten-year-ui-architecture.md` §4.1.5（Web 自描述端点）

### i18n
- 语言三态：**跟随系统（`system`）/ 简体中文（`zh-CN`）/ English（`en`）**，默认 `system`
- 持久化键 `lilyco-language`；`system` 模式下用 `resolveLocale(navigator.languages)` 解析，无匹配回退 `en`；监听 `languagechange` 与 `storage` 事件，并同步 `<html lang>`
- `?lang=en|zh|system` 仅在首次访问（无已保存偏好）时生效
- 顶栏地球按钮与设置页「显示与无障碍」均可切换
- 文案表位于 `lilyco-ui/src/lib/i18n.tsx`；`npm run build` 前会运行 `scripts/check-i18n.mjs`，校验 zh-CN / en key 集合及数量一致（多/缺 key 直接构建失败）
- 版式：正文行高 1.7、标签/按钮 1.4 适配 CJK；按钮宽度按较长语言预留，不使用 `nowrap` 硬撑

### 主题与缩放
- 主题三态：`system` / `dark` / `light`，持久化键 `lilyco-theme`；实际值写入 `html[data-theme]` 并同步 `.dark` class，`system` 跟随 `prefers-color-scheme` 并监听变化
- `:root` 为浅色令牌（`color-scheme: light`），`.dark` / `[data-theme="dark"]` 为深色令牌（`color-scheme: dark`）；原生控件（输入、下拉、滚动条）随主题切换
- 字号缩放 75%–250%（步进 25%），持久化键 `ui-scale`，写入 `document.documentElement.style.fontSize = 16 * pct / 100 px`，全站使用 rem；侧栏与设置页均提供 `− 100% +` 控件，点击百分比重置为 100%

### 无障碍
- 跳转链接（Skip to main content，聚焦时显示）、`header` / `nav[aria-label]` / `main#main-content` 语义地标
- 切换页面时焦点移到 `main` 并用 `aria-live="polite"` 播报当前页面；`aria-current="page"` 标记当前导航项
- 所有按钮有可读名称（`aria-label` 或文本），图标 `aria-hidden`；表单控件均有 `label[for]` 或 `aria-label`；数字区间进入 `min`/`max` 属性并用 `.field-hint` + `aria-describedby` 关联
- 加载/保存/获取模型状态使用 `role="status"` + `aria-live`，按钮带 `aria-busy`；错误用 `role="alert"`；无限定进度条不写 `aria-valuenow`
- 焦点可见：全局 `:focus-visible` 2px 焦点环 + 2px offset；可滚动区域（模型列表、命令示例）`tabindex="0"` + `role="region"` + `aria-label` + 内描边焦点（`.scroll-region`）
- `prefers-reduced-motion: reduce` 下停用动画/过渡并隐藏装饰性月光图层，状态文字保留
- 对比度：浅/深两套令牌均满足正文与次要文字 ≥4.5:1、控件边框 ≥3:1；不使用低对比硬编码颜色
- 移动端：底部 TabBar、`≥44px` 触控热区、`≥16px` 输入字号、`env(safe-area-inset-bottom)`
- 真实浏览器验收：320 / 390 / 768 / 1440 零横向溢出；无未命名按钮、无未关联标签的输入控件

## 后端 API（OpenAPI 3.1 + rapid 错误约定）

自描述端点（无需 token；在同一监听地址上）：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/healthz` | 存活探针 `{"status":"ok"}` |
| GET | `/readyz` | 就绪探针（配置可读即 200） |
| GET | `/openapi.json` | OpenAPI 3.1 文档（客户端契约，含全部 `/api/*` 路径与 schema） |
| GET | `/llms.txt` | 给 LLM/agent 的纯文本操作说明 |
| GET | `/.well-known/agent.json` | agent card（能力与入口） |
| GET | `/themes` | 内置主题（`system`/`dark`/`light`）与 `<data_dir>/themes/*.json` 文件名 |

业务接口：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 版本、配置文件路径、当前模型、是否已完成引导 |
| GET | `/api/config` | 配置视图：通用配置、供应商列表（Key 仅掩码）、快捷模型 |
| PUT | `/api/config` | 批量更新配置（校验后原子写入全局 `config.toml`，权限 0600） |
| POST | `/api/providers/models` | `{provider, api_key?}` → 实时拉取该供应商模型列表 |
| POST | `/api/providers/test` | `{provider, model?, api_key?}` → 测试 Key 与连通性，返回延迟与模型数量 |
| POST | `/api/switch-model` | `{provider, model, quick_model?}` → 切换默认模型，可同时写入快捷模型 |
| POST | `/api/quick-models` | 新增/更新快捷模型 |
| DELETE | `/api/quick-models/{name}` | 删除快捷模型 |
| GET | `/api/onboarding` | 引导完成状态 |
| POST | `/api/onboarding/complete` / `reset` | 完成 / 重置引导 |

错误统一为顶层 `{"code","message","field"}`（`field` 仅在字段校验失败时出现），客户端按 `code` 分支：

| HTTP | `code` 示例 | 场景 |
| --- | --- | --- |
| 400 | `invalid_query` | 查询参数非法 |
| 401 | `unauthorized` | 非回环监听缺少/错误 token |
| 403 | `forbidden_host` | Host 头不在允许列表 |
| 404 | `not_found` | 未知路径 |
| 405 | `method_not_allowed` | 路径存在但方法不支持 |
| 415 | `json_required` | 写请求非 `application/json` |
| 422 | `invalid_field` | 字段校验失败，附 `field` |
| 500 | `storage_failure` | 配置文件读写失败 |
| 502 | `upstream_error` | 上游供应商请求失败（模型列表/测试） |

API Key 永远不会以明文返回；前端只拿到 `key_set` 与 `key_masked`（前 4 位 + `****`）。
引导状态保存在 `<data_dir>/lilyco-ui-state.json`（如 `~/.local/share/zerostack/lilyco-ui-state.json`）。

## Android / Termux

- **可直接使用** `aarch64-unknown-linux-musl` 静态包（无动态库依赖）；`aarch64-unknown-linux-gnu` 依赖 glibc，在 Android 上无法运行。
- 推荐安装：`cargo binstall lzerostack --target aarch64-unknown-linux-musl`（Termux 的 rust host 是 `aarch64-linux-android`，需显式指定 target），或从 Release 下载 `lzerostack-aarch64-unknown-linux-musl.tar.gz`。
- **CA 证书**：Android/Termux 下 `rustls-platform-verifier` 读不到系统 CA，程序启动时会自动探测 Termux 的 `ca-certificates` 包（`$PREFIX/etc/tls/cert.pem` 或 `/data/data/com.termux/files/usr/etc/tls/cert.pem`）并作为信任根；如已显式设置 `SSL_CERT_FILE` 则沿用用户配置。需确保 Termux 中已安装 `pkg install ca-certificates`。
- 从源码编译：Termux 需 `pkg install rust clang cmake make`（`aws-lc-sys` / `ring` 含 C 构建步骤）。
- 已验证：`--version`、`--print-config`、`--lilyco-ui`、一次性 `-p` 对话（含流式）与 HTTPS 请求在 Android 16 / arm64 Termux 环境均正常。

## 开发

```bash
cd lilyco-ui
npm install
npm run dev      # Vite 开发服务器，/api 代理到 127.0.0.1:38765
npm run build    # i18n key 一致性校验 + 类型检查 + 构建到 dist/，随后重新编译 zerostack 即可内嵌新产物
```

前端源码结构：

```
lilyco-ui/src/
├── App.tsx                  # 布局：桌面侧栏 + 移动端底部 Tab，首次进入显示引导
├── components/ui/           # shadcn/ui 组件（button/card/input/select/tabs/dialog/...）
├── components/model-browser.tsx  # 模型列表获取、搜索、选择
├── views/onboarding.tsx     # 引导向导（@lyco-team/lilyco-ui MoonlightBeams 主视觉）
├── views/dashboard.tsx      # 概览
├── views/providers-view.tsx # 供应商与 Key、自定义网关
├── views/models-view.tsx    # 模型获取与切换、快捷模型
├── views/settings-view.tsx  # 基础设置
├── views/guide-view.tsx     # 使用引导
├── lib/i18n.tsx             # 文案字典 + 语言模式（system/zh-CN/en）
├── lib/preferences.tsx      # 主题（system/dark/light）与字号缩放
└── lib/{api,types,utils}.ts # API 客户端（解析 {code,message,field} 错误信封）与类型
```

移动端遵循 Lilyco Web UI 规范：`≥16px` 输入字号、`≥44px` 触控热区、底部 TabBar 替代横向滚动、`env(safe-area-inset-bottom)` 安全区。

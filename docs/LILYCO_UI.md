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

## 国际化（i18n）与无障碍（a11y）

### i18n
- 简体中文 / English 双语，首次按 `?lang=` → `localStorage` → `navigator.language` 顺序检测，默认中文
- 顶栏/侧栏地球按钮即时切换并在 `<html lang>` 上同步，选择持久化到 `lilyco-ui-locale`
- 也可用 URL 强制语言：`?lang=en` / `?lang=zh`（不影响已保存偏好以外的状态）
- 文案表位于 `lilyco-ui/src/lib/i18n.tsx`，中英 key 集合必须一一对应（可用 `t()` key 扫描脚本校验）

### 无障碍
- 跳转链接（Skip to main content，聚焦时显示）、`header` / `nav[aria-label]` / `main#main-content` 语义地标
- 切换页面时焦点移到 `main` 并用 `aria-live="polite"` 播报当前页面；`aria-current="page"` 标记当前导航项
- 所有按钮有可读名称（`aria-label` 或文本），图标 `aria-hidden`；表单控件均有 `label[for]` 或 `aria-label`
- 加载/保存/获取模型状态使用 `role="status"` + `aria-live`，按钮带 `aria-busy`；错误用 `role="alert"`
- 全局 `:focus-visible` 2px 焦点环；`prefers-reduced-motion: reduce` 下停用动画/过渡并隐藏装饰性月光图层，状态文字保留
- 移动端：底部 TabBar、`≥44px` 触控热区、`≥16px` 输入字号、`env(safe-area-inset-bottom)`
- 真实浏览器验收：320 / 390 / 768 / 1440 零横向溢出；无未命名按钮、无未关联标签的输入控件

## 后端 API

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

API Key 永远不会以明文返回；前端只拿到 `key_set` 与 `key_masked`（前 4 位 + `****`）。
引导状态保存在 `<data_dir>/lilyco-ui-state.json`（如 `~/.local/share/zerostack/lilyco-ui-state.json`）。

## 开发

```bash
cd lilyco-ui
npm install
npm run dev      # Vite 开发服务器，/api 代理到 127.0.0.1:38765
npm run build    # 类型检查 + 构建到 dist/，随后重新编译 zerostack 即可内嵌新产物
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
└── lib/{api,types,utils}.ts # API 客户端与类型
```

移动端遵循 Lilyco Web UI 规范：`≥16px` 输入字号、`≥44px` 触控热区、底部 TabBar 替代横向滚动、`env(safe-area-inset-bottom)` 安全区。

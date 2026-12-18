# lilyco-ui (for zerostack)

Web 配置、引导、模型获取与切换前端，由 `zerostack --lilyco-ui` 内嵌提供。

技术栈：React 19 · TypeScript · Vite 6 · Tailwind CSS v4 · shadcn/ui（Radix UI）· `@lyco-team/lilyco-ui`

```bash
npm install
npm run dev      # 开发：http://localhost:5173（/api 代理到 127.0.0.1:38765）
npm run build    # 类型检查 + 输出到 dist/，被 Rust include_dir! 内嵌
```

完整说明见 [../docs/LILYCO_UI.md](../docs/LILYCO_UI.md)。

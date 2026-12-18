When compiling zerostack:
- Never run `cargo build`
- Don't use `--release` during development
- Never run `cargo check` (instead use `cargo test`)
- Always run `cargo fmt`
- Always run `cargo install --path . --debug`
- Run `cargo test` if you want to check all unit tests

Important notes:
- Always write tests when writing new non-TUI code.
- Always update docs/ files when needed.
- If adding or editing slash commands, edit the slash commands `/` picker in the TUI.

## 工作目录
- 禁止在 `/tmp` 下工作（本机 `/tmp` 是内存 tmpfs，写满会阻塞所有 agent 工具）：临时/构建目录用 `~/.buildtmp/<项目>/` 或仓库内 `target/`，外呼工具前 `export TMPDIR=~/.buildtmp/tmp`。
- 本机磁盘紧张时，二进制/前端编译交给 GitHub Actions（`.github/workflows/lilyco-build.yml`，`gh run download` 取 `zerostack-lilyco-*` 产物）。

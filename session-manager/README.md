# Session Manager for Magpie

本地会话管理插件，包名 `magpie-session-manager`，当前版本 `0.1.0`。

## 适用平台

- macOS arm64（Apple Silicon）
- Magpie `0.1.6157` 及以上版本
- 恢复会话默认使用 Ghostty，也支持 Terminal 和 iTerm

压缩包中的 `bin/session-manager` 是 macOS arm64 原生程序。Intel Mac 需要从 `native/` 重新编译。

## 安装

1. 解压 `magpie-session-manager-0.1.0-macos-arm64.zip`。
2. 将解压出的 `magpie-session-manager` 文件夹放到固定位置，例如 `~/Applications/magpie-session-manager`。
3. 在 Magpie 中打开“插件”页面，添加本地插件文件夹并选择该目录；也可以在终端运行：

   ```sh
   magpie plugin add "$HOME/Applications/magpie-session-manager"
   ```

4. 启用 Session Manager，然后打开“会话管理”标签页。

本地文件夹插件会直接读取该目录，安装后请保留文件夹位置，不要移动或删除。

## 数据与设置

- 会话历史只在当前电脑读取，不上传内容，不调用 AI API。
- 插件设置、显示标题和本地 Agent 归属映射保存在 `~/Library/Application Support/Magpie Session Manager/`。
- 独立会话文件通过 `/usr/bin/trash` 移入废纸篓。
- 删除 ZCode 会话前请完全退出 ZCode。插件先将整库备份目录 `ZCode Session Backup …` 移入废纸篓，成功后再从数据库删除所选会话及其子会话。备份包含其他会话，无法从废纸篓直接恢复单条记录。
- 压缩包不包含任何用户会话、偏好设置或本机路径。

## 上下文指令折叠

上下文内容只从本地原始记录读取，不修改会话文件，界面默认折叠，点击后展开：

- **Claude Code** 从当前会话的 `prompt_snapshot.systemPrompt` 和系统角色的 `api-request-blob` 读取指令快照与系统消息。按首次出现顺序在正文前展示，相同正文只显示一次。
- **Codex** 分别展示会话头部的 `base_instructions`、对话中的 `AGENTS.md instructions` 和环境上下文。
- **Pi**：读取当前会话分支中 `role=system` 消息的 `sections`，包括项目指令、规则及其他实际写入的上下文字段，在第一条真实提问前显示。
- **Qoder / Qoder CN**：把 `isCompactSummary` 的压缩续接文本合并为一个“会话压缩摘要”折叠块。
- **ZCode** 单独展示首次记录的 `contextSnapshot.envInfo` 和会话中的运行时提醒，跳过标有 `ignored=true` 的文本。环境快照仅反映当时的运行环境。

## 重新编译

源码位于 `native/`。在固定版本的 Magpie 源码目录旁运行：

```sh
./native/build.sh /path/to/magpie-761a2fdc
```

构建会更新 `bin/session-manager`，并生成 `page/icons/` 中的精简图标清单。

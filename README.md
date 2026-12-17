# Magpie 插件

在这里维护的 [Magpie](https://usemagpie.ai) 插件，**一个插件一个目录**。

| 目录 | 说明 |
| --- | --- |
| [`session-manager/`](./session-manager) | **Session Manager（会话管理）**：读取本机所有受支持 Agent 的本地历史会话，支持搜索、按时间 / 按项目分组、完整对话详情、恢复会话、重命名、移到废纸篓与 Markdown / JSON 导出。纯本地处理，不上传内容，不调用 AI API。 |

## 安装 Session Manager

1. 从 [Releases](../../releases) 下载 `magpie-session-manager-0.1.0-macos-arm64.zip` 并解压。
2. 把解压出的 `magpie-session-manager` 文件夹放到固定位置，例如 `~/Applications/magpie-session-manager`。
3. 在 Magpie 的“插件”页面添加本地插件文件夹，或运行：

   ```sh
   magpie plugin add "$HOME/Applications/magpie-session-manager"
   ```

4. 启用后打开“会话管理”标签页。

要求 macOS arm64 与 Magpie 0.1.6157 及以上。更多说明见 [`session-manager/README.md`](./session-manager/README.md)。

## 截图

![Session Manager 浅色](./session-manager/docs/screenshot-light.png)

![Session Manager 深色](./session-manager/docs/screenshot-dark.png)

## 目录约定

每个插件目录都是一份完整、可直接载入的 Magpie 插件：`package.json` 在目录根部，`host.hooks.mjs` 为宿主钩子，`page/` 为插件页面，`native/` 为重新编译用的 Go 源码。

本仓库只包含插件源码与文档，不包含任何用户会话、偏好设置或本机路径。

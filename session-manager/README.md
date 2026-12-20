# Session Manager for Magpie

会话管理插件，包名 `magpie-session-manager`，当前源码版本 `0.3.2`。

## 适用平台

- macOS arm64 / amd64（Apple Silicon / Intel）
- Linux arm64 / amd64，包括 Docker 版 Magpie
- Magpie `0.1.6157` 及以上版本
- 恢复会话默认使用 Ghostty，也支持 Terminal 和 iTerm

插件自动选择 `bin/session-manager-<系统>-<架构>`。源码构建方式见文末。

## 仅看对话

打开会话后，在顶部导出按钮旁开启 **仅看对话**。界面只显示用户和助手的文字，隐藏系统提示词、上下文、思考、工具调用及结果。关掉开关可恢复完整时间线，原始记录不变。

本机通过插件偏好设置记住选择，远程浏览器单独保存。详情中的匹配跳转只定位可见文字。**Markdown、JSON 和批量 ZIP 仍按完整会话导出**，分享前请检查敏感信息。

### 搜索范围

搜索框左侧默认选择「标题」，只匹配列表显示的会话名称，包括重命名后的标题。切换到「对话内容」可查找用户和助手的正文，排除系统提示和工具记录。「全部」沿用综合搜索，包含标题、目录、会话 ID 和完整记录。切换范围时保留关键词，按 Enter 或 Shift + Enter 前后跳转。

## 安装

可通过 Magpie 的 GitHub 插件入口安装，也可运行 `magpie plugin add github:lemonevo/magpie-plugins`。安装需要访问 GitHub Releases 获取平台读取器。已经安装本地版时请先停用旧版，以免两个实例占用同一个端口。

手动安装步骤如下。

1. 解压插件包，或从源码构建对应平台的原生程序。
2. 将解压出的 `magpie-session-manager` 文件夹放到固定位置，例如 `~/Applications/magpie-session-manager`。
3. 在 Magpie 中打开“插件”页面，添加本地插件文件夹并选择该目录；也可以在终端运行：

   ```sh
   magpie plugin add "$HOME/Applications/magpie-session-manager"
   ```

4. 启用 Session Manager，然后打开“会话管理”标签页。

本地文件夹插件会直接读取该目录，安装后请保留文件夹位置，不要移动或删除。

## 拖移多选

在会话列表中上下拖移即可批量选择当前页可导出或可移入废纸篓的会话。macOS 开启系统的三指拖移后也可以用三指操作。从已选行开始拖可取消选择，在列表边缘停留可自动滚动。支持 ⌘ 或 Ctrl 点选、Shift 连选，按 Esc 或点“完成”退出。拖移不会自动删除会话。

按 ⌘A（Windows / Linux 使用 Ctrl+A）选择当前服务器、用户、Agent 和搜索条件匹配的所有可操作会话，包含其他分页。输入框保留原生全选。点击“导出”选择 Markdown 或 JSON，每条会话保存为独立文件并打包为 ZIP。本机 macOS 管理页保存到“下载”，浏览器访问时通过浏览器下载。部分会话读取失败时，压缩包会包含 `export-errors.txt`。包含受保护的会话时，批量删除不可用。

服务器菜单优先显示已知账号，展开后按需查询系统用户，查询结果在当前页面缓存一分钟。

## 服务器与用户切换

会话列表标题栏默认显示安装 Magpie 的服务器及其当前运行用户，例如“本机 · 当前用户”。点击来源菜单即可按服务器分组选择用户，每次切换都会重新读取该账户的会话。搜索、分组和详情均以当前所选账户为范围。

点击服务器名称可查看该服务器全部可访问用户的会话，点击右侧箭头只折叠或展开账号，点击用户名切换至单个账号。合并列表和详情会标注用户名。搜索、分页和全选覆盖合并结果，导出文件名带账号。部分用户不可访问时会显示提示，账号原有的只读限制继续生效。

本机 macOS 仅列出当前账号和符合 UID、家目录条件的普通用户，排除系统服务账号。相同 SSH 地址与端口下的用户共用一个可折叠分组。添加或编辑 SSH 连接时填写服务器别名，连接成功后同组账号自动更新。切换时优先使用目标账号自己的登录配置。

### 访问与权限

打开“本机免密进入”并保存，当前 Magpie 或本机浏览器即可自动解锁。默认关闭。一次只信任一个配置，新的信任会替换旧的。设备凭据保存在 Magpie 插件选项或本机浏览器存储中，任何能使用该配置的人都能管理会话。远程浏览端口仍需密码。取消开关并保存可停用免密。

打开会话管理右上角的“设置 → 访问与权限”。默认只在本机提供服务。首次使用多用户、SSH 或远程浏览器访问时，先设置非空访问密码，保存后重新解锁。单个字符也可以，开放远程访问时建议使用长随机密码。密码以加盐哈希保存在插件数据目录下的 `service-config.json`。点击“修改访问密码”，输入并确认新密码，再点“保存设置”。旧密码和当前所有登录都会失效。由环境变量指定的密码需在部署环境中修改。移除密码前，请关闭多用户和远程访问、撤销插件的系统授权并移除 SSH 服务器。

### 本机其他用户

- macOS：点击“申请管理员权限”，在系统弹窗确认，再开启“读取本机其他用户”并保存。插件不接收系统密码。点击“检查权限”可重新检测。
- 授权后，系统会安装 root 所有的 `/Library/PrivilegedHelperTools/com.magpie.session-manager.<UID>` 和专用规则 `/etc/sudoers.d/magpie-session-manager-<UID>`。该规则让当前系统账户下的进程无需再次输入系统密码即可执行读取器的 `--check-root` 和 `--as USER`，包括读取 root 会话。请仅在可信设备上开启。
- 关闭多用户开关并保存可停止插件跨用户读取。随后点击“撤销授权”并确认系统弹窗，可停用该插件创建的 sudo 规则。读取器和停用的规则文件会保留，其他来源的 sudo 权限不受影响。
- Linux：管理员可将对应架构的读取器安装在 root 所有、普通用户不可写且目标用户可执行的目录，例如 `/usr/local/bin/magpie-session-manager`。为运行服务的账户授权通过免密 sudo 以 root 执行此读取器的 `--check-root` 和 `--as USER`。自定义路径可通过 `SESSION_MANAGER_ACCOUNT_HELPER` 指定。以 root 运行服务时请在首次启动前配置密码文件。

开启后，在会话列表标题栏选择具有有效家目录的系统用户。读取器以目标用户的身份加载其家目录和 Agent 配置，每个用户有独立的进程和缓存。仍受操作系统的文件访问限制。

### 其他服务器（SSH）

配置访问密码后，可以从来源菜单或右上角设置中的“服务器管理”添加服务器。设置中也可移除已添加的服务器。

1. 选择“密钥 / Agent”或“手动输入密码”。密钥模式留空时优先传入已存在的 `~/.ssh/id_ed25519`，仍支持 SSH Agent 与 OpenSSH 配置。可指定绝对路径或以 `~/` 开头的路径。后者使用服务器账号密码直连 SSH 主机，需要服务器允许该账号使用密码认证。请填写实际主机名或 IP 地址，密码模式不解析 SSH 配置别名和跳板机。首次连接时，可填写通过独立渠道核实的 `SHA256:` 主机指纹，插件会校验并保存匹配的主机公钥。未填时使用 SSH 的 `known_hosts`。
2. 输入服务器地址、SSH 用户名和端口（默认 22）。可以直接使用 root，或使用具有免密 sudo 授权的管理员账户。
3. 留空读取器路径时，插件优先使用 `/usr/local/bin/magpie-session-manager-v032-search`，普通账号也可使用原有系统读取器。若缺少读取器，普通用户会通过 SSH 将对应平台的读取器安装到 `~/.local/share/magpie-session-manager/bin/reader-v032-search`，无需 sudo，仅显示登录账号。root 登录时会安装到系统目录。跨用户读取请使用管理员安装的系统读取器和相应的 root 或免密 sudo 授权。自定义绝对路径需要预先安装读取器。
4. 连接成功后，从用户列表选择目标服务器的任意可访问用户，包括 root。读取器以该用户身份运行，其 Agent 数据留在目标服务器，列表及会话内容经 SSH 返回当前 Session Manager 页面。

SSH 登录密码与插件访问密码分别使用。默认只保留 SSH 连接，断线或重启后可从来源菜单重新连接。选择“手动输入密码”并勾选“记住密码”后，插件使用访问密码保护随机密钥，并用 AES-256-GCM 加密 SSH 密码。解锁会话管理后，访问该服务器时会自动重连。请使用强访问密码，避免本地配置泄露后 SSH 密码被猜出。通过界面修改访问密码会同步更新密钥保护。直接更换环境变量密码时，请先忘记已保存的密码并在更换后重新保存。编辑服务器时可点击“忘记已保存的密码”，当前连接不受影响。切回密钥登录并连接成功或移除服务器也会清除该保存项。在“服务器管理”中点击服务器右侧的编辑按钮可切换登录方式或重新认证。密码登录不会自动提供 sudo 密码，跨用户读取仍需 root 或相应免密授权。系统用户枚举、会话搜索、详情和导出都在对应服务器完成。可复制 ID、恢复命令和导出 Markdown / JSON。

会话目录可以是软链接。链接目录下的会话文件必须属于读取器运行账号，且只有一个硬链接。文件本身不能是软链接。删除前会复核目录目标、文件身份、大小和修改时间，检测到变化时停止操作。

在本机管理页中，可单条或批量将远程独立会话文件移到对应账号的废纸篓。确认框会显示目标用户和服务器。Linux SSH 账号优先使用 `trash`（trash-cli），macOS 使用系统 trash。只有 Linux SSH 账号找不到 `trash` 时，才会出现红色永久删除确认框，列出账号和数量。明确点击「永久删除」后使用 `/bin/rm` 删除独立会话文件，无法通过废纸篓恢复。成功时绿色表示移入废纸篓，红色表示永久删除。已有 trash 执行失败时只报错。数据库会话、分支及共享文件等不支持此操作。原自动安装的用户读取器和 root 默认读取器会在本机切换到该服务器时尝试安装新版，旧文件保留。使用管理员维护的旧版或自定义路径时，请更新服务器读取器并在设置里编辑连接、重新连接。

### 独立浏览器与远程访问

默认监听 `127.0.0.1:48237`，仅在安装插件的服务器上访问。Magpie 的 Web 页面也可以通过插件服务代理显示该页面。

在“设置 → 访问与权限 → 网络设置”开启“远程浏览器访问”。可修改监听 IP 和端口，保存后立即生效。默认的 `0.0.0.0:48238` 表示监听所有 IPv4 网卡。其他设备用 `http://服务器IP:48238/` 访问。远程端口只允许浏览、搜索和导出已配置来源的会话，不能修改配置或会话。所有持有访问密码的人都可查看已启用来源的会话，包括已授权的其他用户。

HTTP 会明文传输密码和会话。建议在界面填写服务端已有的 HTTPS 证书和私钥绝对路径，使用 `https://服务器域名:48238/`，并用防火墙限制访问范围。直接使用环境变量将主服务绑定到非回环地址时，主服务只提供浏览功能，管理请保留默认回环监听并通过界面单独开启远程端口。

独立运行读取器也可启动同一 Web 页面：

```sh
./bin/session-manager-linux-amd64 ./page
```

使用自定义监听端口时，以该端口直接访问浏览器。Magpie 内的插件服务代理使用默认端口 48237。

## Docker 版 Magpie

将本插件目录挂载到现有 Magpie 容器中，并在容器内安装插件即可读取容器中当前 Magpie 账户的 AI 会话。构建并包含 Linux 对应架构的读取器，保留 Magpie 的 `/config` 数据卷及 `HOME`、`XDG_*` 环境变量。

使用已有 Magpie Compose 文件时，可向 `magpie` 服务增加以下配置（同时保留原有配置）：

```yaml
# 仅在需要独立浏览器访问时映射此端口
ports:
  - "127.0.0.1:48238:48238"
volumes:
  - /path/to/session-manager:/opt/magpie-session-manager:ro
```

重建容器后运行：

```sh
docker compose exec magpie magpie plugin add /opt/magpie-session-manager
```

打开 Magpie Web 的“会话管理”页面即可设置密码和远程端口。仅通过 Magpie Web 访问时无需映射插件端口。独立浏览时在插件内开启 `0.0.0.0:48238`，上例将端口映射到宿主机的 `127.0.0.1:48238`。局域网直连请将绑定地址改为宿主机的局域网 IP，并配置防火墙及 HTTPS。容器端口映射和文件挂载需在 Compose 中完成。

### 持久化 SSH 客户端

GitHub 插件安装包包含读取器，不会给容器安装系统软件。使用密钥、Agent 或主机指纹校验时需要 OpenSSH 客户端。不要只在运行中的容器安装，重建会丢失。以下方案与上面的目录挂载二选一。

在本目录先执行文末的四平台构建，再用 Dockerfile 基于 Debian 版 Magpie 构建镜像。镜像内置插件和 OpenSSH 客户端，保持原镜像的运行用户和入口。

```sh
docker build --build-arg MAGPIE_IMAGE='<现有 Magpie 镜像的 tag@sha256:digest>' \
  -t magpie-with-session-manager:local .
```

在 Compose 的 magpie 服务中设置 `image: magpie-with-session-manager:local` 和 `pull_policy: never`，保留原有 /config 数据卷。不要再挂载同名目录覆盖镜像中的插件。

```sh
docker compose up -d --no-deps --force-recreate magpie
docker compose exec magpie ssh -V
docker compose exec magpie magpie plugin add /opt/magpie-session-manager
docker compose exec magpie magpie plugin list
```

安装命令只需执行一次，已有 GitHub 版时请避免重复启用。升级基础镜像或插件后重新构建。若需从容器连接 SSH，请挂载或配置容器运行账户可读取的 SSH 密钥和 `known_hosts`。宿主机有多个用户时，也可以在页面内通过 SSH 添加宿主机来读取其用户会话。

## 服务配置

以下环境变量适用于自动部署。外部指定的密码、强制开启的多用户设置或外部监听地址会锁定对应界面选项。密码文件请设为仅运行用户可读。

| 环境变量 | 用途 |
| --- | --- |
| `SESSION_MANAGER_LISTEN` | 监听地址，默认 `127.0.0.1:48237` |
| `SESSION_MANAGER_PASSWORD_FILE` | 访问密码文件 |
| `SESSION_MANAGER_PASSWORD` | 直接设置访问密码 |
| `SESSION_MANAGER_ENABLE_USERS` | 值为 `1` 时开启本机多用户读取 |
| `SESSION_MANAGER_ACCOUNT_HELPER` | 可由其他系统用户执行的读取器绝对路径 |
| `SESSION_MANAGER_STATE_DIR` | 插件数据目录的绝对路径 |
| `SESSION_MANAGER_TLS_CERT` / `SESSION_MANAGER_TLS_KEY` | 可选 TLS 证书及私钥 |

## 数据与设置

- 由所选服务器直接读取历史，不调用 AI API。远程服务器的记录仅经 SSH 传给当前服务，浏览器通过插件 Web 服务读取。
- macOS 插件设置、显示标题和本地 Agent 归属映射默认保存在 `~/Library/Application Support/Magpie Session Manager/`。Linux 使用 `$XDG_STATE_HOME/magpie-session-manager`，未设置时为 `~/.local/state/magpie-session-manager/`。SSH 服务器列表同样保存在此目录的 `servers.json`。
- 默认 macOS 本机保留恢复、重命名、打开目录和废纸篓功能。Linux 本机会话、独立端口远程访问和本机其他系统用户的会话采用只读操作，导出下载至访问者浏览器。
- 本机 macOS 独立会话文件通过 `/usr/bin/trash` 移入废纸篓。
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

源码位于 `native/`，使用 Magpie 的固定提交 `761a2fdc2843483d3229d1b14cd17a60e8ffdb10` 构建。在该 Magpie 源码目录准备好后运行：

```sh
./native/build.sh /path/to/magpie-761a2fdc
```

同时构建 macOS 和 Linux 的 arm64、amd64 四种读取器（包含 SSH 自动安装所需的文件）：

```sh
./native/build.sh /path/to/magpie-761a2fdc --all
```

仅构建 Linux amd64 读取器：

```sh
GOOS=linux GOARCH=amd64 ./native/build.sh /path/to/magpie-761a2fdc --binary-only
```

构建会生成 `bin/session-manager-<系统>-<架构>`，本机架构同时更新兼容入口 `bin/session-manager`。完整构建也会更新 `page/icons/` 图标清单。

## 精简发布包

完成四平台构建后，在插件目录执行以下命令。输出目录必须尚不存在，第二个参数默认使用构建机平台。

```sh
./native/package.sh /path/to/magpie-session-manager darwin-arm64
```

发布包包含运行文件和许可证。本机入口使用相对符号链接，另外三种平台的读取器以 gzip 保存。首次安装远端读取器时按需流式解压并校验 SHA-256。请按运行 Magpie 的系统和架构选择安装包。直接从源码运行时仍支持未压缩的读取器。

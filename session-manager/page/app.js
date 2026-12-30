const $ = id => document.getElementById(id);

// The launcher first loads Magpie's bridge, then hands the frame to this
// local helper. Speaking the same tiny theme handshake keeps the page in the
// host's current appearance: chosen accent, font, light/dark mode and wall.
const connectMagpieTheme = (() => {
  const root = document.documentElement;
  const safeKey = /^[a-z0-9-]+$/i;
  const safeValue = value => typeof value === "string" && value.length > 0 && value.length <= 512
    && !/[;{}<>\\]|url\s*\(|expression\s*\(/i.test(value);
  const paintTheme = theme => {
    if (!theme || typeof theme !== "object") return;
    const tokens = theme.tokens && typeof theme.tokens === "object" ? theme.tokens : {};
    root.dataset.theme = theme.dark ? "dark" : "light";
    root.style.colorScheme = theme.dark ? "dark" : "light only";
    root.toggleAttribute("data-magpie-wall", !!theme.wall);
    for (const [key, value] of Object.entries(tokens)) {
      if (safeKey.test(key) && safeValue(value)) root.style.setProperty("--magpie-" + key, value);
    }
    root.dataset.magpieHost = "connected";
  };
  if (window.parent && window.parent !== window) {
    const requestId = 1;
    window.addEventListener("message", event => {
      if (event.source !== window.parent) return;
      const message = event.data;
      if (!message || message.magpie !== 1) return;
      if (message.event === "theme") {
        paintTheme(message.data);
      } else if (message.id === requestId && message.result) {
        paintTheme(message.result);
      }
    });
    try {
      window.parent.postMessage({ magpie: 1, id: requestId, method: "hello" }, "*");
    } catch {
      // A direct browser preview has no host; the stylesheet's fallback
      // light and dark tokens still apply.
    }
  }
  return paintTheme;
})();

const words = {
  title: ["Session Manager", "会话管理"],
  terminal: ["Terminal", "终端"],
  language: ["Language", "语言"],
  summary: ["{sessions} sessions · {agents} agents", "{sessions} 条会话 · {agents} 个 Agent"],
  search: ["Search", "搜索"],
  previousMatch: ["Previous match", "上一个匹配"],
  nextMatch: ["Next match", "下一个匹配"],
  settings: ["Settings", "设置"],
  autoHint: ["Check every 5 seconds while visible and when returning", "页面可见时每 5 秒检查一次，返回时立即检查"],
  terminalHint: ["Used when resuming a session", "恢复会话时使用的终端"],
  refresh: ["Refresh", "刷新"],
  auto: ["Auto refresh", "自动刷新"],
  bulk: ["Trash", "移到废纸篓"],
  exportShort: ["Export", "导出"],
  exportBatch: ["Export selected sessions", "批量导出会话"],
  exportHint: ["{count} of {total} selected sessions have transcripts. Each will be saved as a separate file in a ZIP archive.", "已选 {total} 个会话，其中 {count} 个有对话记录。每个会话保存为独立文件，合并为一个 ZIP 压缩包。"],
  exporting: ["Creating ZIP archive…", "正在打包会话…"],
  exportPartial: ["Exported {count}, failed {failed}. See export-errors.txt", "已导出 {count} 个，失败 {failed} 个，详见包内 export-errors.txt"],
  mixedTrash: ["Deselect protected sessions to move the rest to Trash", "请先取消选择受保护的会话，再移到废纸篓"],
  selectedCount: ["{count} selected", "已选 {count} 项"],
  dragHint: ["Drag across sessions to select · Shift-click for a range", "拖移多选 · 按住 Shift 点击可连续选择"],
  sweepHint: ["Drag from a checked session to deselect · Esc to finish", "从已选会话开始拖移可取消选择 · Esc 退出多选"],
  allUsers: ["All users", "全部用户"],
  toggleUsers: ["Expand or collapse users", "展开或折叠用户"],
  unavailableUsers: ["Unavailable accounts", "以下账号暂时不可用"],
  donePicking: ["Done", "完成"],
  advancedSSH: ["Advanced options", "高级选项"],
  batchManage: ["Drag to select · Shift for a range", "拖移多选 · Shift 连选 · ⌘ 点选"],
  finishBatch: ["Finish batch selection", "结束批量管理"],
  previous: ["Previous page", "上一页"],
  next: ["Next page", "下一页"],
  all: ["All agents", "全部 Agent"],
  agentMenu: ["Choose an agent", "选择 Agent"],
  noSessions: ["No sessions", "无会话"],
  group: ["By project", "按项目"],
  time: ["By time", "按时间"],
  placeholder: ["Search titles, paths, IDs and conversations", "搜索标题、目录、会话 ID 和完整对话"],
  loading: ["Loading…", "正在读取…"],
  empty: ["No matching sessions", "没有匹配的会话"],
  withSessions: ["With sessions", "有会话"],
  mainstream: ["Mainstream agents", "主流 Agent"],
  showEmptyAgents: ["Show agents without sessions ({count})", "显示其他无会话 Agent ({count})"],
  hideEmptyAgents: ["Hide agents without sessions", "收起无会话 Agent"],
  emptyHint: ["Try another agent or change the search phrase.", "尝试切换 Agent 或修改搜索内容。"],
  conversations: ["Conversations", "会话列表"],
  sessionCount: ["{count} sessions", "{count} 个会话"],
  localOnly: ["Session access uses the selected server and account", "会话来自所选服务器及用户"],
  server: ["Server", "服务器"],
  account: ["User", "用户"],
  source: ["Session source", "会话来源"],
  localShort: ["Local", "本机"],
  serverManagement: ["Servers", "服务器管理"],
  serverSetupHint: ["Set an access password in Access & permissions to add SSH servers.", "在「访问与权限」中设置访问密码后，即可添加 SSH 服务器。"],
  accessSettings: ["Access & permissions", "访问与权限"],
  passwordSet: ["Password configured", "已设置访问密码"],
  passwordUnset: ["No access password", "尚未设置访问密码"],
  changePassword: ["Change access password", "修改访问密码"],
  repeatPassword: ["Confirm new password", "确认新访问密码"],
  passwordMismatch: ["The passwords do not match.", "两次输入的访问密码不一致。"],
  passwordChangeHint: ["Saving will sign out all sessions. Unlock with your new password.", "保存后所有登录都会失效，请使用新密码重新解锁。"],
  newPassword: ["New access password", "新访问密码"],
  passwordPlaceholder: ["Enter an access password", "请输入访问密码，1 个字符也可以"],
  trustDevice: ["Skip password on this device", "本机免密进入"],
  trustHint: ["Only enable on a private device. Anyone using this profile can manage sessions. The remote port still requires a password.", "仅在私人设备上开启。使用此配置的人可直接管理会话，远程访问端口仍需密码。"],
  alias: ["Server alias (optional)", "服务器别名（可选）"],
  clearPassword: ["Remove access password", "移除访问密码"],
  passwordRequired: ["Set an access password before enabling multi-user or remote access.", "开启多用户或远程访问前，请先设置访问密码。"],
  multiUserAccess: ["Read other local users", "读取本机其他用户"],
  rootGranted: ["Administrator access available", "管理员权限已授权"],
  rootNeeded: ["Administrator authorization required", "需要管理员授权"],
  authorizeRoot: ["Authorize", "申请管理员权限"],
  revokeRoot: ["Revoke authorization", "撤销授权"],
  revokeHint: ["Turn off local user access and save before revoking.", "请先关闭本机多用户读取并保存，再撤销授权。"],
  removePasswordHint: ["Disable sharing, revoke the plugin’s sudo rule and remove SSH servers first.", "移除密码前，请先关闭多用户和远程访问、撤销插件授权并移除 SSH 服务器。"],
  authorizeHint: ["Save the password first. macOS installs a dedicated reader and a sudo rule that remains after switching this feature off.", "先保存访问密码，再申请系统授权。macOS 将安装专用读取器和免密 sudo 规则，关闭开关后系统授权仍保留。"],
  linuxRootHint: ["Run the service as root or grant the displayed reader passwordless sudo access to --check-root and --as USER.", "请以 root 运行服务，或在系统中授权下方读取器免密 sudo 执行 --check-root 和 --as USER。"],
  checkRoot: ["Check authorization", "检查权限"],
  remoteNetwork: ["Network", "网络设置"],
  remoteAccess: ["Remote browser access", "远程浏览器访问"],
  remoteHost: ["Listen IP", "监听地址"],
  remotePort: ["Port", "监听端口"],
  remoteActive: ["Listening", "已开启"],
  remoteInactive: ["Off", "未开启"],
  remoteBindHint: ["0.0.0.0 listens on all interfaces. Connect using the server IP and port. Without HTTPS passwords and sessions travel in plaintext.", "0.0.0.0 监听所有网卡。请用服务器 IP 和端口访问。未配置 HTTPS 时，密码和会话会以明文传输。"],
  tlsSettings: ["HTTPS certificate (optional)", "HTTPS 证书（可选）"],
  tlsCert: ["Certificate path", "证书路径"],
  tlsKey: ["Private key path", "私钥路径"],
  environmentManaged: ["Managed by the server environment", "由服务端环境变量配置"],
  accessLocalOnly: ["Change access settings from the local Magpie page.", "请在本机 Magpie 页面修改访问配置。"],
  saveSettings: ["Save settings", "保存设置"],
  settingsSaved: ["Settings saved", "设置已保存"],
  readOnly: ["Read-only", "只读"],
  localServer: ["Local server", "本机服务器"],
  currentAccount: ["Current user", "当前用户"],
  addServer: ["Add server", "添加服务器"],
  removeServer: ["Remove server", "移除服务器"],
  removeServerConfirm: ["Remove {server} from Session Manager?", "从会话管理中移除 {server}？"],
  sshHost: ["SSH address", "SSH 地址"],
  sshUser: ["SSH username", "SSH 用户名"],
  sshPort: ["SSH port", "SSH 端口"],
  sshBinary: ["Remote reader path", "远程读取器路径"],
  sshAuth: ["Sign-in method", "登录方式"],
  sshPassword: ["SSH login password", "SSH 登录密码"],
  sshKeyMode: ["Key / Agent", "密钥 / Agent"],
  sshPasswordMode: ["Password", "手动输入密码"],
  sshRemember: ["Remember password", "记住密码"],
  sshForget: ["Forget saved password", "忘记已保存的密码"],
  sshForgotten: ["Saved password forgotten. The current connection is still active.", "已忘记保存的密码，当前连接不受影响。"],
  sshSavedPassword: ["Leave blank to reuse the saved password", "留空使用已保存的密码"],
  sshPasswordHint: ["Re-enter the server password after disconnecting or restarting.", "断线或重启后需重新输入服务器密码。"],
  sshRememberHint: ["Encrypted using the plugin access password. Use a strong access password.", "用插件访问密码加密保存，重连时自动使用。建议设置较强的访问密码。"],
  readerOld: ["Read-only reader. Update the remote reader and reconnect in server settings.", "当前读取器只支持查看。请更新远程读取器，然后在服务器管理中重新连接。"],
  sshPrivate: ["User reader installed. Only the SSH login account is available.", "使用用户目录中的读取器，仅可管理当前 SSH 账号。"],
  sshReconnect: ["Reconnect", "重新连接"],
  sshOffline: ["Reconnect from the local Magpie page.", "请在本机 Magpie 中重新连接。"],
  sshEdit: ["Edit SSH connection", "编辑 SSH 连接"],
  sshHostCheck: ["Verify the server’s fingerprint independently before entering it below.", "请通过可信渠道核实服务器的 SHA256 主机指纹后再填写。"],
  sshIdentity: ["SSH private key path (optional)", "SSH 私钥路径（可选）"],
  sshFingerprint: ["Verified host fingerprint (optional)", "已核实的主机指纹（可选）"],
  sshConnect: ["Connect", "连接"],
  sshDenied: ["SSH authentication failed. Check the username, password or key and whether the server accepts this login method. The plugin password only unlocks Session Manager.", "SSH 认证失败。请检查用户名、密码或密钥，并确认服务器允许该账号使用所选方式登录。插件访问密码仅用于解锁会话管理。"],
  accessPassword: ["Access password", "访问密码"],
  unlock: ["Unlock Session Manager", "解锁会话管理"],
  signIn: ["Unlock", "解锁"],
  invalidPassword: ["Invalid password", "密码错误"],
  sshHelp: ["Verify the host fingerprint for new servers. Without a system reader, a regular account installs its own reader in its home directory.", "首次连接请核实主机指纹。没有系统读取器时，普通账号会自动安装到自己的家目录，无需 sudo。"],
  selectTitle: ["Choose a session", "选择一个会话"],
  select: ["Select a session to read its full conversation.", "选择左侧会话以查看完整聊天记录。"],
  unknown: ["Unknown project", "未知项目"],
  unavailable: ["Unavailable", "不可用"],
  detected: ["Detected", "已检测到"],
  undetected: ["Not detected", "未检测到"],
  readingOff: ["History access off", "历史读取已关闭"],
  unsupported: ["No history reader", "无历史读取器"],
  resume: ["Resume", "恢复"],
  resumeUnavailable: ["This session has no available resume command", "此会话没有可用的恢复命令"],
  copyCommand: ["Copy command", "复制恢复命令"],
  copyId: ["Copy ID", "复制 ID"],
  reveal: ["Open folder", "打开目录"],
  revealUnavailable: ["The source folder is unavailable", "无法打开来源目录"],
  trash: ["Move to Trash", "移到废纸篓"],
  trashUnavailable: ["This session cannot be moved safely", "此会话无法安全移入废纸篓"],
  clearProject: ["Clear", "清空"],
  clearProjectTitle: ["Clear project: {project}", "清空项目：{project}"],
  clearProjectHint: ["Move {count} deletable session(s) to the Trash; protected records stay", "将 {count} 条可删除会话移到废纸篓；受保护记录会保留"],
  clearProjectProtected: ["No session in this project can be moved to the Trash safely", "该项目没有可安全移到废纸篓的独立会话"],
  selectAll: ["Select all", "全选"],
  unselectAll: ["Deselect all", "取消全选"],
  selectProject: ["Select {count} deletable session(s) in this project", "选择该项目中 {count} 条可删除会话"],
  unselectProject: ["Deselect {count} session(s) in this project", "取消选择该项目中的 {count} 条会话"],
  clearProjectConfirm: ["Move {count} deletable session(s) in project “{project}” to the macOS Trash? You can restore them later from Trash.", "将项目“{project}”中的 {count} 条可删除会话移到 macOS 废纸篓？之后可从废纸篓恢复。"],
  clearProjectKeep: [" {count} protected session(s) in this project will be kept.", "该项目中另有 {count} 条受保护的会话将保留。"],
  clearProjectSuccess: ["Moved {count} session(s) from {project} to the Trash", "已将项目 {project} 中的 {count} 条会话移到废纸篓"],
  rename: ["Rename session", "重命名会话"],
  renameUnavailable: ["This session cannot be renamed", "此会话无法重命名"],
  name: ["Session title", "会话标题"],
  deleteSessions: ["Delete {count} selected session(s)?", "删除选中的 {count} 条会话？"],
  deleteProjectSessions: ["Delete {count} session(s) in “{project}”?", "删除项目“{project}”中的 {count} 条会话？"],
  zcodeBackup: ["A full ZCode database backup goes to the Trash before selected ZCode sessions and their child sessions are deleted. Individual sessions cannot be restored directly from Trash.", "插件会先将 ZCode 整库备份移入废纸篓，再删除所选 ZCode 会话及其子会话。无法从废纸篓直接恢复单条会话。"],
  otherFiles: [" Other session files go to the Trash.", "其他会话文件会移入废纸篓。"],
  zcodeDeleted: ["Sessions deleted. ZCode database backup saved in Trash.", "已删除会话，ZCode 整库备份已移入废纸篓。"],
  deleteAction: ["Delete", "删除"],
  confirmTrashCount: ["Move {count} selected session(s) to the macOS Trash? You can restore them later from Trash.", "将所选的 {count} 个会话移到 macOS 废纸篓？之后可从废纸篓恢复。"],
  permanentConfirm: ["Permanently delete {count} session(s)?", "永久删除 {count} 个会话？"],
  permanentAction: ["Delete permanently", "永久删除"],
  permanentWarning: ["{users} has no trash command. {count} session(s) will be deleted with rm and cannot be restored from Trash.", "{users} 没有 trash 命令。将使用 rm 永久删除 {count} 个会话，无法从废纸篓恢复。"],
  permanentDone: ["Permanently deleted {count} session(s)", "已永久删除 {count} 个会话"],
  trashSuccess: ["Moved {count} session(s) to the Trash", "已将 {count} 个会话移到废纸篓"],
  done: ["Done", "已完成"],
  createdOn: ["Created {time}", "创建于 {time}"],
  cwd: ["Working directory", "工作目录"],
  bookmark: ["Select for deletion", "选择以删除"],
  messagesEmpty: ["No conversation messages found.", "未找到对话消息。"],
  messagesEmptyHint: ["This session has no stored messages.", "此会话没有可显示的消息。"],
  noTranscript: ["This session has no available transcript reader.", "此会话没有可用的记录读取器。"],
  noTranscriptHint: ["Magpie has no transcript reader for this session format.", "当前 Magpie 版本没有此会话格式的转录读取器。"],
  loadFailed: ["Could not load this conversation", "无法加载此会话"],
  retry: ["Try again", "重试"],
  cancel: ["Cancel", "取消"],
  accept: ["Continue", "继续"],
  more: ["Show more messages", "显示更多消息"],
  loadedMore: ["Showing {shown} messages", "已显示 {shown} 条消息"],
  searchMatchLocated: ["Match {current} of {total}", "第 {current} / {total} 个匹配"],
  exportJson: ["Export JSON", "导出 JSON"],
  exportMarkdown: ["Export Markdown", "导出 Markdown"],
  exportUnavailable: ["This session has no transcript available to export", "此会话没有可导出的聊天记录"],
  expand: ["Show full message", "展开全文"],
  collapse: ["Collapse message", "收起"],
  copy: ["Copy", "复制"],
  copied: ["Copied", "已复制"],
  copyFailed: ["Clipboard unavailable", "剪贴板不可用"],
  code: ["Code", "代码"],
  role_user: ["User", "用户"],
  role_assistant: ["Assistant", "助手"],
  role_tool: ["Tool", "工具"],
  role_context: ["Context", "上下文"],
  role_system: ["System", "系统"],
  kind_thinking: ["Thinking", "思考"],
  kind_tool_use: ["Tool call", "工具调用"],
  kind_tool_result: ["Tool result", "工具结果"],
  contextInstructions: ["Context instructions", "上下文指令"],
  clickToExpand: ["Click to expand", "点击展开"],
  clickToCollapse: ["Click to collapse", "点击收起"],
  systemPrompt: ["System prompt", "系统提示词"],
  chatOnly: ["Chat only", "仅看对话"],
  pickMessage: ["Select message", "选择消息"],
  copyMessage: ["Copy message", "复制这条消息"],
  copyPicked: ["Copy selected ({count})", "复制已选（{count}）"],
  selectedMessages: ["Selected messages ({count})", "已选消息（{count}）"],
  exportChat: ["Chat only", "仅对话"],
  exportFull: ["Full record", "完整记录"],
  chatExportHint: ["Chat includes only user and assistant text. Full records may include system prompts, reasoning and tool outputs.", "仅对话只包含用户和助手的正文。完整记录可能包含系统提示词、思考和工具输出。"],
  preparingChat: ["Preparing conversation…", "正在读取完整对话…"],
  chatOnlyHint: ["Show only user and assistant text. Choose export scope separately.", "每轮默认显示最后一条回复，中间回复可展开。导出时可单独选择范围"],
  noChat: ["No dialogue in this session. Turn off Chat only to view all events.", "没有可显示的对话，关闭「仅看对话」可查看完整记录。"],
  claude_snapshot: ["Claude Code snapshot", "Claude Code 指令快照"],
  claude_system: ["Claude Code system message", "Claude Code 系统消息"],
  codex_base: ["Codex base instructions", "Codex 基础指令"],
  zcode_env: ["ZCode initial environment", "ZCode 初始环境"],
  runtimeReminder: ["Runtime reminder", "运行时提醒"],
  piContext: ["Pi context", "Pi 上下文"],
  conversationSummary: ["Conversation summary", "会话压缩摘要"],
  agentTypesContext: ["Available agent types", "可用 Agent 类型"],
  todoWriteContext: ["TodoWrite reminder", "TodoWrite 提醒"],
  taskNotificationContext: ["Task notification", "任务通知"],
  environmentContext: ["Environment context", "环境上下文"]
};

let language = navigator.language.startsWith("zh") ? "zh" : "en";
const t = name => words[name]?.[language === "zh" ? 1 : 0] ?? name;
function localDevice() {
  if (document.querySelector('meta[name="local-page"]').content !== "true") return "";
  const key = "magpie.session-manager.device";
  try {
    if (window.parent !== window && window.origin === "null" && /^#device=[a-f0-9]{64}$/.test(location.hash)) return location.hash.slice(8);
    let value = localStorage.getItem(key);
    if (!value) {
      value = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2,"0")).join("");
      localStorage.setItem(key, value);
    }
    return value;
  } catch { return ""; }
}
const device = localDevice();
let trustedHere = false;
let token = document.querySelector('meta[name="session-token"]').content;
const picked = new Set();
const capabilities = new Map();
const expandedProjects = new Set();
const agentGlyphs = {
  codex: ">_",
  claude: "C",
  "claude-desktop": "C",
  pi: "π",
  qoder: "Q",
  "qoder-cn": "Q",
  zcode: "Z",
  cursor: "◆",
  cline: "C",
  opencode: "O",
  gemini: "✦",
  openclaw: "O",
  hermes: "H",
  grok: "G",
  agy: "A",
  antigravity: "A",
  devin: "D",
  kimi: "K",
  "minimax-code": "M",
  stepcode: "S",
  codebuddy: "B",
  workbuddy: "W",
  "workbuddy-ai": "W",
  dsh: "D"
};
const agentIconFiles = globalThis.AGENT_ICON_FILES && typeof globalThis.AGENT_ICON_FILES === "object" ? globalThis.AGENT_ICON_FILES : {};
const detailCache = new Map();
const MESSAGE_BATCH = 100;
const messageBatch = () => selectedSource ? 20 : MESSAGE_BATCH;
const DETAIL_CACHE_LIMIT = 8;
const CACHE_BYTES = 8 * 1024 * 1024;
let detailAbort;
let state = { rows: [], agents: [], projects: {}, total: 0, all: 0, pageSize: 60 };
let selectedSource = "";
let selectedGroup = null;
let selectedAccount = "";
let sourceInfo = { current: { name: "" }, servers: [], canAddServer: false, multiUser: false };
const sourceAccountCache = new Map();
const sourceAccountRequests = new Map();
const sourceAccountErrors = new Map();
let switchingSource = false;
let selectedAgent = "";
let selected = "";
let detail = null;
let detailLoading = false;
let detailError = "";
let page = 0;
let grouped = false;
let busy = false;
let listing = 0;
let reading = 0;
let statusMessage = "";
let statusTone = "neutral";
let statusHideTimer = 0;
let listAbort;
let displayedQuery = "";
let loadMoreMessages = null;
let agentOptionsSignature = "";
let detailSearchQuery = "";
let detailSearchMatches = [];
let messageHasHit = [];
let currentSearchMatch = 0;
let searchNavigator = null;

let batchMode = false;
let showEmptyAgents = false;

function node(type, value, cls) {
  const el = document.createElement(type);
  if (value != null) el.textContent = value;
  if (cls) el.className = cls;
  return el;
}

function cleanSummary(value) {
  const entities = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: "\"" };
  let text = String(value ?? "");
  const trimmed = text.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      const extracted = previewFromValue(JSON.parse(trimmed));
      if (extracted) text = extracted;
    } catch {
      // Not JSON: keep the original summary.
    }
  }
  return text
    .replace(/::[a-z0-9_-]+\{[^}]*\}/gi, " ")
    .replace(/::[a-z0-9_-]+\{.*$/gi, " ")
    .replace(/```[^\n]*\n?/g, "")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/<\/?[a-z][^>]*>/gi, " ")
    .replace(/^\s{0,3}(?:#{1,6}|>|[-+*]|\d+[.)])\s+/gm, "")
    .replace(/(^|\s)#{1,6}(?=\s|$)/g, "$1")
    .replace(/(\*\*|__)(.*?)\1/g, "$2")
    .replace(/~~(.*?)~~/g, "$1")
    .replace(/\|?\s*:?-{3,}:?\s*(?=\|)/g, "")
    .replace(/\|/g, " ")
    .replace(/&(nbsp|amp|lt|gt|quot);/gi, (_, name) => entities[name.toLowerCase()])
    .replace(/[*_~`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function icon(name, cls = "") {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", ["icon", cls].filter(Boolean).join(" "));
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", "#i-" + name);
  svg.append(use);
  return svg;
}

const searchScope = () => $("searchScope").value;
let detailScope = "";
function labelSearchScope() {
  const scope = $("searchScope");
  const zh = language === "zh";
  scope.setAttribute("aria-label", zh ? "搜索范围" : "Search in");
  const labels = zh ? ["标题", "对话内容", "全部"] : ["Title", "Conversation", "All"];
  Array.from(scope.options).forEach((opt, i) => opt.textContent = labels[i]);
  const hint = [zh ? "搜索会话标题" : "Search session titles",
    zh ? "搜索用户和助手的对话" : "Search user and assistant messages", t("placeholder")][scope.selectedIndex];
  $("query").placeholder = hint;
  $("query").setAttribute("aria-label", hint);
}

function searchQuery() {
  return $("query")?.value.trim() || "";
}

let renderingQuery = "";
function appendSearchText(target, value, query = renderingQuery) {
  const text = String(value ?? "");
  if (!query) {
    target.append(document.createTextNode(text));
    return;
  }
  const needle = query.toLowerCase();
  const lower = text.toLowerCase();
  let cursor = 0;
  let index = lower.indexOf(needle, cursor);
  while (index >= 0) {
    if (index > cursor) target.append(document.createTextNode(text.slice(cursor, index)));
    const mark = node("mark", text.slice(index, index + needle.length), "search-hit");
    target.append(mark);
    cursor = index + needle.length;
    index = lower.indexOf(needle, cursor);
  }
  if (cursor < text.length) target.append(document.createTextNode(text.slice(cursor)));
}

let chatOnly = false;
const chatPreference = "magpie.session-manager.chatOnly";
function visibleMessage(message) {
  return !chatOnly || chatMessage(message);
}
function chatMessage(message) {
  return ((message.role === "user" || message.role === "assistant")
    && (!message.kind || message.kind === "text") && !isSubagentInjected(message));
}

function highlighted(tag, text, cls) {
  const el = node(tag, null, cls);
  const title = tag === "h2" || tag === "h3";
  const enabled = title ? searchScope() !== "chat" : searchScope() !== "title";
  appendSearchText(el, text, tag === "code" ? renderingQuery : enabled ? searchQuery() : "");
  return el;
}

async function adjacentResult(delta) {
  const index = state.rows.findIndex(row => row.key === selected);
  let next = index + delta;
  if (next < 0 || next >= state.rows.length) {
    const pages = Math.ceil(state.total / state.pageSize);
    if (pages > 1) {
      page = (page + delta + pages) % pages;
      if (!await load() || !state.rows.length) return;
    }
    next = delta > 0 ? 0 : state.rows.length - 1;
  }
  const row = state.rows[next];
  if (!row) return;
  const el = [...$("rows").querySelectorAll(".row")].find(item => item.dataset.key === row.key);
  el?.closest("details")?.setAttribute("open", "");
  el?.scrollIntoView({block:"nearest"});
  await openSession(row.key, { lastHit: delta < 0 });
}

function updateSearchNav() {
  const nav = $("searchNav");
  const position = $("searchPosition");
  const total = detailSearchMatches.length;
  if (!detail || !detailSearchQuery || detailSearchQuery !== searchQuery() || (!total && !state.total)) {
    nav.hidden = true;
    return;
  }
  nav.hidden = false;
  position.textContent = (language === "zh" ? "本篇 " : "Here ") + (total ? `${currentSearchMatch + 1}/${total}` : "0");
  position.title = language === "zh" ? "当前可见内容的匹配数，首尾可切换会话" : "Visible matches. Continue across sessions at either end.";
  $("searchPrev").disabled = total <= 1 && state.total <= 1;
  $("searchNext").disabled = total <= 1 && state.total <= 1;
}

function button(label, click, enabled = true, iconName = "", cls = "", disabledReason = "unavailable") {
  const el = node("button", null, ["btn", cls].filter(Boolean).join(" "));
  el.type = "button";
  el.disabled = !enabled;
  const iconOnly = el.classList.contains("icon-only");
  if (label) {
    el.title = label;
    el.setAttribute("aria-label", label);
  }
  if (!enabled) el.title = t(disabledReason);
  if (iconName) el.append(icon(iconName));
  if (label) el.append(node("span", label, iconOnly ? "sr-only" : ""));
  if (typeof click === "function") el.onclick = click;
  return el;
}

function format(name, values) {
  return t(name).replace(/\{(\w+)\}/g, (_, key) => values[key] ?? "");
}

function agentClass(id) {
  return "agent-" + String(id || "").toLowerCase().replace(/[^a-z0-9-]+/g, "-");
}

const avatarPreference="magpie.session-manager.avatar";
let avatarURL="";
try {avatarURL=localStorage.getItem(avatarPreference)||"";}catch{}
const avatarRow=node("div",null,"setting-row avatar-setting");
const avatarPreview=node("span",null,"role-avatar");
const filePicker=node("input");
filePicker.type="file";
filePicker.accept="image/jpeg,image/png,image/webp,image/gif";
filePicker.hidden=true;
const chooseAvatar=button("",()=>filePicker.click(),true,"","btn-ghost");
const resetAvatar=button("",()=>saveAvatar(""),true,"","btn-ghost");
avatarRow.append(avatarPreview,chooseAvatar,resetAvatar,filePicker);
$("settingsPopover").querySelector(".settings-title").after(avatarRow);
function paintUserAvatar(target){
  if(!avatarURL){target.replaceChildren(icon("user"));return;}
  const image=node("img");
  image.src=avatarURL;
  image.alt="";
  target.replaceChildren(image);
}
function saveAvatar(url){
  try{
    localStorage.setItem(avatarPreference,url);
    avatarURL=url;
    document.querySelectorAll(".role-user .role-avatar").forEach(paintUserAvatar);
    avatarLabels();
  }catch{setStatus(tr("当前窗口无法保存头像","Avatar storage unavailable"),"error");}
}
function avatarLabels(){
  chooseAvatar.textContent=tr("更换用户头像","Change avatar");
  resetAvatar.textContent=tr("重置","Reset");
  resetAvatar.disabled=!avatarURL;
  paintUserAvatar(avatarPreview);
}
filePicker.onchange=async()=>{
  const file=filePicker.files[0];
  filePicker.value="";
  if(!file)return;
  try{
    if(file.size>12*1024*1024 || !/^image\/(png|jpeg|webp|gif)$/.test(file.type))throw Error();
    const image=await createImageBitmap(file);
    const side=Math.min(image.width,image.height);
    const canvas=node("canvas");
    canvas.width=canvas.height=128;
    canvas.getContext("2d").drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,128,128);
    image.close();
    saveAvatar(canvas.toDataURL("image/webp",.88));
  }catch{setStatus(tr("请选择 12 MB 以内的 PNG、JPG、WebP 或 GIF 图片","Choose a PNG, JPG, WebP or GIF up to 12 MB"),"error");}
};
const modelIcons=[
  [/deepseek/,"deepseek-color"],[/claude|anthropic|sonnet|opus|haiku/,"claude-color"],
  [/gemini/,"geminicli-color"],[/qwen/,"qwen-color"],[/kimi|moonshot/,"kimi"],
  [/minimax/,"minimax-color"],[/mistral/,"mistral-color"],[/grok/,"grok"],
  [/gpt|openai|codex|\bo[134]\b/,"codex-color"]
];
function paintAssistantAvatar(target,model){
  const id=modelIcons.find(([pattern])=>pattern.test(model.toLowerCase()))?.[1];
  const file=agentIconFiles[id];
  if(!file){
    target.replaceChildren(detail?.session.agent?agentLogo(detail.session.agent):icon("bot"));
    return;
  }
  const img=node("img");
  img.alt="";
  img.onerror=()=>target.replaceChildren(icon("bot"));
  img.src="icons/"+file;
  target.title=model;
  target.replaceChildren(img);
}

function paintAgentLogo(logo, id) {
  const item = state.agents.find(agent => agent.id === id);
  const file = item?.icon && agentIconFiles[item.icon];
  const text = agentGlyphs[id] || String(id).slice(0, 1).toUpperCase();
  logo.className = "agent-logo " + agentClass(id);
  logo.replaceChildren();
  delete logo.dataset.loaded;
  if (!file) {
    if (text.length > 1) logo.classList.add("glyph-wide");
    logo.textContent = text;
    return;
  }
  logo.classList.add("has-image");
  const image = document.createElement("img");
  image.alt = "";
  image.draggable = false;
  image.onload = () => {
    logo.dataset.loaded = "true";
  };
  image.onerror = () => {
    logo.classList.remove("has-image");
    if (text.length > 1) logo.classList.add("glyph-wide");
    logo.textContent = text;
  };
  image.src = "icons/" + file;
  logo.append(image);
}

function agentLogo(id) {
  if (!id) {
    const allLogo = node("span", null, "agent-logo agent-all");
    allLogo.append(icon("grid"));
    allLogo.setAttribute("aria-hidden", "true");
    return allLogo;
  }
  const logo = node("span");
  logo.setAttribute("aria-hidden", "true");
  paintAgentLogo(logo, id);
  return logo;
}

function agentBadge(id, label = id) {
  const badge = node("span", null, "agent-badge " + agentClass(id));
  badge.title = label;
  badge.append(agentLogo(id), node("span", label, "agent-name"));
  return badge;
}

function updateAgentGlyph(id) {
  const glyph = $("agentGlyph");
  if (!glyph) return;
  if (!id) {
    glyph.className = "agent-logo agent-all";
    glyph.replaceChildren(icon("grid"));
    return;
  }
  paintAgentLogo(glyph, id);
}

function agentName(id) {
  return state.agents.find(agent => agent.id === id)?.name || id;
}

function displayProject(path) {
  if (!path) return t("unknown");
  const parts = String(path).replace(/[\\/]+$/, "").split(/[\\/]/).filter(Boolean);
  return parts[parts.length - 1] || path;
}

function shortProjectPath(path) {
  if (!path) return "—";
  return String(path)
    .replace(/^\/Users\/[^/]+(?=\/|$)/, "~")
    .replace(/^\/home\/[^/]+(?=\/|$)/, "~");
}

function setStatus(message = "", tone = "neutral") {
  statusMessage = message;
  statusTone = tone;
  paintStatus();
}

function paintStatus() {
  const el = $("status");
  el.textContent = statusMessage;
  el.dataset.tone = statusMessage ? statusTone : "neutral";
  $("statusbar").classList.toggle("visible", Boolean(statusMessage));
  clearTimeout(statusHideTimer);
  if (statusMessage && statusTone !== "busy" && statusTone !== "error") {
    statusHideTimer = setTimeout(() => {
      $("statusbar").classList.remove("visible");
    }, 4200);
  }
}

function emptyState(iconName, title, hint, cls = "") {
  const wrap = node("div", null, ["empty-state", cls].filter(Boolean).join(" "));
  const badge = node("div", null, "empty-icon");
  badge.append(icon(iconName));
  wrap.append(badge, node("h2", title));
  if (hint) wrap.append(node("p", hint));
  return wrap;
}

let archived = false;
const canOrganize = document.querySelector('meta[name="local-page"]').content === "true";
const tr = (zh,en) => language === "zh" ? zh : en;
const tools = node("div",null,"organize-bar");
const activeTab = button("",()=>showArchive(false));
const historyTab = button("",()=>showArchive(true));
const archiveButton = button("",moveSessions);
const summaryButton = button("",()=>summarizeTitles());
tools.append(activeTab,historyTab,archiveButton,summaryButton);
$("rows").before(tools);

function paintOrganizer(){
  activeTab.textContent=tr("会话","Active");
  historyTab.textContent=tr("归档","Archive");
  activeTab.setAttribute("aria-pressed",String(!archived));
  historyTab.setAttribute("aria-pressed",String(archived));
  const count=picked.size;
  archiveButton.textContent=archived?tr("移回列表","Restore"):tr("移入归档","Archive");
  archiveButton.hidden=summaryButton.hidden=!canOrganize;
  archiveButton.disabled=busy || !(count || selected);
  summaryButton.disabled=busy || !!jobReport?.Running || !state.total;
  summaryButton.textContent=count?tr("总结已选","Title selected"):tr("总结标题","AI titles");
  activeTab.disabled=historyTab.disabled=busy;
}

function showArchive(next){
  if (busy || archived===next) return;
  archived=next;
  clearDetail();
  setBatchMode(false);
  page=0;
  paintOrganizer();
  void load(false,{jumpFirst:!!searchQuery()});
}

async function refreshOrganizer(clear=false){
  detailCache.clear();
  if(clear) clearDetail();
  setBatchMode(false);
  await load(false,{keepScroll:true});
  if(selected) await openSession(selected,{force:true,jumpToSearch:false});
}

async function moveSessions(target){
  const keys=Array.isArray(target)?target:picked.size?[...picked]:[selected];
  if(busy || !keys[0]) return;
  busy=true;
  paintOrganizer();
  try{
    await request("organize",{op:archived?"restore":"archive",keys});
    await refreshOrganizer(keys.includes(selected));
    setStatus(t("done"),"success");
  }catch(e){setStatus(e.message,"error");}
  finally{busy=false;updateBulk();}
}

let titlePrefs;
function titlePreferenceLabels(){
  if(!canOrganize)return;
  const group=$("nativeTitleSettings");
  group.replaceChildren(node("div",tr("会话标题管理","Session titles"),"settings-title"));
  for(const [key,label] of [
    ["native",tr("同步修改 Agent 原生标题","Sync native Agent titles")],
    ["ai",tr("AI 总结时同步原生标题","Sync AI-generated titles")],
    ["backup",tr("修改前自动备份","Back up before renaming")]
  ]){
    const row=node("label",null,"setting-row");
    const control=node("span",null,"switch");
    const box=node("input");
    box.type="checkbox";
    box.checked=!!titlePrefs?.[key];
    box.disabled=!titlePrefs || (key!=="native" && !titlePrefs.native);
    box.onchange=async()=>{
      for(const input of group.querySelectorAll("input"))input.disabled=true;
      try{
        titlePrefs=await request("organize",{op:"titlePrefs",titlePrefs:{...titlePrefs,[key]:box.checked}});
      }catch(e){setStatus(e.message,"error");}
      titlePreferenceLabels();
    };
    control.append(box,node("span",null,"switch-track"));
    row.append(node("span",label,"setting-name"),control);
    group.append(row);
  }
  group.append(node("p",titlePrefs?.native?
    tr("支持 Pi、Claude Code 和 Codex 文件索引。其他来源仅改显示标题。","Pi, Claude Code and Codex file index. Other sources use display titles."):
    tr("只修改插件显示标题。","Only change display titles."),"setting-hint"));
}
if(canOrganize){
  const group=node("section",null,"server-settings");
  group.id="nativeTitleSettings";
  avatarRow.after(group);
}

async function editTitle(session){
  const sync=titlePrefs?.native && ["pi","claude","codex"].includes(session.agent);
  const title=await ask(sync?tr("修改会话标题并尝试同步原生名称","Rename and sync native title"):t("name"),session.title||"");
  if(!title?.trim()) return;
  try{
    const result=await request("organize",{op:"title",keys:[session.key],title,force:true});
    await refreshOrganizer();
    setStatus(result.sync==="native"?tr("已写入原生标题，请重新打开客户端会话列表","Native title written. Reopen the client list."):tr("仅更新插件显示标题","Updated display title only"),"success");
  }catch(e){setStatus(e.message,"error");}
}

let jobReport, jobTimer, jobDialog;
const jobButton = button("", showJob, true, "", "btn-ghost title-job");
jobButton.hidden = true;
tools.after(jobButton);

function showJob(){
  if (!jobReport || jobDialog?.open) return;
  const dialog = node("dialog", null, "modal export-dialog");
  jobDialog = dialog;
  dialog.append(node("div",null,"modal-form"));
  document.body.append(dialog);
  dialog.onclose = () => {dialog.remove();jobDialog=null;};
  renderJob();
  dialog.showModal();
}

async function retryTitles(job, key=""){
  try {
    const result=await request("organize",{op:"retryTitles",key:String(job.ID),title:key,members:[]});
    await watchTitles(result);
  } catch(e){setStatus(e.message,"error");}
}

async function visitFailure(item){
  if(busy || switchingSource) return;
  jobDialog.close();
  $("query").value="";
  archived=item.Archived;
  await switchSource(item.Source,item.Account);
  const key=item.Session;
  const valid=()=>selectedSource===item.Source && selectedAccount===(item.Account || sourceInfo.current.name) && !selectedGroup;
  if(!valid()) return;
  try{
    if(!state.rows.some(row=>row.key===key)){
      const {selection}=await request("list",{op:"selection",grouped});
      if(!valid())return;
      const index=selection.findIndex(row=>row.key===key);
      if(index>=0){
        page=Math.floor(index/60);
        await load(false,{paged:true});
      }
    }
    if(!valid())return;
    await openSession(key,{force:true});
    $("rows").querySelector(".row.selected")?.scrollIntoView({block:"nearest"});
  }catch(e){setStatus(e.message,"error");}
}

function renderJob(){
  const j=jobReport;
  const failed=j.Failures?.length || 0;
  const count=j.Saved+j.Skipped+failed;
  const label=j.Running?tr("正在总结","Generating"):j.Stopped?tr("已停止","Stopped"):tr("总结完成","Finished");
  const text=label+" · "+count+"/"+j.Total+(failed?tr(" · 失败 "," · Failed ")+failed:"");
  jobButton.hidden=false;
  jobButton.textContent=text+"  ›";
  jobButton.classList.toggle("has-errors",!!failed);
  paintOrganizer();
  if (!jobDialog) return;
  const panel=jobDialog.firstChild;
  const failures=node("div",null,"job-errors");
  for(const item of j.Failures || []){
    const row=node("div");
    row.append(button(item.Title||item.Key,()=>visitFailure(item),!!item.Session,"","job-link"),node("small",item.Key),node("span",item.Reason));
    if(!j.Running)row.append(button(tr("重试","Retry"),()=>retryTitles(j,item.Key),true,"","btn-ghost"));
    failures.append(row);
  }
  const actions=node("div",null,"modal-actions");
  if(failed && !j.Running) actions.append(button(tr("重试全部失败项","Retry failed"),()=>retryTitles(j)));
  if(j.Running) actions.append(button(tr("停止任务","Stop"),async()=>{
    try { await request("organize",{op:"stopTitles",key:String(j.ID)}); }
    catch(e){setStatus(e.message,"error");}
  },true,"","btn-danger"));
  else actions.append(button(tr("清除提示","Dismiss"),()=>{
    jobButton.hidden=true;
    try{localStorage.setItem("dismissedTitleJob",String(j.ID));}catch{}
    jobDialog.close();
  },true,"","btn-ghost"));
  actions.append(button(j.Running?tr("后台运行","Run in background"):tr("关闭","Close"),()=>jobDialog.close(),true,"","btn-primary"));
  const scroll=panel.querySelector(".job-errors")?.scrollTop||0;
  panel.replaceChildren(node("h2",text,"modal-title"),node("p",tr(`已保存 ${j.Saved} 条，跳过 ${j.Skipped} 条`,`Saved ${j.Saved}, skipped ${j.Skipped}`),"modal-note"),failures,actions);
  failures.scrollTop=scroll;
}

async function watchTitles(initial){
  clearTimeout(jobTimer);
  try{
    const j=initial || await request("organize",{op:"titleStatus"});
    if (!j.ID) return;
    try{if(!j.Running && localStorage.getItem("dismissedTitleJob")===String(j.ID))return;}catch{}
    const previous=jobReport;
    jobReport=j;
    renderJob();
    if(j.Running) jobTimer=setTimeout(()=>watchTitles(),1500);
    else if(previous?.Running){
      detailCache.clear();
      if (!sweep && !switchingSource) {
        const next=await load(false,{keepScroll:true,silent:true});
        const updated=next?.rows.find(r=>r.key===selected);
        if(updated && detail?.session.key===selected){
          detail.session.title=updated.title;
          const heading=$("detail").querySelector(".detail-title");
          if(heading && !searchQuery()) heading.textContent=heading.title=updated.title;
        }
      }
      setStatus(jobButton.textContent.slice(0,-3),j.Failures?.length?"error":"success");
    }
  }catch(error){
    if(jobReport?.Running)jobTimer=setTimeout(()=>watchTitles(),5000);
    setStatus(error.message,"error");
  }
}

async function summarizeTitles(target){
  if(busy) return;
  const dialog=node("dialog",null,"modal export-dialog");
  const body=node("div",null,"modal-form");
  const note=node("p",t("loading"),"modal-note");
  const model=node("select",null,"modal-input");
  model.setAttribute("aria-label",tr("标题模型","Title model"));
  const force=node("input");
  force.type="checkbox";
  const label=node("label",null,"title-force");
  label.append(force,tr("强制覆盖已总结和手动修改的标题","Overwrite generated and edited titles"));
  const controls=node("div",null,"modal-actions");
  const abort=new AbortController();
  const api=(path,args)=>request(path,args,abort.signal);
  const cancel=button(t("cancel"),()=>dialog.close(),true,"","btn-ghost");
  const run=button(tr("开始总结","Generate"),generate,false,"","btn-primary");
  controls.append(cancel,run);
  const scope=node("select",null,"modal-input");
  scope.setAttribute("aria-label",tr("总结范围","Scope"));
  const options=new Map();
  function addScope(id,text,keys){
    options.set(id,keys);
    scope.add(new Option(text+" ("+keys.length+")",id));
  }
  if(target) addScope("target",tr("右键选中的会话","Target session"),[target.key]);
  if(picked.size) addScope("picked",tr("已选会话","Selected"),[...picked]);
  if(selected && !target) addScope("one",tr("当前会话","Current"),[selected]);
  body.append(node("h2",tr("AI 总结标题","Generate titles"),"modal-title"),scope,model,label,note,controls);
  dialog.append(body);
  document.body.append(dialog);
  dialog.showModal();
  let working=false;
  dialog.onclose=()=>{abort.abort();dialog.remove()};
  let pending;
  function updateCount(){
    const all=options.get(scope.value)||[];
    const n=all.filter(k=>force.checked||pending.has(k)).length;
    note.textContent=tr(`将发送 ${n} 条会话的对话节选给所选模型，跳过 ${all.length-n} 条。可能产生费用。`,`Send chat excerpts from ${n} sessions to the model. Skip ${all.length-n}. Charges may apply.`);
    if(titlePrefs?.native && titlePrefs.ai) note.textContent+=tr(" 将同步支持的原生标题。"," Supported native titles will be updated.");
    run.disabled=!model.value||!n;
  }
  try{
    const [models,result]=await Promise.all([api("organize",{op:"models"}),api("list",{op:"selection",agent:selectedAgent,query:searchQuery(),grouped})]);
    if(!models.length) throw Error(tr("Magpie 未提供可用模型","No Magpie models available"));
    addScope("all",tr("全部匹配会话","All matching"),result.selection.filter(x=>x.transcript).map(x=>x.key));
    for(const id of models) model.add(new Option(id,id));
    try{const prev=localStorage.getItem("titleModel");if(models.includes(prev))model.value=prev;}catch{}
    pending=new Set(await api("organize",{op:"pending",keys:[...new Set([...options.values()].flat())]}));
    force.onchange=scope.onchange=updateCount;
    updateCount();
  }catch(e){note.textContent=e.message;}
  async function generate(){
    if(working||!pending) return;
    const keys=options.get(scope.value).filter(k=>force.checked||pending.has(k));
    working=true;
    cancel.disabled=run.disabled=force.disabled=model.disabled=scope.disabled=true;
    try{localStorage.setItem("titleModel",model.value);}catch{}
    try{
      const job=await api("organize",{op:"startTitles",archived,keys,model:model.value,force:force.checked});
      dialog.close();
      void watchTitles(job);
    }catch(e){
      note.textContent=e.message;
      working=cancel.disabled=run.disabled=force.disabled=model.disabled=scope.disabled=false;
    }
  }
}

async function request(path, body, signal) {
  const members = selectedGroup && ["list", "detail", "action", "batch-export", "organize"].includes(path) ? selectedGroup.members : undefined;
  const response = await fetch("api/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Session-Token": token },
    body: JSON.stringify({ archived: path === "list" && archived, source: selectedSource, account: selectedAccount, members, searchScope: path === "list" ? searchScope() : undefined, ...body }),
    signal
  });
  // A restarted local helper issues a fresh page token. Reload only an
  // expired list view, never replay a write request.
  if (response.status === 403 && path === "list" && (await response.clone().text()).trim() === "invalid request") {
    location.reload();
    throw new DOMException("Reloading Session Manager", "AbortError");
  }
  if (response.ok && response.headers.get("Content-Type")?.includes("application/zip")) return response.blob();
  const value = response.headers.get("Content-Type")?.includes("application/json")
    ? await response.json() : { error: await response.text() };
  if (!response.ok) throw new Error(value.error ?? response.statusText);
  return value;
}

function labels({ rerender = true } = {}) {
  paintOrganizer();
  document.documentElement.lang = language === "zh" ? "zh-CN" : "en";
  document.title = t("title");
  titlePreferenceLabels();
  avatarLabels();
  for (const item of document.querySelectorAll("[data-label]")) item.textContent = t(item.dataset.label);
  renderSources();
  labelSearchScope();
  $("terminal").setAttribute("aria-label", t("terminal"));
  $("lang").setAttribute("aria-label", t("language"));
  $("prev").title = t("previous");
  $("prev").setAttribute("aria-label", t("previous"));
  $("next").title = t("next");
  $("next").setAttribute("aria-label", t("next"));
  $("refresh").title = t("refresh");
  $("refresh").setAttribute("aria-label", t("refresh"));
  $("settingsButton").title = t("settings");
  $("settingsButton").setAttribute("aria-label", t("settings"));
  $("settingsPopover").setAttribute("aria-label", t("settings"));
  $("batchButton").title = batchMode ? t("finishBatch") : t("batchManage");
  $("batchButton").setAttribute("aria-label", $("batchButton").title);
  $("sortTime").title = t("time");
  $("sortProject").title = t("group");
  $("searchPrev").title = t("previousMatch");
  $("searchPrev").setAttribute("aria-label", t("previousMatch"));
  $("searchNext").title = t("nextMatch");
  $("searchNext").setAttribute("aria-label", t("nextMatch"));
  if (rerender) {
    render();
    drawDetail();
  } else {
    updateAgentTrigger();
  }
  paintStatus();
}

const stamp = value => value ? new Date(value).toLocaleString(language === "zh" ? "zh-CN" : "en-US") : "—";

function shortStamp(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const two = number => String(number).padStart(2, "0");
  const short = `${date.getMonth() + 1}/${date.getDate()} ${two(date.getHours())}:${two(date.getMinutes())}`;
  return date.getFullYear() === new Date().getFullYear() ? short : `${date.getFullYear()}/${short}`;
}

function compactCwd(value) {
  const normalized = String(value ?? "").replace(/^\/Users\/[^/]+(?=\/|$)/, "~").replace(/[\\/]+$/, "");
  if (normalized.length <= 48) return normalized;
  const parts = normalized.split(/[\\/]/).filter(Boolean);
  const tail = [];
  let length = 0;
  for (let index = parts.length - 1; index >= 0; index--) {
    const next = parts[index].length + (tail.length ? 1 : 0);
    if (tail.length >= 3 || length + next > 40) break;
    tail.unshift(parts[index]);
    length += next;
  }
  return tail.length ? "…/" + tail.join("/") : normalized;
}

function activity(value) {
  if (!value) return "—";
  const minutes = Math.round((new Date(value).getTime() - Date.now()) / 60000);
  const formatter = new Intl.RelativeTimeFormat(language === "zh" ? "zh-CN" : "en", { numeric: "auto" });
  if (Math.abs(minutes) < 60) return formatter.format(minutes, "minute");
  if (Math.abs(minutes) < 1440) return formatter.format(Math.round(minutes / 60), "hour");
  return formatter.format(Math.round(minutes / 1440), "day");
}

function rememberCapabilities(rows) {
  for (const {key, trash, transcript} of rows) {
    capabilities.set(key, {trash, transcript});
  }
}

async function selectAllMatches() {
  if (busy || switchingSource || sweep || !state.total) return;
  const query = searchQuery();
  const agent = selectedAgent;
  const context = listing;
  busy = true;
  renderSources();
  updateBulk();
  setStatus(t("loading"), "busy");
  try {
    let matches = state.rows;
    if (state.rows.length < state.total || listAbort || query !== displayedQuery) {
      const args = { agent, query, grouped, page: 0, op: "selection" };
      const first = await request("list", args);
      if (first.selection) matches = first.selection;
      else {
        // Readers installed before 0.2.7 only return paginated results.
        matches = [...first.rows];
        for (let i = 1; i * first.pageSize < first.total; i++) {
          if (context !== listing) return;
          matches.push(...(await request("list", {...args, page:i})).rows);
        }
      }
    }
    if (context !== listing || query !== searchQuery() || agent !== selectedAgent) return;
    rememberCapabilities(matches);
    picked.clear();
    for (const row of matches) if (row.transcript || row.trash) picked.add(row.key);
    setBatchMode(true);
    setStatus("");
  } catch (error) { setStatus(error.message, "error"); }
  finally {
    busy = false;
    renderSources();
    updateBulk();
  }
}

function exportSelection() {
  if (busy || !picked.size) return;
  const keys = [...picked].filter(key => capabilities.get(key)?.transcript !== false);
  if (!keys.length) return;
  const dialog = node("dialog", null, "modal export-dialog");
  const panel = node("div", null, "modal-form");
  const message = node("p", format("exportHint", {count:keys.length, total:picked.size}), "modal-note");
  const actions = node("div", null, "modal-actions");
  const cancel = button(t("cancel"), () => closePanel(dialog), true, "", "btn-ghost");
  const md = button("Markdown", () => save("md"), true, "download", "btn-secondary");
  const json = button("JSON", () => save("json"), true, "code", "btn-primary");
  actions.append(cancel, md, json);
  panel.append(node("h2", t("exportBatch"), "modal-title"), message, actions);
  dialog.append(panel);
  document.body.append(dialog);
  dialog.oncancel = event => { event.preventDefault(); if (!busy) closePanel(dialog); };
  dialog.onclose = () => dialog.remove();
  dialog.showModal();
  async function save(formatName) {
    if (busy) return;
    busy = true;
    cancel.disabled = md.disabled = json.disabled = true;
    message.textContent = t("exporting");
    message.classList.add("exporting");
    updateBulk();
    try {
      const result = await request("batch-export", {keys, format: formatName});
      if (result instanceof Blob) {
        const link = node("a");
        link.href = URL.createObjectURL(result);
        link.download = "Magpie-sessions.zip";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      }
      const text = result.failed ? format("exportPartial",result) : t("done");
      setStatus(result.path ? text + " · " + result.path : text, result.failed ? "warn" : "success");
      closePanel(dialog);
    } catch (error) {
      message.textContent = error.message;
      message.classList.remove("exporting");
      cancel.disabled = md.disabled = json.disabled = false;
    } finally {
      busy = false;
      updateBulk();
    }
  }
}
$("batchExport").onclick = exportSelection;

function updateBulk() {
  paintOrganizer();
  const bulk = $("bulk");
  const count = picked.size;
  const selection = [...picked];
  const protectedItems = selection.some(key => capabilities.get(key)?.trash === false);
  bulk.hidden = !!state.readOnly && !state.remoteTrash;
  bulk.disabled = !count || busy || protectedItems;
  bulk.title = t(protectedItems ? "mixedTrash" : "trash");
  bulk.classList.toggle("ready", !bulk.disabled);
  $("batchExport").disabled = busy || !selection.some(key => capabilities.get(key)?.transcript !== false);
  bulk.textContent = t("bulk");
  $("selectedCount").textContent = format("selectedCount", { count });
  $("batchBar").hidden = count === 0 && !batchMode;
  const prompt = $("detail").firstElementChild;
  if (prompt?.classList.contains("selection-prompt")) {
    prompt.querySelector("h2").textContent = isBatchSelectionActive() ? format("selectedCount", { count }) : t("selectTitle");
    prompt.querySelector("p").textContent = isBatchSelectionActive() ? t("sweepHint") : t($("batchButton").hidden ? "select" : "dragHint");
  }
  $("sidebar").classList.toggle("has-selection", count > 0);
  $("sidebar").classList.toggle("batch-mode", batchMode);
}

function updateSelection() {
  paintOrganizer();
  for (const row of $("rows").querySelectorAll(".row[data-key]")) {
    row.classList.toggle("selected", row.dataset.key === selected);
  }
}

function projectKeys(project) {
  const info = state.projects?.[project];
  if (info && Array.isArray(info.keys)) return info.keys;
  return state.rows
    .filter(session => session.trash && (session.cwd || "") === project)
    .map(session => session.key);
}

function paintProjectSelect(control, keys) {
  const all = keys.length > 0 && keys.every(key => picked.has(key));
  control.disabled = keys.length === 0;
  control.textContent = all ? t("unselectAll") : t("selectAll");
  control.setAttribute("aria-pressed", String(all));
  const label = keys.length === 0
    ? t("clearProjectProtected")
    : all
      ? format("unselectProject", { count: keys.length })
      : format("selectProject", { count: keys.length });
  control.title = label;
  control.setAttribute("aria-label", label);
}

const isBatchSelectionActive = () => batchMode || picked.size > 0;

function syncPickedState() {
  updateBulk();

  for (const row of $("rows").querySelectorAll(".row[data-key]")) {
    const on = picked.has(row.dataset.key);
    row.classList.toggle("picked", on);
    const check = row.querySelector(".row-check");
    if (check) check.checked = on;
  }
  for (const control of $("rows").querySelectorAll(".project-select")) {
    paintProjectSelect(control, projectKeys(control.dataset.project));
  }
}

function setBatchMode(next) {
  batchMode = next;
  if (!batchMode) { picked.clear(); selectionAnchor = ""; }
  $("batchButton").setAttribute("aria-pressed", String(batchMode));
  $("batchButton").title = batchMode ? t("finishBatch") : t("batchManage");
  $("batchButton").setAttribute("aria-label", $("batchButton").title);
  syncPickedState();
}

// macOS three-finger drag is delivered as a primary mouse drag.
// Wait for vertical intent so normal clicks and two-finger scrolling stay native.
const sessionList = $("rows");
let sweep = null;
let selectionAnchor = "";
let suppressRowClick = false;

function selectableRows() {
  return [...sessionList.querySelectorAll('.row[data-selectable="true"]')]
    .filter(row => row.getClientRects().length);
}

function selectRange(rows, from, to, remove = false) {
  for (let i = Math.min(from, to); i <= Math.max(from, to); i++) {
    const key = rows[i].dataset.key;
    if (remove) picked.delete(key);
    else picked.add(key);
  }
}

function selectEntry(event, session) {
  if (!isBatchSelectionActive() && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
    void openSession(session.key);
    return;
  }
  if (!(session.trash || session.transcript) || busy || $("batchButton").hidden) return;
  const rows = selectableRows();
  const end = rows.findIndex(row => row.dataset.key === session.key);
  if (end < 0) return;
  const start = rows.findIndex(row => row.dataset.key === (selectionAnchor || selected));
  if (event.shiftKey && start >= 0) selectRange(rows, start, end);
  else {
    selectionAnchor = session.key;
    selectRange(rows, end, end, picked.has(session.key));
  }
  if (!batchMode) setBatchMode(true);
  else syncPickedState();
}

function paintSweep(time, scroll = true) {
  const drag = sweep;
  if (!drag?.active) return;
  drag.frame = 0;
  const { top, bottom } = sessionList.getBoundingClientRect();
  const edge = Math.min(46, (bottom - top) / 4);
  const distance = drag.y < top + edge ? drag.y - top - edge : Math.max(0, drag.y - bottom + edge);
  const before = sessionList.scrollTop;
  if (scroll && distance && edge > 0) {
    const speed = Math.sign(distance) * Math.min(1, Math.abs(distance) / edge) ** 2;
    const delta = speed * Math.max(1, Math.min(32, time - drag.time)) * 0.95;
    sessionList.scrollTop += Math.sign(delta) * Math.max(1, Math.abs(delta));
    if (before !== sessionList.scrollTop) drag.frame = requestAnimationFrame(paintSweep);
  }
  drag.time = time;
  const y = Math.max(top, Math.min(bottom - 1, drag.y)) - top + sessionList.scrollTop;
  const end = drag.boundaries.findIndex(boundary => y < boundary);
  const index = end < 0 ? drag.rows.length - 1 : end;
  if (index === drag.end) return;
  drag.end = index;
  picked.clear();
  for (const key of drag.base) picked.add(key);
  selectRange(drag.rows, drag.start, index, drag.remove);
  syncPickedState();
}

function finishSweep(cancel = false) {
  const drag = sweep;
  if (!drag) return;
  sweep = null;
  if (!drag.active) return;
  cancelAnimationFrame(drag.frame);
  sessionList.classList.remove("sweeping");
  if (sessionList.hasPointerCapture(drag.id)) sessionList.releasePointerCapture(drag.id);
  if (cancel) {
    picked.clear();
    for (const key of drag.base) picked.add(key);
    if (!drag.wasBatch && !drag.base.size) setBatchMode(false);
    else syncPickedState();
  } else selectionAnchor = drag.rows[drag.start].dataset.key;
  suppressRowClick = true;
}

sessionList.addEventListener("pointerdown", event => {
  suppressRowClick = false;
  if (event.button !== 0 || event.pointerType === "touch" || !event.isPrimary || busy || switchingSource ||
      $("batchButton").hidden || event.target.closest(".row-actions")) return;
  const row = event.target.closest('.row[data-selectable="true"]');
  if (!row) return;
  sweep = { id: event.pointerId, row, y: event.clientY };
});
window.addEventListener("pointermove", event => {
  const drag = sweep;
  if (!drag || event.pointerId !== drag.id) return;
  if (!(event.buttons & 1)) { finishSweep(); return; }
  if (!drag.active) {
    if (Math.abs(event.clientY - drag.y) < 5) return;
    if (!drag.row.isConnected || busy || switchingSource) { finishSweep(); return; }
    sessionList.setPointerCapture(drag.id);
    drag.active = true;
    drag.wasBatch = batchMode;
    drag.base = new Set(picked);
    drag.remove = picked.has(drag.row.dataset.key);
    sessionList.classList.add("sweeping");
    if (!batchMode) setBatchMode(true);
    drag.rows = selectableRows();
    drag.start = drag.rows.indexOf(drag.row);
    if (drag.start < 0) { finishSweep(true); return; }
    const offset = sessionList.scrollTop - sessionList.getBoundingClientRect().top;
    const rects = drag.rows.map(row => row.getBoundingClientRect());
    drag.boundaries = rects.slice(1).map((rect, i) => (rects[i].bottom + rect.top) / 2 + offset);
    drag.time = performance.now() - 16;
  }
  drag.y = event.clientY;
  if (!drag.frame) drag.frame = requestAnimationFrame(paintSweep);
});
window.addEventListener("pointerup", event => {
  if (event.pointerId !== sweep?.id) return;
  if (sweep.active) {
    cancelAnimationFrame(sweep.frame);
    sweep.y = event.clientY;
    paintSweep(performance.now(), false);
  }
  finishSweep();
});
window.addEventListener("pointercancel", event => { if (event.pointerId === sweep?.id) finishSweep(true); });
window.addEventListener("blur", () => finishSweep(true));
sessionList.addEventListener("lostpointercapture", event => {
  if (event.target === sessionList && event.pointerId === sweep?.id) finishSweep(true);
});
sessionList.addEventListener("click", event => {
  if (suppressRowClick && event.detail) {
    suppressRowClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }
}, true);
$("finishSelection").onclick = () => setBatchMode(false);

function agentAvailabilityKey(item) {
  return !item.reader ? "unsupported" : item.allowed === false ? "readingOff" : item.installed ? "detected" : "undetected";
}

function agentMenuOption({ id, name, count, selected, title }) {
  const hasSessions = count > 0;
  const item = node("button", null, "agent-option" + (selected ? " selected" : "") + (id && !hasSessions ? " empty" : ""));
  item.type = "button";
  item.dataset.agent = id;
  item.setAttribute("role", "option");
  item.setAttribute("aria-selected", String(selected));
  if (title) item.title = title;
  const metaText = id === "" || hasSessions ? String(count) : t("noSessions");
  const check = node("span", null, "agent-option-check");
  check.append(icon("check"));
  item.append(
    agentLogo(id),
    node("span", name, "agent-option-name"),
    node("span", metaText, "agent-option-meta"),
    check
  );
  item.onclick = () => {
    if (selectedAgent !== id) {
      if (id && selected && detail?.session.agent !== id) clearDetail();
      selectedAgent = id;
      updateAgentTrigger();
      page = 0;
      void load();
    }
    closeAgentMenu(true);
  };
  return item;
}

function renderAgentMenu(visible) {
  const menu = $("agentMenu");
  if (!menu) return;
  const current = selectedAgent;
  const head = node("div", null, "agent-menu-head");
  head.append(agentMenuOption({
    id: "",
    name: t("all"),
    count: state.all,
    selected: current === "",
    title: t("all")
  }));
  const locale = language === "zh" ? "zh-CN" : "en";
  const ordered = [...visible].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, locale));
  const active = ordered.filter(item => item.count > 0 || item.id === current);
  const inactive = ordered.filter(item => item.count === 0 && item.id !== current);
  const option = item => agentMenuOption({
    id: item.id,
    name: item.name,
    count: item.count,
    selected: current === item.id,
    title: `${item.name} · ${t(agentAvailabilityKey(item))}`
  });
  const children = [head, node("div", null, "agent-menu-divider")];
  if (active.length) {
    children.push(node("div", t("withSessions"), "agent-menu-label"));
    children.push(...active.map(option));
  }
  if (inactive.length) {
    children.push(node("div", null, "agent-menu-divider"));
    if (showEmptyAgents) {
      children.push(node("div", t("mainstream"), "agent-menu-label"));
      children.push(...inactive.map(option));
    }
    const toggle = node("button", null, "agent-menu-toggle");
    toggle.type = "button";
    toggle.setAttribute("aria-expanded", String(showEmptyAgents));
    toggle.append(
      icon(showEmptyAgents ? "chevron-up" : "chevron"),
      node("span", showEmptyAgents ? t("hideEmptyAgents") : format("showEmptyAgents", { count: inactive.length }))
    );
    toggle.onclick = event => {
      event.stopPropagation();
      showEmptyAgents = !showEmptyAgents;
      renderAgentMenu(visible);
      requestAnimationFrame(() => menu.querySelector(".agent-menu-toggle")?.focus({ preventScroll: true }));
    };
    children.push(toggle);
  }
  menu.replaceChildren(...children);
}

function updateAgentTrigger() {
  const trigger = $("agentButton");
  if (!trigger) return;
  const id = selectedAgent;
  const item = state.agents.find(agent => agent.id === id);
  const name = id ? (item?.name || id) : t("all");
  const count = id ? (item?.count ?? 0) : state.all;
  $("agentButtonLabel").textContent = name;
  $("agentButtonCount").textContent = String(count);
  updateAgentGlyph(id);
  trigger.title = `${t("agentMenu")}: ${name}`;
  trigger.setAttribute("aria-label", `${t("agentMenu")}: ${name}, ${count}`);
}

function openAgentMenu() {
  const menu = $("agentMenu");
  const trigger = $("agentButton");
  if (!menu || !trigger || !menu.hidden) return;
  closeSourceMenu();
  menu.hidden = false;
  trigger.setAttribute("aria-expanded", "true");
  const target = menu.querySelector(".agent-option.selected") || menu.querySelector(".agent-option");
  requestAnimationFrame(() => target?.focus({ preventScroll: true }));
}

function closeAgentMenu(focusTrigger = false) {
  const menu = $("agentMenu");
  const trigger = $("agentButton");
  if (!menu || !trigger) return;
  menu.hidden = true;
  trigger.setAttribute("aria-expanded", "false");
  if (focusTrigger) trigger.focus({ preventScroll: true });
}

function renderAgentOptions() {
  const nextCurrent = selectedAgent === "" || state.agents.some(item => item.id === selectedAgent) ? selectedAgent : "";
  selectedAgent = nextCurrent;
  const signature = [
    language,
    nextCurrent,
    state.all,
    showEmptyAgents,
    ...state.agents.map(item => [
      item.id, item.name, item.icon, item.count, item.installed, item.reader, item.allowed, item.mainstream
    ].join(":"))
  ].join("|");
  if (signature !== agentOptionsSignature) {
    const visible = state.agents.filter(item => item.mainstream || item.count > 0);
    renderAgentMenu(visible);
    agentOptionsSignature = signature;
  }
  updateAgentTrigger();
}

function ownerBadge(owner) {
  const badge = node("span", owner, "session-owner");
  badge.title = owner;
  return badge;
}

function sessionRow(session) {
  const row = node("div", null, "row" + (selected === session.key ? " selected" : "") + (picked.has(session.key) ? " picked" : ""));
  row.dataset.key = session.key;

  row.dataset.selectable = String(!!(session.trash || session.transcript));
  if (session.trash || session.transcript) {
    const wrap = node("label", null, "row-check-wrap");
    const check = node("input", null, "row-check");
    check.type = "checkbox";
    check.checked = picked.has(session.key);
    check.setAttribute("aria-label", `${t("bookmark")}: ${session.title || session.id}`);
    check.onclick = event => {
      if (!event.shiftKey) return;
      const rows = selectableRows();
      const from = rows.findIndex(row => row.dataset.key === selectionAnchor);
      const to = rows.indexOf(row);
      if (from >= 0 && to >= 0) selectRange(rows, from, to, !check.checked);
    };
    check.onchange = () => {
      selectionAnchor = session.key;
      if (check.checked) picked.add(session.key);
      else picked.delete(session.key);
      syncPickedState();
    };
    wrap.append(check);
    row.append(wrap);
  } else {
    const slot = node("span", null, "row-check-slot");
    slot.title = t("unavailable");
    row.append(slot);
  }

  const entry = node("button", null, "entry");
  entry.type = "button";
  entry.onclick = event => selectEntry(event, session);
  row.onclick = event => {
    if (isBatchSelectionActive() && event.target === row) selectEntry(event, session);
  };
  const heading = highlighted("h3", session.title || session.id, "row-title");
  heading.title = session.title || session.id;
  entry.append(heading);
  if (state.streaming && !session.last && !session.previewLoaded) {
    entry.append(node("p", "", "row-summary pending-preview"));
    previewObserver.observe(row);
  }
  const summaryText = cleanSummary(session.last);
  if (summaryText) {
    const summary = highlighted("p", summaryText, "row-summary");
    summary.title = summaryText;
    entry.append(summary);
  }
  const meta = node("div", null, "row-meta");
  meta.append(agentBadge(session.agent, agentName(session.agent)));
  if (session.owner) meta.append(ownerBadge(session.owner));
  const time = node("span", activity(session.updated), "row-time");
  time.title = stamp(session.updated);
  meta.append(time);
  entry.append(meta);

  const actions = node("div", null, "row-actions");
  const copy = button("", () => void action("copyID", session.key), !!session.id, "copy", "quick-button quick-copy");
  copy.title = t("copyId");
  copy.setAttribute("aria-label", copy.title);
  const remove = button("", () => void trash([session.key]), !!session.trash, "trash", "quick-button quick-trash", "trashUnavailable");
  remove.title = session.trash ? t("trash") : t("trashUnavailable");
  remove.setAttribute("aria-label", remove.title);
  actions.append(copy, remove);
  row.append(entry, actions);
  return row;
}

// Only visible rows and a small buffer need transcript previews.
const visiblePreviews = new Set();
let previewBusy = false;
let previewTimer;
const previewObserver = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (entry.isIntersecting && entry.target.isConnected) visiblePreviews.add(entry.target);
    else visiblePreviews.delete(entry.target);
  }
  schedulePreviews();
}, { root: $("rows"), rootMargin: "160px" });

function schedulePreviews() {
  clearTimeout(previewTimer);
  if (visiblePreviews.size) previewTimer = setTimeout(fillPreviews, 160);
}

async function fillPreviews() {
  if (previewBusy || !state.streaming || !visiblePreviews.size) return;
  if (listAbort || state.fetching || detailLoading || sweep || busy) return schedulePreviews();
  const current = state;
  const targets = [...visiblePreviews].slice(0, 4);
  for (const el of targets) {
    previewObserver.unobserve(el);
    visiblePreviews.delete(el);
  }
  previewBusy = true;
  try {
    const result = await request("list", {op:"previews", keys:targets.map(el => el.dataset.key)});
    if (state !== current) return;
    for (const item of result.rows || []) {
      const session = current.rows.find(row => row.key === item.key);
      if (session && item.revision === session.revision) { session.last = item.last || ""; session.previewLoaded = true; }
    }
  } catch {
    // An unavailable preview must not block opening the conversation.
  } finally {
    for (const el of targets) {
      const summary = el.querySelector(".pending-preview");
      if (!summary || !el.isConnected) continue;
      const text = cleanSummary(current.rows.find(row => row.key === el.dataset.key)?.last);
      summary.classList.remove("pending-preview");
      summary.title = summary.textContent = text;
    }
    previewBusy = false;
    schedulePreviews();
  }
}

function renderRows({ resetScroll = false } = {}) {
  previewObserver.disconnect();
  visiblePreviews.clear();
  finishSweep(true);
  const rows = $("rows");
  const previousScroll = rows.scrollTop;
  const fragment = document.createDocumentFragment();

  if (!state.rows.length) {
    fragment.append(emptyState("search", t("empty"), t("emptyHint"), "list-empty"));
  } else if (!grouped) {
    const card = node("div", null, "session-list-card");
    for (const session of state.rows) card.append(sessionRow(session));
    fragment.append(card);
  } else {
    const card = node("div", null, "project-list-card");
    const projectLatest = new Map();
    for (const session of state.rows) {
      const project = session.cwd || "";
      const time = session.updated ? new Date(session.updated).getTime() : 0;
      if (time && (!projectLatest.has(project) || time > projectLatest.get(project))) {
        projectLatest.set(project, time);
      }
    }
    const projects = new Map();
    for (const session of state.rows) {
      const project = session.cwd || "";
      if (!projects.has(project)) {
        const group = node("details", null, "project-group");
        group.dataset.project = project;
        group.open = expandedProjects.has(project);
        const info = state.projects?.[project];
        const keys = projectKeys(project);
        const total = info?.total ?? state.rows.filter(item => (item.cwd || "") === project).length;
        const protectedCount = Math.max(0, total - (info?.deletable ?? keys.length));
        const summary = node("summary", null, "project-summary");
        summary.title = project || t("unknown");

        const chevron = node("span", null, "group-chevron");
        chevron.append(icon("chevron-right"));
        const folder = node("span", null, "project-icon");
        folder.append(icon("folder"));
        const copy = node("div", null, "project-copy");
        copy.append(
          node("span", displayProject(project), "project-name"),
          node("span", shortProjectPath(project), "project-path")
        );
        const meta = node("span", null, "project-meta");
        meta.append(
          node("span", format("sessionCount", { count: total }), "group-count"),
          node("span", "·", "group-dot"),
          node("span", activity(projectLatest.get(project) || null), "group-time")
        );

        const actions = node("div", null, "project-actions");
        const selectAll = button("", null, keys.length > 0, "", "project-select", "clearProjectProtected");
        selectAll.dataset.project = project;
        paintProjectSelect(selectAll, keys);
        selectAll.onclick = event => {
          event.preventDefault();
          event.stopPropagation();
          if (!keys.length || busy) return;
          const all = keys.every(key => picked.has(key));
          for (const key of keys) {
            if (all) picked.delete(key);
            else picked.add(key);
          }
          syncPickedState();
        };

        const clear = button(t("clearProject"), null, keys.length > 0, "trash", "project-clear", "clearProjectProtected");
        if (keys.length) {
          clear.title = format("clearProjectHint", { count: keys.length });
          clear.setAttribute("aria-label", format("clearProjectTitle", { project: displayProject(project) }));
        }
        clear.onclick = event => {
          event.preventDefault();
          event.stopPropagation();
          if (keys.length && !busy) void trash(keys, { project, protectedCount });
        };
        actions.append(selectAll, clear);

        summary.append(
          chevron,
          folder,
          copy,
          meta,
          actions
        );
        const body = node("div", null, "group-body");
        group.append(summary, body);
        group.ontoggle = () => {
          if (group.open) expandedProjects.add(project);
          else expandedProjects.delete(project);
        };
        projects.set(project, { group, body });
        card.append(group);
      }
      projects.get(project).body.append(sessionRow(session));
    }
    fragment.append(card);
  }

  rows.replaceChildren(fragment);
  rows.scrollTop = resetScroll ? 0 : previousScroll;
}

function updatePager() {
  if (state.streaming) {
    $("page").textContent = `${state.rows.length} / ${state.total}`;
    $("listCount").textContent = String(state.total);
    $("prev").disabled = true;
    $("next").disabled = state.rows.length >= state.total || !!state.fetching;
    $("next").title = t("more");
    $("next").setAttribute("aria-label", t("more"));
    return;
  }
  $("next").title = t("next");
  $("next").setAttribute("aria-label", t("next"));
  const pages = Math.max(1, Math.ceil(state.total / state.pageSize));
  $("page").textContent = `${page + 1} / ${pages} · ${state.total}`;
  $("prev").disabled = page === 0;
  $("next").disabled = page + 1 >= pages;
  $("listCount").textContent = String(state.total);
}

function render({ resetScroll = false } = {}) {
  updateSourceMode();
  const activeAgents = state.agents.filter(agent => agent.count > 0).length;
  $("summary").textContent = format("summary", { sessions: state.all, agents: activeAgents });
  $("sortTime").classList.toggle("active", !grouped);
  $("sortProject").classList.toggle("active", grouped);
  $("sortTime").setAttribute("aria-pressed", String(!grouped));
  $("sortProject").setAttribute("aria-pressed", String(grouped));
  renderAgentOptions();
  updateBulk();
  renderRows({ resetScroll });
  updatePager();
}

// List responses are plain JSON. Stop at the first change without building
// two large strings (project selections can span thousands of sessions).
function sameListValue(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!sameListValue(a[i], b[i])) return false;
    return true;
  }
  if (Array.isArray(b)) return false;
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  for (const key of keys) if (!Object.hasOwn(b, key) || !sameListValue(a[key], b[key])) return false;
  return true;
}

function nearListEnd() {
  const list = $("rows");
  return list.scrollHeight - list.scrollTop - list.clientHeight < 420;
}

async function appendRemoteRows() {
  if (!state.streaming || listAbort || state.fetching || sweep ||
      state.rows.length >= state.total || searchQuery() || grouped || switchingSource) return;
  const current = state;
  const ticket = listing;
  const memberOffsets = Object.create(null);
  for (const row of current.rows) if (row.owner) memberOffsets[row.owner] = (memberOffsets[row.owner] || 0) + 1;
  current.fetching = true;
  updatePager();
  try {
    const next = await request("list", {op:"stream", agent:selectedAgent, offset:current.rows.length, memberOffsets});
    if (current !== state || ticket !== listing || searchQuery() || sweep) return;
    if (next.warning !== current.warning) return load(true);
    const seen = new Set(current.rows.map(row => row.key));
    if (next.total !== current.total || !next.rows.length || next.rows.some(row => seen.has(row.key))) {
      return load(true);
    }
    rememberCapabilities(next.rows);
    current.rows.push(...next.rows);
    const card = $("rows").querySelector(".session-list-card");
    card.append(...next.rows.map(sessionRow));
    if (picked.size) syncPickedState();
  } catch (error) {
    if (current === state && ticket === listing) setStatus(error.message, "error");
  } finally {
    current.fetching = false;
    if (current === state) updatePager();
  }
}
$("rows").addEventListener("scroll", () => {
  if (state.streaming && nearListEnd()) void appendRemoteRows();
}, {passive:true});

async function load(refresh = false, options = {}) {
  if (switchingSource) return null;
  const ticket = ++listing;
  const openKey = selected;
  listAbort?.abort();
  listAbort = new AbortController();
  if (!options.silent) setStatus(t("loading"), "busy");
  try {
    const requestedQuery = searchQuery();
    const stream = !options.paged && !!selectedSource && !grouped && !requestedQuery && page === 0;
    const { selectedRevision: revision, ...next } = await request("list", {
      key: openKey,
      agent: selectedAgent,
      query: requestedQuery,
      op: stream ? "stream" : "",
      page,
      grouped,
      refresh
    }, listAbort.signal);
    if (ticket !== listing || requestedQuery !== searchQuery() || (sweep && options.silent)) return null;
    displayedQuery = requestedQuery;
    const sameSelection = openKey && selected === openKey;
    const needsDetail = refresh && sameSelection && !detailLoading &&
      (!options.silent || detail?.session.revision !== revision);
    next.streaming = stream && next.pageSize === 16;
    if (options.silent && state.streaming && $("rows").scrollTop > 100) return state;
    if (options.silent && next.streaming && state.streaming && next.total === state.total &&
        next.warning === state.warning && next.rows.every((row, i) => row.key === state.rows[i]?.key && row.revision === state.rows[i]?.revision && row.title === state.rows[i]?.title)) {
      if (needsDetail) await refreshDetail(revision, ticket);
      return state;
    }
    if (options.silent && sameListValue(next, state)) {
      if (needsDetail) await refreshDetail(revision, ticket);
      return state;
    }
    for (const key of capabilities.keys()) if (!picked.has(key)) capabilities.delete(key);
    rememberCapabilities(next.rows);
    state = next;
    const lastPage = Math.max(0, Math.ceil(state.total / state.pageSize) - 1);
    if (page > lastPage) {
      page = lastPage;
      return load(false, options);
    }
    render({ resetScroll: !options.keepScroll });
    setStatus(next.warning || "", next.warning ? "warn" : "neutral");
    const query = searchQuery();
    if (query && !next.total) {
      clearDetail();
    } else if (options.jumpFirst && query && next.rows.length) {
      const needle = query.toLowerCase();
      const best = searchScope() !== "chat" && next.rows.find(row => row.title?.toLowerCase().includes(needle)) || next.rows[0];
      await openSession(best.key);
      $("rows").querySelector(".row.selected")?.scrollIntoView({block:"nearest"});
    } else if (needsDetail) {
      await refreshDetail(revision, ticket);
    } else if (detail && query !== detailSearchQuery) {
      if (searchScope() !== "title" && query && detail.more && next.rows.some(row => row.key === selected)) {
        await openSession(selected, { jumpToSearch: false });
      } else {
        drawDetail({ jumpToSearch: false });
      }
    }
    return next;
  } catch (error) {
    if (ticket === listing && error.name !== "AbortError") setStatus(error.message, "error");
    return null;
  } finally {
    if (ticket === listing) {
      listAbort = null;
      if (state.streaming && nearListEnd()) void appendRemoteRows();
    }
  }
}

function clearDetail() {
  reading++;
  detailAbort?.abort();
  selected = "";
  detail = null;
  detailLoading = false;
  detailError = "";
  drawDetail({ resetScroll: true });
}

async function refreshDetail(revision, ticket) {
  const key = selected;
  detailCache.delete(key);
  if (!revision) {
    clearDetail();
    updateSelection();
    return;
  }
  if (!detail) return openSession(key, { force: true });
  const previous = detail;
  const length = previous.messages.length;
  const query = searchQuery();
  const limit = searchScope() !== "title" && query ? 0 : Math.max(messageBatch(), length + (previous.more ? 0 : messageBatch()));
  const value = await request("detail", { key, limit }, listAbort.signal);
  if (ticket !== listing || detail !== previous || previous.messages.length !== length || query !== searchQuery()) return;

  const panel = $("detail");
  const scrollTop = panel.scrollTop;
  const atEnd = !query && !previous.more && panel.scrollHeight - panel.scrollTop - panel.clientHeight < 32;
  const expanded = [...panel.querySelectorAll(".accordion-panel[open], .collapse-toggle[aria-expanded=true]")]
    .map(el => Number(el.closest(".message").dataset.messageIndex));
  const visible = Number(panel.querySelector(".message-list > .message:last-child")?.dataset.messageIndex ?? -1) + 1;
  const match = currentSearchMatch;
  detail = value;
  drawDetail({ jumpToSearch: false, minimumShown: atEnd ? value.messages.length : visible, match });
  for (const index of expanded) {
    if (previous.messages[index]?.text !== value.messages[index]?.text) continue;
    const card = panel.querySelector(`.message[data-message-index="${index}"]`);
    card?.querySelector(".accordion-panel:not([open]) summary, .collapse-toggle[aria-expanded=false]:not([hidden])")?.click();
  }
  requestAnimationFrame(() => {
    if (detail === value) panel.scrollTop = atEnd ? panel.scrollHeight : scrollTop;
  });
}

function cacheDetail(key, revision, value) {
  detailCache.delete(key);
  // Estimate UTF-16 storage plus message metadata. Cache only the initial page.
  if (value.messages.length > MESSAGE_BATCH) return;
  const bytes = value.messages.reduce((size, msg) => size + 256 + 2 * (msg.text?.length || 0), 0);
  if (bytes > CACHE_BYTES / 2) return;
  let total = bytes;
  for (const entry of detailCache.values()) total += entry.bytes;
  while (total > CACHE_BYTES || detailCache.size >= DETAIL_CACHE_LIMIT) {
    const oldest = detailCache.keys().next().value;
    total -= detailCache.get(oldest).bytes;
    detailCache.delete(oldest);
  }
  detailCache.set(key, { revision, data: value, bytes });
}

async function openSession(key, options = {}) {
  const ticket = ++reading;
  detailAbort?.abort();
  detailAbort = new AbortController();
  const query = searchQuery();
  selected = key;
  updateSelection();
  const currentRow = state.rows.find(item => item.key === key);
  const revision = currentRow?.revision;
  const cached = !options.force ? detailCache.get(key) : null;
  if (cached && !(searchScope() !== "title" && query && cached.data.more) && revision && cached.revision === revision) {
    cacheDetail(key, revision, cached.data);
    detail = { ...cached.data, messages: cached.data.messages.slice() };
    detailLoading = false;
    detailError = "";
    drawDetail({ resetScroll: true, match: options.lastHit ? Infinity : 0, jumpToSearch: options.jumpToSearch !== false });
    return;
  }
  detail = null;
  detailLoading = true;
  detailError = "";
  drawDetail({ resetScroll: true });
  try {
    const value = await request("detail", { key, limit: searchScope() !== "title" && query ? 0 : messageBatch() }, detailAbort.signal);
    if (ticket !== reading) return;
    cacheDetail(key, value.session.revision, value);
    detail = { ...value, messages: value.messages.slice() };
    detailLoading = false;
    drawDetail({ match: options.lastHit ? Infinity : 0, jumpToSearch: options.jumpToSearch !== false });
  } catch (error) {
    if (ticket !== reading) return;
    detail = null;
    detailLoading = false;
    detailError = error.message;
    drawDetail();
  }
}

function safeUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol === "http:" || url.protocol === "https:" || url.protocol === "mailto:") return url.href;
  } catch {
    // Relative and malformed links stay plain text.
  }
  return null;
}

function inlineMarkdown(target, raw) {
  const pattern = /(`[^`\n]+`)|(\[([^\]\n]+)\]\(([^)\n]+)\))|(\*\*[^*\n]+\*\*)|(~~[^~\n]+~~)|(\*[^*\s][^*\n]*?\*)/g;
  const value = String(raw ?? "");
  let cursor = 0;
  let match;
  while ((match = pattern.exec(value))) {
    if (match.index > cursor) appendSearchText(target, value.slice(cursor, match.index));
    const token = match[0];
    if (match[1]) {
      target.append(highlighted("code", token.slice(1, -1), "inline-code"));
    } else if (match[2]) {
      const label = match[3];
      const href = safeUrl(match[4]);
      if (href) {
        const anchor = node("a");
        anchor.href = href;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
        inlineMarkdown(anchor, label);
        target.append(anchor);
      } else {
        appendSearchText(target, token);
      }
    } else if (match[5]) {
      const strong = node("strong");
      inlineMarkdown(strong, token.slice(2, -2));
      target.append(strong);
    } else if (match[6]) {
      const strike = node("del");
      inlineMarkdown(strike, token.slice(2, -2));
      target.append(strike);
    } else if (match[7]) {
      const em = node("em");
      inlineMarkdown(em, token.slice(1, -1));
      target.append(em);
    }
    cursor = pattern.lastIndex;
  }
  if (cursor < value.length) appendSearchText(target, value.slice(cursor));
}

async function copyText(value) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Fall back to a temporary selection when the async clipboard is unavailable.
  }
  const proxy = node("textarea", null, "clipboard-proxy");
  proxy.value = value;
  proxy.setAttribute("readonly", "");
  document.body.append(proxy);
  proxy.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  proxy.remove();
  return ok;
}

function appendCodeBlock(target, languageName, codeText) {
  const wrap = node("div", null, "code-block");
  const head = node("div", null, "code-head");
  head.append(node("span", languageName || t("code"), "code-lang"));
  const copy = node("button", null, "code-copy");
  copy.type = "button";
  const copyLabel = node("span", t("copy"));
  copyLabel.setAttribute("aria-live", "polite");
  copy.append(icon("copy"), copyLabel);
  let feedbackTimer;
  copy.onclick = async () => {
    const ok = await copyText(codeText);
    copyLabel.textContent = ok ? t("copied") : t("copyFailed");
    if (!ok) setStatus(t("copyFailed"), "error");
    clearTimeout(feedbackTimer);
    copy.classList.toggle("copied", ok);
    feedbackTimer = setTimeout(() => {
      copy.classList.remove("copied");
      if (copy.isConnected) copyLabel.textContent = t("copy");
    }, 1400);
  };
  head.append(copy);
  const pre = node("pre");
  const code = node("code");
  appendSearchText(code, codeText);
  pre.append(code);
  wrap.append(head, pre);
  target.append(wrap);
}

function splitTableRow(line) {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  const cells = [];
  let current = "";
  let inCode = false;
  for (let i = 0; i < trimmed.length; i++) {
    const char = trimmed[i];
    if (char === "\\" && trimmed[i + 1] === "|" && !inCode) {
      current += "|";
      i++;
      continue;
    }
    if (char === "`") inCode = !inCode;
    if (char === "|" && !inCode) {
      cells.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current.trim());
  return cells;
}

function isTableDelimiter(line) {
  if (!String(line).includes("|")) return false;
  const cells = splitTableRow(line);
  return cells.length > 0 && cells.every(cell => /^:?-{3,}:?$/.test(cell.trim()));
}

function isTableStart(lines, index) {
  return index + 1 < lines.length && lines[index].includes("|") && isTableDelimiter(lines[index + 1]);
}

function startsBlock(lines, index) {
  const line = lines[index];
  return /^\s*(`{3,}|~{3,})/.test(line)
    || /^\s{0,3}#{1,6}\s+/.test(line)
    || /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/.test(line)
    || /^\s*>/.test(line)
    || /^\s*[-*+]\s+/.test(line)
    || /^\s*\d+[.)]\s+/.test(line)
    || isTableStart(lines, index);
}

function appendTable(target, headerLine, delimiterLine, rows) {
  const delimiterCells = splitTableRow(delimiterLine);
  const headerCells = splitTableRow(headerLine);
  const columnCount = delimiterCells.length;
  const table = node("table", null, "md-table");
  const thead = node("thead");
  const headRow = node("tr");
  for (let column = 0; column < columnCount; column++) {
    const cell = node("th", null, delimiterCells[column].startsWith(":") && delimiterCells[column].endsWith(":")
      ? "align-center"
      : delimiterCells[column].endsWith(":") ? "align-right" : "");
    inlineMarkdown(cell, headerCells[column] ?? "");
    headRow.append(cell);
  }
  thead.append(headRow);
  const tbody = node("tbody");
  for (const rowLine of rows) {
    const row = node("tr");
    const cells = splitTableRow(rowLine);
    for (let column = 0; column < columnCount; column++) {
      const cell = node("td", null, delimiterCells[column].startsWith(":") && delimiterCells[column].endsWith(":")
        ? "align-center"
        : delimiterCells[column].endsWith(":") ? "align-right" : "");
      inlineMarkdown(cell, cells[column] ?? "");
      row.append(cell);
    }
    tbody.append(row);
  }
  table.append(thead, tbody);
  target.append(table);
}

function renderMarkdown(target, raw) {
  const lines = String(raw ?? "").replace(/\r\n?/g, "\n").split("\n");
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) {
      index++;
      continue;
    }

    const fence = line.match(/^\s*(`{3,}|~{3,})(.*)$/);
    if (fence) {
      const marker = fence[1];
      const languageName = fence[2].trim().split(/\s+/)[0] || "";
      const close = new RegExp("^\\s*" + marker[0] + "{" + marker.length + ",}\\s*$");
      index++;
      const codeLines = [];
      while (index < lines.length && !close.test(lines[index])) {
        codeLines.push(lines[index]);
        index++;
      }
      if (index < lines.length) index++;
      appendCodeBlock(target, languageName, codeLines.join("\n"));
      continue;
    }

    if (isTableStart(lines, index)) {
      const headerLine = lines[index];
      const delimiterLine = lines[index + 1];
      const rows = [];
      index += 2;
      while (index < lines.length && lines[index].trim() && lines[index].includes("|")) {
        rows.push(lines[index]);
        index++;
      }
      appendTable(target, headerLine, delimiterLine, rows);
      continue;
    }

    const heading = line.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (heading) {
      const level = Math.min(6, Math.max(3, heading[1].length + 2));
      const el = node("h" + level);
      inlineMarkdown(el, heading[2]);
      target.append(el);
      index++;
      continue;
    }

    if (/^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/.test(line)) {
      target.append(node("hr"));
      index++;
      continue;
    }

    if (/^\s*>/.test(line)) {
      const quoteLines = [];
      while (index < lines.length && /^\s*>/.test(lines[index])) {
        quoteLines.push(lines[index].replace(/^\s*>\s?/, ""));
        index++;
      }
      const quote = node("blockquote");
      inlineMarkdown(quote, quoteLines.join("\n"));
      target.append(quote);
      continue;
    }

    if (/^\s*[-*+]\s+/.test(line)) {
      const list = node("ul");
      while (index < lines.length && /^\s*[-*+]\s+/.test(lines[index])) {
        const item = node("li");
        inlineMarkdown(item, lines[index].replace(/^\s*[-*+]\s+/, ""));
        list.append(item);
        index++;
      }
      target.append(list);
      continue;
    }

    if (/^\s*\d+[.)]\s+/.test(line)) {
      const list = node("ol");
      while (index < lines.length && /^\s*\d+[.)]\s+/.test(lines[index])) {
        const item = node("li");
        inlineMarkdown(item, lines[index].replace(/^\s*\d+[.)]\s+/, ""));
        list.append(item);
        index++;
      }
      target.append(list);
      continue;
    }

    const paragraphLines = [];
    while (index < lines.length && lines[index].trim() && !startsBlock(lines, index)) {
      paragraphLines.push(lines[index]);
      index++;
    }
    if (!paragraphLines.length) {
      paragraphLines.push(line);
      index++;
    }
    const paragraph = node("p");
    inlineMarkdown(paragraph, paragraphLines.join("\n"));
    target.append(paragraph);
  }
}

function roleName(role) {
  return words["role_" + role] ? t("role_" + role) : role;
}

function kindName(kind) {
  return words["kind_" + kind] ? t("kind_" + kind) : kind;
}

function sampleText(value, limit = 120) {
  const flat = String(value || "").replace(/\s+/g, " ").trim();
  return flat.length > limit ? flat.slice(0, limit) + "…" : flat;
}

function previewFromValue(value, depth = 0) {
  if (depth > 4 || value == null) return "";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) {
    return value.map(entry => previewFromValue(entry, depth + 1)).filter(Boolean).join(" ");
  }
  if (typeof value === "object") {
    const keys = ["command", "cmd", "query", "path", "file_path", "pattern", "description", "output", "stdout", "stderr", "text", "content", "message", "error", "result", "inputText", "outputText"];
    for (const key of keys) {
      if (value[key] != null && value[key] !== "") return previewFromValue(value[key], depth + 1);
    }
    return Object.entries(value)
      .filter(([, entry]) => typeof entry === "string" || typeof entry === "number" || typeof entry === "boolean")
      .map(([name, entry]) => `${name}: ${entry}`)
      .join(" · ");
  }
  return "";
}

function compactPreview(message) {
  const raw = String(message.text ?? "");
  let value = raw;
  const trimmed = raw.trim();
  if (trimmed.length < 200000 && (trimmed.startsWith("{") || trimmed.startsWith("["))) {
    try {
      const parsed = JSON.parse(trimmed);
      const extracted = previewFromValue(parsed);
      if (extracted) value = extracted;
    } catch {
      value = raw;
    }
  }
  return sampleText(cleanSummary(value.slice(0, 2048)), 96);
}

function formatToolText(value) {
  const text = String(value ?? "");
  const trimmed = text.trim();
  if (trimmed.length < 200000 && (trimmed.startsWith("{") || trimmed.startsWith("["))) {
    try {
      return JSON.stringify(JSON.parse(trimmed), null, 2);
    } catch {
      return text;
    }
  }
  return text;
}

function contextLabel(text) {
  const raw = String(text ?? "").trim();
  if (/^This session is being continued from a previous conversation/i.test(raw)) {
    return t("conversationSummary");
  }
  if (/^<task-notification[\s>]/i.test(raw)) return t("taskNotificationContext");
  if (/^Available agent types for the Agent tool/i.test(raw)) return t("agentTypesContext");
  if (/^The TodoWrite tool hasn't been used recently/i.test(raw)) return t("todoWriteContext");
  const heading = raw.match(/^#{1,6}\s+(.+?)\s*$/m);
  if (heading) {
    const label = heading[1].replace(/\s+for\s+.*$/i, "").trim();
    if (/^Pi context$/i.test(label)) return t("piContext");
    if (label) return label.length > 96 ? label.slice(0, 96) + "…" : label;
  }
  const tag = raw.match(/^<([a-zA-Z0-9_-]+)[\s>]/);
  if (tag) return tag[1];
  return t("environmentContext");
}

// Store original positions so selection order never changes transcript order.
const pickedMessages = new Map();
let messageOwner;
function chosenMessages() {
  return [...pickedMessages].sort(([a], [b]) => a - b).map(([, msg]) => msg);
}

async function copyMessages(messages) {
  if (!messages.length) return;
  const text = messages.length === 1 ? messages[0].text :
    messages.map(m => roleName(m.role) + "：\n" + m.text).join("\n\n");
  const ok = await copyText(text);
  setStatus(t(ok ? "copied" : "copyFailed"), ok ? "success" : "error");
}

let messageAnchor = -1;
const expandedTurns = new Set();

function pickChat(card, range, checked) {
  const index = Number(card.dataset.messageIndex);
  const list = card.closest(".message-list");
  const rows = [...list.querySelectorAll(".message:not([hidden]):has(.message-check)")];
  const start = rows.findIndex(row => Number(row.dataset.messageIndex) === messageAnchor);
  const end = rows.indexOf(card);
  if (end < 0) return;
  const extend = range && start >= 0 && start !== end;
  if (!extend) messageAnchor = index;
  for (const row of extend ? rows.slice(Math.min(start,end),Math.max(start,end)+1) : [card]) {
    const i = Number(row.dataset.messageIndex);
    const on = extend || checked;
    row.querySelector(".message-check").checked = on;
    if (on) pickedMessages.set(i, detail.messages[i]);
    else pickedMessages.delete(i);
  }
  refreshMessageSelection();
}

// A later assistant text supersedes the previous one, even across page boundaries.
function turnFolder() {
  let last, toggle, earlier, key;
  return (card, message) => {
    if (!chatMessage(message) || !message.text?.trim()) return;
    if (message.role === "user") {
      last = toggle = null;
      return;
    }
    if (last) {
      if (!toggle) {
        key = last.dataset.messageIndex;
        earlier = [];
        toggle = button("", null, true, "chevron", "turn-toggle");
        last.before(toggle);
        const group = earlier, control = toggle, id = key;
        toggle.onclick = () => {
          const show = control.getAttribute("aria-expanded") !== "true";
          if (show) expandedTurns.add(id);
          else expandedTurns.delete(id);
          control.setAttribute("aria-expanded", String(show));
          for (const row of group) {
            row.hidden = !show;
            if (!show && pickedMessages.delete(Number(row.dataset.messageIndex))) {
              row.querySelector(".message-check").checked = false;
            }
          }
          if (!show) refreshMessageSelection();
          if (show) fitMessages(group.map(row => row.querySelector(".message-body")));
          scheduleDetailCheck();
        };
      }
      earlier.push(last);
      if (last.querySelector(".message-check:checked")) expandedTurns.add(key);
      const open = expandedTurns.has(key);
      if (open && toggle.getAttribute("aria-expanded") === "false") for (const row of earlier) row.hidden = false;
      last.hidden = !open;
      toggle.setAttribute("aria-expanded",String(open));
      toggle.replaceChildren(icon("chevron"),node("span",tr("中间回复","Earlier replies")+" · "+earlier.length));
    }
    last = card;
  };
}

const contextMenu = node("div",null,"conversation-menu");
contextMenu.hidden = true;
contextMenu.setAttribute("role","menu");
document.body.append(contextMenu);
function dismissMenu() {
  contextMenu.hidden = true;
  contextMenu.replaceChildren();
}
document.addEventListener("pointerdown",e=>{
  if (!contextMenu.contains(e.target)) dismissMenu();
},true);
window.addEventListener("blur",dismissMenu);
window.addEventListener("resize",dismissMenu);
document.addEventListener("scroll",e=>{
  if (!contextMenu.contains(e.target)) dismissMenu();
},true);
document.addEventListener("keydown",e=>{
  if (contextMenu.hidden) return;
  if (e.key === "Escape") {
    e.preventDefault();
    e.stopImmediatePropagation();
    dismissMenu();
  } else if (["ArrowDown","ArrowUp"].includes(e.key)) {
    e.preventDefault();
    const items = [...contextMenu.querySelectorAll("button:enabled")];
    const i = items.indexOf(document.activeElement);
    items[(i + (e.key==="ArrowDown"?1:-1)+items.length)%items.length]?.focus();
  } else if (e.key==="Tab") dismissMenu();
},true);
document.addEventListener("contextmenu",e=>{
  dismissMenu();
  const row=e.target.closest("#rows .row[data-key]");
  const panel=e.target.closest("#detail");
  if ((!row && !panel) || e.target.closest("input,textarea,a,select,[contenteditable=true]")) return;
  const session=row ? state.rows.find(item=>item.key===row.dataset.key) : detail?.session;
  if (!session) return;
  e.preventDefault();
  const add=(name,fn,enabled=true,glyph="")=>{
    const item=button(name,()=>{dismissMenu();fn();},enabled,glyph,glyph==="trash"?"btn-danger":"btn-ghost");
    item.setAttribute("role","menuitem");
    contextMenu.append(item);
  };
  const card=e.target.closest(".message");
  const text=window.getSelection()?.toString();
  if (text) add(tr("复制选中文字","Copy selection"),()=>copyText(text),true,"copy");
  if (card?.querySelector(".message-check")) {
    const idx=Number(card.dataset.messageIndex);
    const msg=detail.messages[idx];
    add(t("copyMessage"),()=>copyMessages([msg]),true,"copy");
    add(pickedMessages.has(idx)?tr("取消选择","Deselect"):t("pickMessage"),()=>pickChat(card,false,!pickedMessages.has(idx)),true,"select");
  }
  if (panel && pickedMessages.size) add(format("copyPicked",{count:pickedMessages.size}),()=>copyMessages(chosenMessages()),true,"copy");
  if (contextMenu.childElementCount) contextMenu.append(node("hr"));
  const key=session.key;
  if (canOrganize) add(tr("总结标题","Generate title"),()=>summarizeTitles(session),!!session.transcript&&!busy&&!jobReport?.Running,"bot");
  if (canOrganize) add(t("rename"),()=>editTitle(session),true,"edit");
  add(t("resume"),()=>action("resume",key),!!session.canResume,"play");
  add(t("copyCommand"),()=>action("copyResume",key),!!session.resume,"copy");
  add(t("copyId"),()=>action("copyID",key),!!session.id,"copy");
  add(t("reveal"),()=>action("reveal",key),!!session.reveal,"folder");
  contextMenu.append(node("hr"));
  for (const type of ["md","json"]) add(t(type==="md"?"exportMarkdown":"exportJson"),()=>exportTranscript(session,type),!!session.transcript,"download");
  if (canOrganize) add(archiveButton.textContent,()=>moveSessions([key]),!busy,"messages");
  if (session.trash) add(t("trash"),()=>trash([key]),!busy,"trash");
  contextMenu.hidden=false;
  contextMenu.style.left=Math.max(8,Math.min(e.clientX,innerWidth-contextMenu.offsetWidth-8))+"px";
  contextMenu.style.top=Math.max(8,Math.min(e.clientY,innerHeight-contextMenu.offsetHeight-8))+"px";
});

function refreshMessageSelection() {
  if (!pickedMessages.size) messageAnchor = -1;
  $("detail").classList.toggle("selecting-chat",!!pickedMessages.size);
  const bar = $("detail").querySelector(".message-selection");
  if (!bar) return;
  const resized = bar.hidden !== !pickedMessages.size;
  bar.hidden = !pickedMessages.size;
  bar.replaceChildren();
  if (!bar.hidden) bar.append(
    button(format("copyPicked", {count:pickedMessages.size}), () => copyMessages(chosenMessages()), true, "copy", "btn-primary"),
    button(t("cancel"), () => {
      pickedMessages.clear();
      for (const el of $("detail").querySelectorAll(".message-check:checked")) el.checked = false;
      refreshMessageSelection();
    }, true, "", "btn-ghost")
  );
  if (resized) fitMessages();
}

function exportTranscript(session, type) {
  const chosen = session.key === selected ? chosenMessages() : [];
  const dialog = node("dialog", null, "modal export-dialog");
  const panel = node("div", null, "modal-form");
  const note = node("p", t("chatExportHint"), "modal-note");
  const actions = node("div", null, "modal-actions");
  const controller = new AbortController();
  const leave = () => { controller.abort(); closePanel(dialog); };
  actions.append(button(t("cancel"), leave, true, "", "btn-ghost"),
    button(t("exportFull"), () => { leave(); void action("export", session.key, {format:type}); }, true, "", "btn-secondary"),
    button(t("exportChat"), () => save(), true, "", "btn-primary"));
  if (chosen.length) actions.append(button(format("selectedMessages",{count:chosen.length}), () => save(chosen), true, "", "btn-secondary"));
  panel.append(node("h2", t(type === "md" ? "exportMarkdown" : "exportJson"), "modal-title"), note, actions);
  dialog.append(panel);
  document.body.append(dialog);
  dialog.onclose = () => { controller.abort(); dialog.remove(); };
  dialog.showModal();

  async function save(messages) {
    try {
      if (!messages) {
        note.textContent = t("preparingChat");
        for (const b of actions.querySelectorAll("button:not(:first-child)")) b.disabled = true;
        const full = await request("detail", {key:session.key, offset:0, limit:0}, controller.signal);
        if (!dialog.open || controller.signal.aborted) return;
        if (full.more) throw new Error(t("unavailable"));
        messages = full.messages || [];
      }
      const chat = messages.filter(m => chatMessage(m) && m.text?.trim()).map(({role,text}) => ({role,text}));
      if (!chat.length) throw new Error(t("noChat"));
      const content = type === "json" ? JSON.stringify({messages:chat}, null, 2) :
        chat.map(m => "## " + roleName(m.role) + "\n\n" + m.text).join("\n\n") + "\n";
      const name = (session.title || "Magpie").replace(/[^\p{L}\p{N} _-]/gu, "_").slice(0,60);
      downloadFile(name + "-chat." + type, content);
      leave();
    } catch (error) {
      note.textContent = error.message;
      for (const b of actions.querySelectorAll("button")) b.disabled = false;
    }
  }
}

function downloadFile(name, content) {
  const link = node("a");
  link.href = URL.createObjectURL(new Blob([content], {type:"application/octet-stream"}));
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

function messageCard(message, messageIndex = -1) {
  const hasHit = messageHasHit[messageIndex] === true;
  renderingQuery = hasHit ? detailSearchQuery : "";
  try {
    const card = buildMessageCard(message, hasHit);
    card.dataset.messageIndex = String(messageIndex);
    const head = card.querySelector(".message-head");
    if (head && chatMessage(message) && message.text?.trim()) {
      const check = node("input", null, "message-check");
      check.type = "checkbox";
      check.title = t("pickMessage");
      check.setAttribute("aria-label", check.title);
      check.checked = pickedMessages.has(messageIndex);
      check.onclick = event => pickChat(card,event.shiftKey,check.checked);
      card.onmousedown = e => {
        if (e.shiftKey && !e.target.closest("a,button,input")) e.preventDefault();
      };
      card.onclick = e => {
        if (e.target.closest("a,button,input,label,summary,select,textarea") || (!e.shiftKey && window.getSelection()?.toString())) return;
        if (pickedMessages.size || e.shiftKey || e.metaKey || e.ctrlKey) pickChat(card,e.shiftKey,!check.checked);
      };
      head.append(button(t("copyMessage"), () => copyMessages([message]), true, "copy", "btn-ghost icon-only message-copy"), check);
    }
    return card;
  } finally {
    renderingQuery = "";
  }
}

function isSubagentInjected(message) {
  const role = String(message.role || "").toLowerCase();
  const kind = String(message.kind || "").toLowerCase();
  const name = String(message.name || "").toLowerCase();
  const by = String(message.by || "").toLowerCase();
  const isSubagent = role === "subagent" || kind === "subagent" || name === "subagent" || by === "subagent";
  if (!isSubagent) return false;
  const raw = String(message.text ?? "").trim();
  return /^Another language model started to solve this problem/i.test(raw)
    || /^<[a-z0-9_-]+[\s>]/i.test(raw)
    || /^#{1,6}\s+/m.test(raw)
    || /system\s+(?:prompt|instructions)|subagent|guardian\s+review|review\s+the\s+following/i.test(raw.slice(0, 400))
    || raw.length > 260;
}

// Search targets need their marks immediately. Other collapsed blocks only
// need a summary until expanded, even when the full output spans megabytes.
function accordionContent(block, hasHits, renderBody) {
  if (hasHits) {
    renderBody();
    return;
  }
  function onToggle() {
    if (!block.open) return;
    block.removeEventListener("toggle", onToggle);
    renderBody();
  }
  block.addEventListener("toggle", onToggle);
}

function buildMessageCard(message, hasHits) {
  const role = message.role || "context";
  const kind = message.kind || "text";
  const isTool = kind === "tool_use" || kind === "tool_result" || role === "tool";
  const isThinking = kind === "thinking";
  const isSubagentContext = !isTool && isSubagentInjected(message);
  const isContext = ((kind === "context" || role === "context") && !isTool) || isSubagentContext;
  const isCompact = isTool || isThinking;
  const card = node("section", null, `message role-${role}${isCompact || isContext ? " message-compact" : ""}${isContext ? " message-context" : ""}`);

  if (isContext) {
    const block = node("details", null, "context-panel accordion-panel");
    const summary = node("summary", null, "context-summary accordion-summary");
    const hint = node("span", t("clickToExpand"), "context-hint");
    const source = message.name;
    const systemPrompt = ["claude_snapshot", "claude_system", "codex_base"].includes(source);
    const label = systemPrompt || source === "zcode_env" ? t(source) : contextLabel(message.text);
    const detailLabel = isSubagentContext
      ? (label !== t("environmentContext") ? `subagent · ${label}` : "subagent")
      : label;
    let heading = t("contextInstructions");
    if (systemPrompt) heading = t("systemPrompt");
    if (source === "zcode_env") heading = t("environmentContext");
    if (source === "zcode_runtime") heading = t("runtimeReminder");
    summary.append(
      icon("file-text", "accordion-icon"),
      node("span", heading, "accordion-kind"),
      node("span", `(${detailLabel})`, "context-label"),
      hint,
      icon("chevron", "accordion-chevron")
    );
    block.append(summary);
    accordionContent(block, hasHits, () => {
      const body = node("div", null, "message-body accordion-body context-body");
      renderMarkdown(body, String(message.text ?? ""));
      block.append(body);
    });
    block.addEventListener("toggle", () => {
      hint.textContent = block.open ? t("clickToCollapse") : t("clickToExpand");
    });
    card.append(block);
    return card;
  }

  if (isCompact) {
    const block = node("details", null, `${isTool ? "tool-panel" : "thinking-panel"} accordion-panel`);
    const summary = node("summary", null, "tool-summary accordion-summary");
    const accordionIcon = isTool ? "tool" : "info";
    const kindLabel = node("span", kindName(isThinking ? "thinking" : kind), "accordion-kind");
    const name = message.name ? node("span", message.name, "tool-name") : null;
    const preview = node("span", compactPreview(message), "tool-preview");
    const chevron = icon("chevron", "accordion-chevron");
    summary.append(icon(accordionIcon, "accordion-icon"), kindLabel);
    if (name) summary.append(name);
    summary.append(preview, chevron);
    block.append(summary);
    accordionContent(block, hasHits, () => {
      if (isTool) {
        const output = node("pre", null, "tool-output");
        appendSearchText(output, formatToolText(message.text));
        block.append(output);
      } else {
        const body = node("div", null, "message-body accordion-body");
        renderMarkdown(body, String(message.text ?? ""));
        block.append(body);
      }
    });
    card.append(block);
    return card;
  }

  const head = node("div", null, "message-head");
  let iconName = "messages";
  if (role === "user") iconName = "user";
  else if (role === "assistant") iconName = "bot";
  else if (role === "tool") iconName = "tool";
  const avatar = node("span", null, "role-avatar");
  if(role==="user") paintUserAvatar(avatar);
  else if(role==="assistant") paintAssistantAvatar(avatar,String(message.model||detail?.session.model||""));
  else avatar.append(icon(iconName));
  const copy = node("div", null, "role-copy");
  copy.append(node("span", roleName(role), "role-name"));
  const metadata = [];
  if (kind && kind !== "text") metadata.push(kindName(kind));
  if (message.name) metadata.push(message.name);
  if (message.model) metadata.push(message.model);
  if (message.by) metadata.push(message.by);
  if (metadata.length) {
    const meta = node("span", metadata.join(" · "), "role-meta");
    meta.title = meta.textContent;
    copy.append(meta);
  }
  head.append(avatar, copy);

  const raw = String(message.text ?? "");
  const body = node("div", null, "message-body");
  // Keep the full Pi attachment path available for search and selection.
  const attachment = role === "user" && raw.match(/^(?:[─━]{12,}[ \t]*\r?\n)?(\/(?:private\/)?var\/folders\/\S+\/pi-clipboard-[\w-]+\.\w+)(?=\s|$)/);
  if (attachment) {
    const path = node("span", null, "attachment-path");
    const filename = node("bdi");
    appendSearchText(filename, attachment[1]);
    path.append(filename);
    path.title = attachment[1];
    body.append(path);
    renderMarkdown(body, raw.slice(attachment[0].length).trimStart());
  } else {
    renderMarkdown(body, raw);
  }
  const toggle = node("button", null, "collapse-toggle");
  toggle.hidden = true;
  toggle.type = "button";
  toggle.setAttribute("aria-expanded", "false");
  const toggleLabel = node("span", t("expand"));
  toggle.append(toggleLabel, icon("chevron"));
  toggle.onclick = () => {
    const panel = $("detail");
    const collapsed = body.classList.toggle("is-collapsed");
    if (collapsed) {
      const top = panel.querySelector(".detail-sticky").getBoundingClientRect().bottom;
      const y = panel.scrollTop + card.getBoundingClientRect().top - top - 8;
      panel.scrollTo({top: Math.max(0, y), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"});
    }
    toggle.setAttribute("aria-expanded", String(!collapsed));
    toggleLabel.textContent = collapsed ? t("expand") : t("collapse");
  };
  card.append(head, body, toggle);
  return card;
}

// One scroll owner for the conversation. Measure rendered Markdown rather
// than guessing its height from the number of characters or newlines.
const detailSize = new ResizeObserver(() => {
  fitMessages();
  scheduleDetailCheck();
});

function fitMessages(added) {
  const panel = $("detail");
  const sticky = panel.querySelector(".detail-sticky");
  const header = panel.querySelector(".message-head");
  if (!sticky || !header || !panel.clientHeight) return;
  // Reserve the message heading, list inset and bottom padding. Only reserve
  // space for the expand button if the entire message would not fit.
  const available = Math.max(96, panel.clientHeight - sticky.offsetHeight - header.offsetHeight - 22);
  const limit = (available - 34) + "px";
  if (panel.style.getPropertyValue("--preview-height") !== limit)
    panel.style.setProperty("--preview-height", limit);
  const sizes = Array.from(added || panel.querySelectorAll(".message > .message-body"), body =>
    [body, body.scrollHeight > available]);
  for (const [body, long] of sizes) {
    const button = body.nextElementSibling;
    if (!button?.classList.contains("collapse-toggle")) continue;
    button.hidden = !long;
    body.classList.toggle("is-collapsed", long && button.getAttribute("aria-expanded") !== "true");
  }
}

function drawDetail({ resetScroll = false, jumpToSearch = true, minimumShown = 0, match = 0 } = {}) {
  const panel = $("detail");
  const previousScroll = panel.scrollTop;
  if (messageOwner !== selected || !detail) {
    pickedMessages.clear();
    expandedTurns.clear();
    messageAnchor = -1;
  }
  panel.classList.toggle("selecting-chat",!!pickedMessages.size);
  messageOwner = selected;
  for (const [i, m] of pickedMessages) {
    const current = detail?.messages?.[i];
    if (!current || !chatMessage(current) || current.role !== m.role || current.text !== m.text) pickedMessages.delete(i);
  }
  loadMoreMessages = null;
  detailSize.disconnect();
  panel.replaceChildren();
  let searchTarget = null;
  detailSearchMatches = [];
  messageHasHit = [];
  detailSearchQuery = "";
  currentSearchMatch = 0;
  searchNavigator = null;
  updateSearchNav();
  const focusSearchMark = (mark, scroll) => {
    if (!mark) return;
    panel.querySelectorAll("mark.search-hit-current").forEach(item => item.classList.remove("search-hit-current"));
    mark.classList.add("search-hit-current");
    if (!scroll) return;
    mark.closest("details.accordion-panel, details.tool-panel")?.setAttribute("open", "");
    const collapsedBody = mark.closest(".message-body.is-collapsed");
    if (collapsedBody) collapsedBody.closest(".message")?.querySelector(".collapse-toggle")?.click();
    requestAnimationFrame(() => {
      if (!mark.isConnected || !mark.classList.contains("search-hit-current")) return;
      if (mark.closest(".detail-sticky")) {
        panel.scrollTop = 0;
        mark.scrollIntoView({block:"nearest", inline:"center"});
      } else {
        mark.scrollIntoView({block:"center", inline:"center"});
        const bottom = panel.querySelector(".detail-sticky")?.getBoundingClientRect().bottom;
        if (bottom && mark.getBoundingClientRect().top < bottom)
          panel.scrollTop -= bottom - mark.getBoundingClientRect().top + 16;
      }
      if (detailSearchMatches.length) {
        setStatus(format("searchMatchLocated", {
          current: currentSearchMatch + 1,
          total: detailSearchMatches.length
        }), "neutral");
      }
    });
  };

  if (detailLoading) {
    const loading = node("div", null, "detail-loading");
    loading.append(node("div", null, "spinner"), node("span", t("loading")));
    panel.append(loading);
  } else if (detailError) {
    const failed = emptyState("info", t("loadFailed"), detailError, "detail-empty");
    failed.append(button(t("retry"), () => selected && void openSession(selected), true, "refresh", "btn-secondary"));
    panel.append(failed);
  } else if (!detail) {
    panel.append(emptyState("messages", t("selectTitle"), t("select"), "detail-empty selection-prompt"));
    updateBulk();
  } else {
    const session = detail.session;
    const content = node("div", null, "detail-content");
    if (panel.dataset.session !== session.key) {
      panel.dataset.session = session.key;
      content.classList.add("session-enter");
    }
    const sticky = node("header", null, "detail-sticky");

    const kicker = node("div", null, "detail-kicker");
    kicker.append(agentBadge(session.agent, agentName(session.agent)));
    if (session.owner) kicker.append(ownerBadge(session.owner));
    if (session.model) {
      const model = node("span", session.model, "model-pill");
      model.title = session.model;
      kicker.append(model);
    }
    const activityWrap = node("span", null, "activity-text");
    activityWrap.append(icon("clock"), node("span", activity(session.updated)));
    const stickyId = node("span", session.id, "sticky-id mono");
    stickyId.title = session.id;

    const titleNode = highlighted("h2", session.title || session.id, "detail-title");

    const metaLine = node("div", null, "detail-meta-line");
    const createdNode = node("span", format("createdOn", { time: shortStamp(session.created) }), "detail-meta-created");
    createdNode.title = stamp(session.created);
    metaLine.append(createdNode);
    if (session.cwd) {
      metaLine.append(node("span", "·", "detail-meta-sep"));
      const cwdNode = node("span", null, "detail-meta-cwd");
      cwdNode.title = session.cwd;
      cwdNode.append(
        node("span", `${t("cwd")}: `, "detail-meta-key"),
        node("span", compactCwd(session.cwd), "detail-meta-path")
      );
      metaLine.append(cwdNode);
    }

    const actions = node("div", null, "action-bar");
    const divider = node("span", null, "action-divider");
    divider.setAttribute("aria-hidden", "true");
    const exportMd = button("MD", () => exportTranscript(session, "md"), !!session.transcript, "download", "btn-ghost btn-compact-label", "exportUnavailable");
    if (session.transcript) { exportMd.title = t("exportMarkdown"); exportMd.setAttribute("aria-label", t("exportMarkdown")); }
    const exportJson = button("JSON", () => exportTranscript(session, "json"), !!session.transcript, "code", "btn-ghost btn-compact-label", "exportUnavailable");
    if (session.transcript) { exportJson.title = t("exportJson"); exportJson.setAttribute("aria-label", t("exportJson")); }
    const mode = node("label", null, "switch chat-only");
    mode.title = t("chatOnlyHint");
    const toggle = node("input");
    toggle.type = "checkbox";
    toggle.checked = chatOnly;
    toggle.setAttribute("role", "switch");
    toggle.onchange = () => {
      const wasScrolled = panel.scrollTop > 0;
      const top = sticky.getBoundingClientRect().bottom;
      const anchor = [...content.querySelectorAll(".message")].find(el =>
        el.getBoundingClientRect().bottom > top && (!toggle.checked ||
          el.matches(".role-user:not(.message-compact), .role-assistant:not(.message-compact)")));
      const index = Number(anchor?.dataset.messageIndex || 0);
      const offset = anchor ? Math.min(0, anchor.getBoundingClientRect().top - top) : 0;
      chatOnly = toggle.checked;
      if (sourceInfo.viewer) {
        try { localStorage.setItem(chatPreference, String(chatOnly)); } catch {}
      } else savePreference({ chatOnly });
      drawDetail({ jumpToSearch: false, minimumShown: index + 1, resetScroll: true });
      let target = panel.querySelector(`.message[data-message-index="${index}"]`);
      while (target?.hidden) target = target.nextElementSibling;
      if (target && wasScrolled) panel.scrollTop += target.getBoundingClientRect().top - panel.querySelector(".detail-sticky").getBoundingClientRect().bottom - offset;
      panel.querySelector(".chat-only input")?.focus({ preventScroll: true });
    };
    mode.append(toggle, node("span", null, "switch-track"), node("span", t("chatOnly")));
    actions.append(
      button(t("resume"), () => void action("resume", session.key), !!session.canResume, "play", "btn-primary", "resumeUnavailable"),
      button(t("copyCommand"), () => void action("copyResume", session.key), !!session.resume, "copy", "btn-secondary", "resumeUnavailable"),
      divider,
      button(t("copyId"), () => void action("copyID", session.key), !!session.id, "copy", "btn-ghost icon-only", "unavailable"),
      button(t("rename"), () => editTitle(session), canOrganize, "edit", "btn-ghost icon-only", "renameUnavailable"),
      button(t("reveal"), () => void action("reveal", session.key), !!session.reveal, "folder", "btn-ghost icon-only", "revealUnavailable"),
      exportMd,
      exportJson, mode,
      button(t("trash"), () => void trash([session.key]), !!session.trash, "trash", "btn-danger icon-only", "trashUnavailable")
    );
    titleNode.title = titleNode.textContent;
    const heading = node("div", null, "detail-heading");
    heading.append(titleNode, activityWrap);
    kicker.append(metaLine, stickyId);
    const selection = node("div", null, "message-selection");
    selection.hidden = true;
    sticky.append(heading, kicker, actions, selection);
    content.append(sticky);
    const query = searchQuery();
    detailSearchQuery = query;
    detailScope = searchScope();
    const needle = detailScope === "title" ? "" : query.toLowerCase();
    const marks = [...titleNode.querySelectorAll("mark.search-hit")];
    detailSearchMatches = marks.map(() => -1);
    // Only count marks produced by the renderer, excluding hidden Markdown URLs.
    // Beyond the initial batch, inspect only potential hits, without retaining their DOM.
    if (needle) {
      for (const [i, msg] of (detail.messages || []).entries()) {
        if ((detailScope === "chat" && !chatMessage(msg)) || !visibleMessage(msg) || !String(msg.text ?? "").toLowerCase().includes(needle)) continue;
        messageHasHit[i] = true;
      }
    }
    let ensureRendered = () => {};
    if (!detail.messages?.length) {
      content.append(emptyState(
        session.transcript ? "messages" : "info",
        t(session.transcript ? "messagesEmpty" : "noTranscript"),
        t(session.transcript ? "messagesEmptyHint" : "noTranscriptHint"),
        "detail-empty"
      ));
    } else {
      const messages = node("div", null, "message-list");
      content.append(messages);
      const fold = chatOnly && !needle ? turnFolder() : null;
      let shown = 0;
      let loadingBatch = false;
      const current = detail;
      const more = button(t("more"), fetchMore, true, "messages", "btn-secondary load-more");
      async function fetchMore() {
        if (loadingBatch || more.hidden) return;
        loadingBatch = true;
        more.disabled = true;
        try {
          if (shown >= current.messages.length && current.more) {
            const next = await request("detail", {
              key: session.key, offset: shown, limit: messageBatch()
            }, detailAbort.signal);
            if (current !== detail || !more.isConnected) return;
            if (next.more && !next.messages.length) throw new Error(t("unavailable"));
            current.messages.push(...next.messages);
            current.more = next.more;
          }
          appendMessages();
          if (!more.hidden) setStatus(format("loadedMore", { shown }), "neutral");
        } catch (error) {
          if (error.name !== "AbortError" && more.isConnected) setStatus(error.message, "error");
        } finally {
          loadingBatch = false;
          more.disabled = false;
        }
      }
      function appendMessages() {
        const end = Math.min(shown + MESSAGE_BATCH, current.messages.length);
        const batch = document.createDocumentFragment();
        for (; shown < end; shown++) {
          if (!visibleMessage(current.messages[shown])) continue;
          const card = messageCard(current.messages[shown], shown);
          if (needle && messageHasHit[shown]) {
            for (const hit of card.querySelectorAll("mark.search-hit")) {
              if (shown < MESSAGE_BATCH) detailSearchMatches.push(shown);
              marks.push(hit);
            }
          }
          fold?.(card,current.messages[shown]);
          batch.append(card);
        }
        const added = messages.isConnected ? batch.querySelectorAll(".message > .message-body") : null;
        messages.append(batch);
        if (added?.length) fitMessages(added);
        more.hidden = shown >= current.messages.length && !current.more;
        if (more.hidden) {
          loadMoreMessages = null;
          if (!messages.childElementCount) messages.append(node("p", t("noChat"), "chat-empty"));
        } else {
          // A whole batch can be hidden by chat-only mode. No new scroll
          // event fires in that case, so check the remaining distance again.
          scheduleDetailCheck();
        }
      }
      appendMessages();
      for (let i = shown; i < messageHasHit.length; i++) {
        if (!messageHasHit[i]) continue;
        const count = messageCard(current.messages[i], i).querySelectorAll("mark.search-hit").length;
        for (let n = 0; n < count; n++) detailSearchMatches.push(i);
      }
      ensureRendered = index => {
        while (index >= shown && shown < current.messages.length) appendMessages();
      };
      if (!more.hidden) loadMoreMessages = fetchMore;
      content.append(more);
    }
    panel.append(content);
    detailSize.observe(panel);
    detailSize.observe(sticky);
    if (pickedMessages.size) refreshMessageSelection();
    else fitMessages();
    const total = detailSearchMatches.length;
    currentSearchMatch = Math.min(match, Math.max(0, total - 1));
    ensureRendered(Math.max(minimumShown - 1, detailSearchMatches[currentSearchMatch] ?? -1));
    searchNavigator = delta => {
      if (!query || detailScope !== searchScope() || query !== searchQuery()) return;
      const next = currentSearchMatch + delta;
      if ((next < 0 || next >= total) && state.total > 1) return adjacentResult(delta);
      if (!total) return;
      currentSearchMatch = (next + total) % total;
      ensureRendered(detailSearchMatches[currentSearchMatch]);
      focusSearchMark(marks[currentSearchMatch], true);
      updateSearchNav();
    };
    searchTarget = marks[currentSearchMatch];
    if (searchTarget) focusSearchMark(searchTarget, jumpToSearch);
    updateSearchNav();
  }

  panel.scrollTop = resetScroll ? 0 : previousScroll;
}

function ask(title, initial, note = "", permanent = false) {
  return new Promise(resolve => {
    const dialog = node("dialog", null, "modal");
    const form = node("form", null, "modal-form");
    form.method = "dialog";
    const heading = node("h2", title, "modal-title");
    const hasField = initial != null;
    let field = null;
    if (hasField) {
      field = node("input", null, "modal-input");
      field.value = initial;
      field.required = true;
      field.maxLength = 300;
      field.setAttribute("aria-label", title);
    }
    const actionRow = node("div", null, "modal-actions");
    const cancel = button(t("cancel"), () => dialog.close("cancel"), true, "", "btn-ghost");
    const accept = button(t(permanent ? "permanentAction" : note ? "deleteAction" : "accept"), null, true, "", note ? "btn-danger" : "btn-primary");
    accept.type = "submit";
    actionRow.append(cancel, accept);
    form.onsubmit = event => {
      event.preventDefault();
      dialog.close("accept");
    };
    form.append(heading);
    if (note) form.append(node("p", note, permanent ? "modal-note permanent-note" : "modal-note"));
    if (field) form.append(field);
    form.append(actionRow);
    dialog.append(form);
    document.body.append(dialog);
    dialog.onclose = () => {
      resolve(dialog.returnValue === "accept" ? (field ? field.value : true) : null);
      dialog.remove();
    };
    dialog.showModal();
    field?.select();
  });
}

async function action(op, key, args = {}) {
  if (busy) return false;
  busy = true;
  renderSources();
  updateBulk();
  try {
    const result = await request("action", { op, key, terminal: $("terminal").value, ...args });
    if (result.text != null && !await copyText(result.text)) throw new Error(t("copyFailed"));
    if (result.filename) downloadFile(result.filename, result.content);
    if (op !== "deletePermanent") setStatus(result.path ? `${t("done")} · ${result.path}` : t("done"), "success");
    if (op === "rename") {
      detailCache.delete(key);
      await load(true, { keepScroll: true });
    }
    return true;
  } catch (error) {
    setStatus(error.message, "error");
    return false;
  } finally {
    busy = false;
    renderSources();
    updateBulk();
  }
}

async function trash(keys, options = {}) {
  const unique = [...new Set(keys.filter(Boolean))];
  if (!unique.length || busy) return;
  const project = options.project;
  const zcodeCount = unique.filter(key => (selectedGroup ? key.split("/").slice(2).join("/") : key).startsWith("zcode:")).length;
  let note = "";
  if (zcodeCount) {
    note = t("zcodeBackup");
    if (zcodeCount < unique.length) note += t("otherFiles");
  }
  let confirmation = format(zcodeCount ? "deleteSessions" : "confirmTrashCount", { count: unique.length });
  if (project != null) {
    const name = displayProject(project);
    confirmation = format(zcodeCount ? "deleteProjectSessions" : "clearProjectConfirm", { count: unique.length, project: name });
    if (options.protectedCount > 0) {
      confirmation += format("clearProjectKeep", { count: options.protectedCount });
    }
  }
  if (selectedGroup) {
    if (sourceInfo.viewer || state.readOnly || (selectedSource && !state.remoteTrash)) return;
    const owners = [...new Set(unique.map(key => key.split("/")[1]))];
    note = [selectedGroup.name, selectedSource && selectedGroup.key, owners.join("、"), note].filter(Boolean).join(" · ");
  } else if (selectedSource) {
    const server = sourceInfo.servers.find(item => item.id === selectedSource);
    if (!server || !state.remoteTrash || sourceInfo.viewer) return;
    note = [server.alias, selectedAccount + "@" + serverAddress(server), note].filter(Boolean).join(" · ");
  }
  // Freeze the plan before opening the dialog. Never retry a failed trash as rm.
  const ownerOf = key => selectedGroup ? key.split("/")[1] : selectedAccount;
  const permanentKeys = selectedSource ? unique.filter(key => selectedGroup
    ? state.permanentUsers?.includes(ownerOf(key)) : state.permanentOnly) : [];
  const permanentUsers = [...new Set(permanentKeys.map(ownerOf))];
  const count = permanentKeys.length;
  const rest = unique.length - count;
  if (count) {
    confirmation = format("permanentConfirm", { count });
    note += "\n" + format("permanentWarning", { count, users: permanentUsers.join("、") });
    if (rest) note += "\n" + format("confirmTrashCount", { count: rest });
    if (project != null) note += "\n" + displayProject(project);
  }
  const prior = [selectedSource, selectedAccount, selectedGroup];
  if (!await ask(confirmation, null, note, count > 0) || prior[0] !== selectedSource ||
      prior[1] !== selectedAccount || prior[2] !== selectedGroup) return;
  const previousTone = statusTone;
  const succeeded = await action(count ? "deletePermanent" : "trash", "", { keys: unique, permanentUsers });
  if (succeeded) {
    for (const key of unique) {
      picked.delete(key);
      detailCache.delete(key);
    }
    if (batchMode) setBatchMode(false);
    if (unique.includes(selected)) {
      clearDetail();
    }
    await load(true, { keepScroll: true });
    const success = project != null
      ? format("clearProjectSuccess", { count: unique.length, project: displayProject(project) })
      : format("trashSuccess", { count: unique.length });
    if (count) {
      const moved = rest ? " · " + format("trashSuccess", { count: rest }) : "";
      setStatus(format("permanentDone", { count }) + moved, "permanent");
    } else setStatus(zcodeCount ? t("zcodeDeleted") : success, "success");
  } else {
    const message = statusMessage;
    const tone = statusTone || previousTone;
    await load(true, { keepScroll: true });
    setStatus(message, tone);
  }
  updateBulk();
}

function savePreference(update) {
  if (sourceInfo.viewer) return;
  void request("preferences", update).catch(error => setStatus(error.message, "error"));
}

function closeSettings(focusTrigger = false) {
  const popover = $("settingsPopover");
  if (!popover || popover.hidden) return;
  popover.hidden = true;
  $("settingsButton").setAttribute("aria-expanded", "false");
  if (focusTrigger) $("settingsButton").focus({ preventScroll: true });
}

$("settingsButton").onclick = () => {
  closeSourceMenu();
  const popover = $("settingsPopover");
  popover.hidden = !popover.hidden;
  $("settingsButton").setAttribute("aria-expanded", String(!popover.hidden));
  if (!popover.hidden) requestAnimationFrame(() => popover.querySelector("input, select")?.focus({ preventScroll: true }));
};
$("batchButton").onclick = () => {
  setBatchMode(!batchMode);
};
$("lang").onchange = () => {
  language = $("lang").value;
  savePreference({ language });
  labels();
};
$("terminal").onchange = () => savePreference({ terminal: $("terminal").value });
$("searchPrev").onclick = () => searchNavigator?.(-1);
$("searchNext").onclick = () => searchNavigator?.(1);
$("filters").onsubmit = event => {
  event.preventDefault();
  clearTimeout($("query").timer);
  const query = searchQuery();
  if (query && detail && detailSearchQuery === query && searchNavigator) {
    searchNavigator?.(event.shiftKey ? -1 : 1);
    return;
  }
  page = 0;
  void load(false, { jumpFirst: true });
};
document.addEventListener("keydown", event => {
  if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "a" &&
      !event.target.closest("input, textarea, select, [contenteditable=true], #detail, #settingsPopover, #sourceMenu, #agentMenu") &&
      !document.querySelector("dialog[open]") && !window.getSelection()?.toString() && state.total) {
    event.preventDefault();
    if (!event.repeat) void selectAllMatches();
    return;
  }
  if (event.key === "Escape" && !$("settingsPopover").hidden) {
    event.preventDefault();
    closeSettings(true);
    return;
  }
  if (event.key === "Escape" && pickedMessages.size && !document.querySelector("dialog[open]")) {
    $("detail").querySelector(".message-selection button:last-child")?.click();
    return;
  }
  if (event.key === "Escape" && isBatchSelectionActive() && $("sourceMenu").hidden && $("agentMenu").hidden && !document.querySelector("dialog[open]")) {
    if (sweep?.active) finishSweep(true);
    else setBatchMode(false);
    return;
  }
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "g" && searchQuery() && detailSearchMatches.length) {
    event.preventDefault();
    searchNavigator?.(event.shiftKey ? -1 : 1);
  }
});
$("agentButton").onclick = () => {
  if ($("agentMenu").hidden) openAgentMenu();
  else closeAgentMenu(true);
};
$("agentButton").onkeydown = event => {
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    openAgentMenu();
  } else if (event.key === "Escape") {
    closeAgentMenu(true);
  }
};
$("agentMenu").onkeydown = event => {
  const options = [...$("agentMenu").querySelectorAll(".agent-option, .agent-menu-toggle")];
  const active = options.indexOf(document.activeElement);
  if (event.key === "ArrowDown") {
    event.preventDefault();
    options[Math.min(options.length - 1, active + 1)]?.focus();
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    options[Math.max(0, active - 1)]?.focus();
  } else if (event.key === "Home") {
    event.preventDefault();
    options[0]?.focus();
  } else if (event.key === "End") {
    event.preventDefault();
    options[options.length - 1]?.focus();
  } else if (event.key === "Escape") {
    event.preventDefault();
    closeAgentMenu(true);
  } else if (event.key === "Tab") {
    closeAgentMenu(false);
  }
};
document.addEventListener("pointerdown", event => {
  const picker = $("agentPicker");
  if (picker && !$("agentMenu").hidden && !picker.contains(event.target)) closeAgentMenu(false);
  const settings = document.querySelector(".settings-wrap");
  if (settings && !$("settingsPopover").hidden && !settings.contains(event.target)) closeSettings(false);
  if (!$("sourceMenu").hidden && !$("sourceMenu").contains(event.target) && !$("sourceButton").contains(event.target)) closeSourceMenu();
});
document.addEventListener("focusin", event => {
  const picker = $("agentPicker");
  if (picker && !$("agentMenu").hidden && !picker.contains(event.target)) closeAgentMenu(false);
  if (!$("sourceMenu").hidden && !$("sourceMenu").contains(event.target) && !$("sourceButton").contains(event.target)) closeSourceMenu();
});
$("searchScope").onchange = () => {
  clearTimeout($("query").timer);
  labelSearchScope();
  $("query").focus();
  if (!searchQuery() && !displayedQuery && !listAbort) return;
  page = 0;
  clearDetail();
  void load(false, { jumpFirst: !isBatchSelectionActive() });
};
$("query").onkeydown = event => {
  if (event.key === "Enter" && !event.isComposing && event.shiftKey && searchQuery() && detailSearchQuery === searchQuery()) {
    event.preventDefault();
    searchNavigator?.(-1);
  }
};
$("query").oninput = () => {
  updateSearchNav();
  clearTimeout($("query").timer);
  $("query").timer = setTimeout(() => {
    page = 0;
    void load(false, { jumpFirst: !isBatchSelectionActive() });
  }, searchScope() === "title" ? 120 : 250);
};
$("sortTime").onclick = () => {
  grouped = false;
  page = 0;
  void load();
};
$("sortProject").onclick = () => {
  grouped = true;
  page = 0;
  void load();
};
$("refresh").onclick = () => void load(true, { keepScroll: true });
$("prev").onclick = () => {
  if (page > 0) {
    page--;
    void load();
  }
};
$("next").onclick = () => {
  if (state.streaming) return void appendRemoteRows();
  const pages = Math.max(1, Math.ceil(state.total / state.pageSize));
  if (page + 1 < pages) {
    page++;
    void load();
  }
};
$("bulk").onclick = () => void trash([...picked]);

let detailScrollFrame = 0;
function scheduleDetailCheck() {
  if (detailScrollFrame) return;
  detailScrollFrame = requestAnimationFrame(() => {
    detailScrollFrame = 0;
    if (!loadMoreMessages) return;
    const panel = $("detail");
    if (panel.scrollHeight - panel.scrollTop - panel.clientHeight <= (selectedSource ? 600 : 220)) loadMoreMessages();
  });
}
$("detail").addEventListener("scroll", scheduleDetailCheck, {passive:true});

let lastHistoryCheck = 0;
function checkHistory() {
  if (!sweep && $("auto").checked && !busy && !switchingSource && !listAbort && !document.hidden) {
    const now = performance.now();
    if (state.fetching || (selectedSource && (previewBusy || detailLoading || (state.streaming && $("rows").scrollTop > 100)))) return;
    if (now - lastHistoryCheck < (selectedSource ? 30000 : 1000)) return;
    lastHistoryCheck = now;
    void load(true, { keepScroll: true, silent: true });
  }
}

function serverAddress(server) {
  const host = server.host.includes(":") ? `[${server.host}]` : server.host;
  return server.port === 22 ? host : `${host}:${server.port}`;
}

function sourceLabel() {
  if (selectedGroup) return selectedGroup.name + " · " + t("allUsers");
  const server = sourceInfo.servers.find(item => item.id === selectedSource);
  const name = server ? (server.alias || serverAddress(server)) : t("localShort");
  const account = selectedAccount || (server ? server.user : sourceInfo.current.name);
  return account ? `${name} · ${account}` : name;
}

function renderSources() {
  const trigger = $("sourceButton");
  $("sourceButtonLabel").textContent = sourceLabel();
  trigger.disabled = busy || switchingSource;
  if (trigger.disabled) closeSourceMenu();
  $("sourceMenu").setAttribute("aria-label", t("source"));
  $("serviceSettingsButton").closest(".server-settings").hidden = !!sourceInfo.viewer;
  $("settingsAddServer").disabled = !sourceInfo.canAddServer || busy || switchingSource;
  $("serviceSettingsButton").disabled = busy || switchingSource;
  $("serverSetupHint").hidden = sourceInfo.canAddServer;

  const rows = [];
  for (const [key, group] of serverGroups()) {
    if (key === "@local") continue;
    const panel = node("details", null, "server-settings-group");
    panel.open = !collapsedSettings.has(key);
    panel.ontoggle = () => {
      if (panel.isConnected) panel.open ? collapsedSettings.delete(key) : collapsedSettings.add(key);
    };
    const heading = node("summary", group.name + " · " + group.logins.length);
    heading.title = key;
    panel.append(heading);
    for (const server of group.logins) {
      const row = node("div", null, "server-settings-row");
      const label = node("span", server.user, "server-settings-name");
      label.title = server.user + "@" + serverAddress(server);
      row.append(label,
        button(t("sshEdit"), () => void addServer(server), !busy && !switchingSource, "edit", "btn-ghost icon-only"),
        button(t("removeServer"), () => void removeServer(server.id),
        !busy && !switchingSource, "trash", "btn-ghost icon-only"));
      panel.append(row);
    }
    rows.push(panel);
  }
  $("serverSettingsRows").replaceChildren(...rows);
  updateSourceMode();
  if (!$("sourceMenu").hidden) renderSourceMenu();
}

const accountUpdated = new Map();
const changedSources = new Set();
let accountFrame = 0;
function scheduleAccountPaint(source) {
  if ($("sourceMenu").hidden) return;
  changedSources.add(source);
  if (!accountFrame) accountFrame = requestAnimationFrame(() => {
    accountFrame = 0;
    if (!$("sourceMenu").hidden) renderSourceMenu(changedSources);
    changedSources.clear();
  });
}

function invalidateAccounts(source) {
  for (const map of [sourceAccountCache, sourceAccountErrors, accountUpdated, sourceAccountRequests]) {
    if (source === undefined) map.clear();
    else map.delete(source);
  }
}

function loadSourceAccounts(source) {
  const cached = sourceAccountCache.get(source);
  if (cached && Date.now() - accountUpdated.get(source) < 60000) return Promise.resolve(cached);
  const login = sourceInfo.servers.find(item => item.id === source);
  if (login && sourceInfo.disconnected?.includes(source)) return Promise.resolve([]);
  if (/\/bin\/reader-v(?:025|031|032(?:-search)?|033(?:-fts|-org|-title)?)$/.test(login?.binary)) return Promise.resolve([{name:login.user}]);
  if (!source && !sourceInfo.multiUser) return Promise.resolve([sourceInfo.current]);
  if (sourceAccountRequests.has(source)) return sourceAccountRequests.get(source);
  sourceAccountErrors.delete(source);
  const pending = request("accounts", { source }).then(accounts => {
    if (sourceAccountRequests.get(source) !== pending) return accounts;
    accountUpdated.set(source, Date.now());
    if (sourceInfo.disconnected?.includes(source)) sourceInfo.disconnected = sourceInfo.disconnected.filter(id => id !== source);
    sourceAccountCache.set(source, accounts);
    return accounts;
  }).catch(error => {
    if (sourceAccountRequests.get(source) === pending) sourceAccountErrors.set(source, error.message);
    throw error;
  }).finally(() => {
    if (sourceAccountRequests.get(source) !== pending) return;
    sourceAccountRequests.delete(source);
    scheduleAccountPaint(source);
  });
  sourceAccountRequests.set(source, pending);
  return pending;
}

const collapsedServers = new Set();
const collapsedSettings = new Set();
function serverGroups() {
  const groups = new Map([["@local", { name: t("localServer"), logins: [{id:"", user:sourceInfo.current.name}] }]]);
  for (const server of sourceInfo.servers) {
    const key = serverAddress(server).toLowerCase();
    if (!groups.has(key)) groups.set(key, {name: server.alias || serverAddress(server), logins: []});
    groups.get(key).logins.push(server);
  }
  return groups;
}

function renderSourceMenu(changed = null) {
  const menu = $("sourceMenu");
  const focused = menu.contains(document.activeElement) ? document.activeElement.dataset.option : undefined;
  const existing = new Map([...menu.querySelectorAll(".source-menu-group")].map(el => [el.dataset.group, el]));
  const content = [];
  for (const [key, group] of serverGroups()) {
    if (changed && !group.logins.some(login => changed.has(login.id))) continue;
    const section = existing.get(key) || node("div", null, "source-menu-group");
    section.dataset.group = key;
    content.push(section);
    section.setAttribute("role", "group");
    section.setAttribute("aria-label", group.name);
    const header = section.firstElementChild || node("div", null, "source-group-header");
    const heading = header.firstElementChild || node("button", null, "source-menu-heading");
    const toggle = header.lastElementChild || node("button", null, "source-group-toggle");
    if (!header.firstElementChild) header.append(heading, toggle);
    heading.type = "button";
    heading.dataset.option = "group:" + key;
    const active = selectedGroup?.key === key;
    heading.setAttribute("role", "menuitemradio");
    heading.setAttribute("aria-checked", String(active));
    toggle.type = "button";
    toggle.dataset.option = "toggle:" + key;
    toggle.title = t("toggleUsers");
    toggle.setAttribute("aria-label", group.name + " · " + t("toggleUsers"));
    toggle.setAttribute("aria-expanded", String(!collapsedServers.has(key)));
    const name = node("span", group.name);
    heading.title = (key === "@local" ? group.name : key) + " · " + t("allUsers");
    heading.setAttribute("aria-label", group.name + " · " + t("allUsers"));
    const indicator = icon("chevron-right");
    indicator.classList.add("group-indicator");
    const waiting = group.logins.some(login => sourceAccountRequests.has(login.id) && !sourceAccountCache.has(login.id));
    heading.setAttribute("aria-busy", String(waiting));
    heading.replaceChildren(icon("server"), name);
    if (active) heading.append(icon("check"));
    if (!toggle.firstElementChild) toggle.append(indicator);
    heading.onclick = () => {
      closeSourceMenu(true);
      void switchGroup(key, group);
    };
    const fold = section.lastElementChild || node("div", null, "account-fold");
    const body = fold.firstElementChild || node("div", null, "account-items");
    if (!fold.firstElementChild) fold.append(body);
    if (!section.firstElementChild) section.append(header, fold);
    fold.inert = collapsedServers.has(key);
    toggle.onclick = () => {
      if (collapsedServers.delete(key)) {
        for (const login of group.logins) void loadSourceAccounts(login.id).catch(() => {});
      } else collapsedServers.add(key);
      renderSourceMenu(new Set(group.logins.map(login => login.id)));
    };
    if (collapsedServers.has(key)) continue;
    const items = [];
    const previous = new Map([...body.querySelectorAll('[role="menuitemradio"]')].map(el => [el.dataset.option, el]));
    const users = new Map();
    for (const login of group.logins) {
      const id = login.id;
      const error = sourceAccountErrors.get(id);
      if (id && (sourceInfo.disconnected?.includes(id) || (login.auth === "password" && error))) {
        if (sourceInfo.viewer) items.push(node("p", login.user + " · " + t("sshOffline"), "source-menu-status"));
        else {
          const reconnect = button(login.user + " · " + t("sshReconnect"), () => { closeSourceMenu(); void addServer(login); }, true, "refresh", "source-menu-option");
          reconnect.dataset.option = id;
          items.push(reconnect);
        }
        continue;
      }
      const names = new Set(login.user ? [login.user] : []);
      for (const account of sourceAccountCache.get(id) || []) names.add(account.name);
      if (id === selectedSource && selectedAccount) names.add(selectedAccount);
      for (const user of names) {
        if (!users.has(user) || (login.user === user && !error)) users.set(user, id);
      }
      if (error) {
        const status = node("p", login.user + " · " + (error ? t("unavailable") : t("loading")), "source-menu-status");
        if (error) status.title = error;
        items.push(status);
      }
    }
    for (const [user, id] of users) {
      const selected = !selectedGroup && group.logins.some(login => login.id === selectedSource) && user === selectedAccount;
      const identity = JSON.stringify([id, user]);
      const option = previous.get(identity) || node("button", null, "source-menu-option");
      option.type = "button";
      option.dataset.option = identity;
      option.setAttribute("role", "menuitemradio");
      option.setAttribute("aria-checked", String(selected));
      option.replaceChildren(node("span", user, "source-option-label"));
      if (selected) option.append(icon("check"));
      option.onclick = () => {
        closeSourceMenu(true);
        if (!selected || selectedSource !== id) void switchSource(id, user);
      };
      items.push(option);
    }
    items.forEach((item, i) => {
      if (body.children[i] !== item) body.insertBefore(item, body.children[i] || null);
    });
    while (body.children.length > items.length) body.lastElementChild.remove();
  }
  if (changed) return;
  const footer = node("div", null, "source-menu-footer");
  const add = node("button", null, "source-menu-option source-add");
  add.type = "button";
  add.dataset.option = "add";
  add.setAttribute("role", "menuitem");
  add.append(icon("plus"), node("span", t("addServer")));
  add.onclick = () => {
    closeSourceMenu();
    if (sourceInfo.canAddServer) void addServer();
    else void openServiceSettings();
  };
  footer.append(add);
  menu.replaceChildren(...content, ...(sourceInfo.viewer ? [] : [footer]));
  if (focused) [...menu.querySelectorAll("button")].find(item => item.dataset.option === focused)?.focus({ preventScroll: true });
}

function positionSourceMenu() {
  const menu = $("sourceMenu");
  const anchor = $("sourceButton").getBoundingClientRect();
  const width = menu.offsetWidth;
  menu.style.left = `${Math.max(12, Math.min(anchor.right - width, window.innerWidth - width - 12))}px`;
  menu.style.top = `${anchor.bottom + 7}px`;
  menu.style.maxHeight = `${Math.max(80, Math.min(420, window.innerHeight - anchor.bottom - 19))}px`;
}

function openSourceMenu() {
  const menu = $("sourceMenu");
  if (!menu.hidden || busy || switchingSource) return;
  closeSettings();
  closeAgentMenu();
  menu.hidden = false;
  $("sourceButton").setAttribute("aria-expanded", "true");
  for (const [key, group] of serverGroups()) {
    if (!collapsedServers.has(key)) for (const login of group.logins) void loadSourceAccounts(login.id).catch(() => {});
  }
  renderSourceMenu();
  positionSourceMenu();
  (menu.querySelector('[aria-checked="true"]') || menu.querySelector("button"))?.focus({ preventScroll: true });
}

function closeSourceMenu(focusTrigger = false) {
  if ($("sourceMenu").hidden) return;
  $("sourceMenu").hidden = true;
  $("sourceButton").setAttribute("aria-expanded", "false");
  if (focusTrigger) $("sourceButton").focus({ preventScroll: true });
}

$("sourceButton").onclick = () => $("sourceMenu").hidden ? openSourceMenu() : closeSourceMenu(true);
$("sourceButton").onkeydown = event => {
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    openSourceMenu();
  }
};
$("sourceMenu").onkeydown = event => {
  const items = [...$("sourceMenu").querySelectorAll("button")].filter(el => !el.closest("[inert]"));
  const current = items.indexOf(document.activeElement);
  let next;
  switch (event.key) {
    case "ArrowDown": next = Math.min(items.length - 1, current + 1); break;
    case "ArrowUp": next = Math.max(0, current - 1); break;
    case "Home": next = 0; break;
    case "End": next = items.length - 1; break;
    case "Escape": event.preventDefault(); closeSourceMenu(true); return;
    case "Tab": closeSourceMenu(true); return;
    default: return;
  }
  event.preventDefault();
  items[next]?.focus();
};
window.addEventListener("resize", () => { if (!$("sourceMenu").hidden) positionSourceMenu(); });

function updateSourceMode() {
  const restricted = !!state.readOnly || !!selectedSource || (!!selectedAccount && selectedAccount !== sourceInfo.current.name);
  const readOnly = restricted && !state.remoteTrash;
  $("sourceMode").hidden = !readOnly;
  $("batchButton").hidden = false;
  $("terminal").disabled = restricted;
  const label = `${t("source")} · ${sourceLabel()}${readOnly ? ` · ${t("readOnly")}` : ""}`;
  $("sourceButton").title = label;
  $("sourceButton").setAttribute("aria-label", label);
}

function resetSourceView() {
  listing++;
  listAbort?.abort();
  listAbort = null;
  clearTimeout($("query").timer);
  clearDetail();
  detailCache.clear();
  selectedAgent = "";
  page = 0;
  capabilities.clear();
  selectionAnchor = "";
  batchMode = false;
  $("batchButton").setAttribute("aria-pressed", "false");
  picked.clear();
  state = { rows: [], agents: [], projects: {}, total: 0, all: 0, pageSize: 60 };
  render({ resetScroll: true });
}

async function switchGroup(key, group) {
  if (busy || switchingSource) return;
  switchingSource = true;
  renderSources();
  setStatus(t("loading"), "busy");
  const results = await Promise.allSettled(group.logins.map(login => loadSourceAccounts(login.id)));
  const users = new Map();
  const unavailable = [];
  group.logins.forEach((login, index) => {
    const result = results[index];
    if (sourceInfo.disconnected?.includes(login.id)) { unavailable.push(login.user); return; }
    if (result.status === "rejected") unavailable.push(login.user);
    const accounts = result.status === "fulfilled" ? result.value : [];
    for (const {name} of accounts) if (!users.has(name)) users.set(name, login.id);
    if (login.user && (result.status === "fulfilled" || !users.has(login.user))) users.set(login.user, login.id);
  });
  switchingSource = false;
  if (!users.size) { renderSources(); setStatus(t("sshOffline"), "error"); return; }
  resetSourceView();
  selectedSource = group.logins[0].id;
  lastHistoryCheck = performance.now();
  selectedAccount = "";
  selectedGroup = {key, name:group.name, members:[...users].map(([account, source]) => ({account,source}))};
  renderSources();
  await load(true);
  if (unavailable.length && statusTone !== "error") setStatus(t("unavailableUsers") + " · " + unavailable.join("、"), "warn");
}

async function switchSource(source, account) {
  if (busy || switchingSource) return;
  switchingSource = true;
  resetSourceView();
  selectedGroup = null;
  selectedSource = source;
  lastHistoryCheck = performance.now();
  const defaultUser = source ? sourceInfo.servers.find(server => server.id === source)?.user : sourceInfo.current.name;
  selectedAccount = account || defaultUser || "";
  renderSources();
  setStatus(t("loading"), "busy");
  try {
    const sourceAccounts = account && (account === defaultUser || sourceAccountCache.get(source)?.some(a => a.name === account))
      ? [{name:account}] : await loadSourceAccounts(source);
    if (account && !sourceAccounts.some(item => item.name === account)) throw new Error(t("unavailable"));
    selectedAccount = account || (sourceAccounts.some(item => item.name === defaultUser) ? defaultUser : sourceAccounts[0]?.name || "");
  } catch (error) {
    // Leave the source selected; a failed connection never displays another user's sessions.
    setStatus(error.message, "error");
    switchingSource = false;
    renderSources();
    return;
  }
  switchingSource = false;
  renderSources();
  await load(true);
  if (source && !sourceInfo.viewer && state.readOnly && !state.remoteTrash && statusTone !== "error") setStatus(t("readerOld"), "error");
}

function animatePanelSize(body, previous) {
  if (!previous || !body.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  body.getAnimations().forEach(animation => animation.cancel());
  const next = body.offsetHeight;
  if (next !== previous) body.animate([{height: previous + "px"}, {height: next + "px"}],
    {duration: 210, easing: "cubic-bezier(.2,.76,.22,1)"});
}

function closePanel(dialog) {
  if (dialog.classList.contains("closing")) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !dialog.animate) return dialog.close();
  dialog.classList.add("closing");
  dialog.firstElementChild.inert = true;
  const exit = dialog.animate([{opacity:1, transform:"none"}, {opacity:0, transform:"translateY(3px) scale(.99)"}],
    {duration:135, easing:"ease-in", fill:"forwards"});
  exit.finished.then(() => dialog.close(), () => dialog.close());
}

function serverDialog(existing) {
  return new Promise(resolve => {
    const dialog = node("dialog", null, "modal service-settings-dialog");
    const form = node("form", null, "modal-form connection-form");
    const body = node("div", null, "panel-scroll");
    const title = node("h2", t(existing ? "sshEdit" : "addServer"), "modal-title");
    title.prepend(icon("server"));
    form.append(title, body);
    const endpoint = node("div", null, "service-address-row");
    const identity = node("div", null, "login-grid");
    const advanced = node("details", null, "service-tls ssh-advanced");
    advanced.append(node("summary", t("advancedSSH")));
    body.append(endpoint, identity);
    const fields = {};
    for (const [name, label, placeholder, value] of [
      ["alias", "alias", "", ""], ["host", "sshHost", "192.168.1.10", ""], ["user", "sshUser", "root", "root"],
      ["port", "sshPort", "22", "22"], ["identityFile", "sshIdentity", "~/.ssh/id_ed25519", ""],
      ["fingerprint", "sshFingerprint", "SHA256:…", ""], ["binary", "sshBinary", language === "zh" ? "自动选择（可选）" : "Automatic (optional)", ""]
    ]) {
      const row = node("label", t(label), "server-dialog-field");
      const field = node("input", null, "modal-input");
      field.value = existing?.[name] ?? value;
      if (name === "alias") field.maxLength = 64;
      field.placeholder = placeholder;
      field.required = ["host", "user", "port"].includes(name);
      field.readOnly = !!existing && field.required;
      field.autocomplete = "off";
      if (name === "port") { field.type = "number"; field.min = "1"; field.max = "65535"; }
      fields[name] = field;
      row.append(field);
      if (name === "host" || name === "port") endpoint.append(row);
      else if (name === "alias" || name === "user") identity.append(row);
      else if (name === "identityFile") body.append(row);
      else advanced.append(row);
    }
    body.append(advanced, node("p", t("sshHelp"), "modal-note"));
    const methods = node("div", null, "ssh-methods");
    methods.setAttribute("role", "group");
    methods.setAttribute("aria-label", t("sshAuth"));
    const keyMode = button(t("sshKeyMode"), () => setAuth("key"));
    const passwordMode = button(t("sshPasswordMode"), () => setAuth("password"));
    methods.append(keyMode, passwordMode);
    const passwordRow = node("label", t("sshPassword"), "server-dialog-field");
    const password = node("input", null, "modal-input");
    password.type = "password";
    password.autocomplete = "off";
    passwordRow.append(password);
    const rememberLine = node("div", null, "ssh-remember");
    const rememberLabel = node("label");
    const remember = node("input");
    remember.type = "checkbox";
    let hasSaved = !!existing?.remember;
    remember.checked = hasSaved;
    rememberLabel.append(remember, node("span", t("sshRemember")));
    const forget = button(t("sshForget"), null, true, "", "btn-ghost");
    rememberLine.append(rememberLabel, forget);
    const hint = node("p", "", "modal-note");
    const keyRow = fields.identityFile.closest("label");
    keyRow.before(methods, passwordRow, rememberLine, hint);
    let auth;
    function setAuth(method) {
      const height = auth !== method ? body.offsetHeight : 0;
      auth = method;
      const manual = auth === "password";
      methods.style.setProperty("--tab", manual ? 1 : 0);
      keyMode.setAttribute("aria-pressed", String(!manual));
      passwordMode.setAttribute("aria-pressed", String(manual));
      keyRow.hidden = manual;
      passwordRow.hidden = rememberLine.hidden = hint.hidden = !manual;
      forget.hidden = !hasSaved;
      const reusable = hasSaved && fields.fingerprint.value.trim() === (existing?.fingerprint || "");
      password.required = manual && !reusable;
      password.placeholder = reusable ? t("sshSavedPassword") : "";
      hint.textContent = t(remember.checked ? "sshRememberHint" : "sshPasswordHint");
      if (!manual) password.value = "";
      feedback.hidden = true;
      animatePanelSize(body, height);
    }
    const actions = node("div", null, "modal-actions");
    const cancel = button(t("cancel"), () => closePanel(dialog), true, "", "btn-ghost");
    const connect = button(t("sshConnect"), null, true, "", "btn-primary");
    const feedback = node("p", "", "service-settings-feedback");
    feedback.setAttribute("role", "status");
    feedback.hidden = true;
    const controls = [connect, cancel, keyMode, passwordMode, password, remember, forget, ...Object.values(fields)];
    remember.onchange = fields.fingerprint.oninput = () => setAuth(auth);
    forget.onclick = async () => {
      if (!hasSaved || connect.disabled) return;
      for (const control of controls) control.disabled = true;
      try {
        await request("servers", { op: "forget", source: existing.id });
        hasSaved = remember.checked = existing.remember = false;
        setAuth(auth);
        hint.textContent = t("sshForgotten");
      } catch (error) {
        feedback.textContent = error.message;
        feedback.hidden = false;
      } finally {
        for (const control of controls) control.disabled = false;
      }
    };
    setAuth(existing?.auth || "key");
    let saved = null;
    dialog.oncancel = event => { event.preventDefault(); if (!connect.disabled) closePanel(dialog); };
    connect.onclick = async () => {
      if (connect.disabled || !form.reportValidity()) return;
      const server = Object.fromEntries(Object.entries(fields).map(([key, field]) => [key, field.value]));
      server.port = Number(server.port);
      server.auth = auth;
      if (auth === "password") delete server.identityFile;
      server.remember = auth === "password" && remember.checked;
      for (const control of controls) control.disabled = true;
      feedback.hidden = true;
      connect.querySelector("span").textContent = t("loading");
      try {
        saved = await request("servers", { op: "add", server, sshPassword: auth === "password" ? password.value : undefined });
        closePanel(dialog);
      } catch (error) {
        const denied = /Permission denied\s*\(|unable to authenticate/i.test(error.message);
        const hintKey = denied ? "sshDenied" : /host verification failed|host key verification failed/i.test(error.message) ? "sshHostCheck" : "";
        feedback.textContent = hintKey ? t(hintKey) + " " + error.message : error.message;
        if (denied) password.value = "";
        feedback.hidden = false;
        for (const control of controls) control.disabled = false;
        connect.querySelector("span").textContent = t("sshConnect");
        feedback.scrollIntoView({ block: "nearest" });
      }
    };
    actions.append(cancel, connect);
    body.append(feedback);
    form.append(actions);
    form.onsubmit = event => event.preventDefault();
    form.onkeydown = event => { if (event.key === "Enter" && event.target.tagName === "INPUT" && !event.isComposing) { event.preventDefault(); connect.click(); } };
    dialog.onclose = () => {
      password.value = "";
      resolve(saved);
      dialog.remove();
    };
    dialog.append(form);
    document.body.append(dialog);
    dialog.showModal();
    if (existing && auth === "password") password.focus();
    else if (!existing) fields.host.focus();
  });
}

async function addServer(existing) {
  closeSettings();
  if (switchingSource || busy) return;
  const saved = await serverDialog(existing);
  if (!saved) return;
  switchingSource = true;
  renderSources();
  setStatus(t("loading"), "busy");
  try {
    sourceInfo = await request("sources", {});
    switchingSource = false;
    invalidateAccounts(saved.id);
    await switchSource(saved.id, saved.user);
    if (/\/bin\/reader-v(?:025|031|032(?:-search)?|033(?:-fts|-org|-title)?)$/.test(saved.binary) && statusTone !== "error") setStatus(t("sshPrivate"), "success");
  } catch (error) {
    switchingSource = false;
    renderSources();
    setStatus(error.message, "error");
  }
}
$("settingsAddServer").onclick = () => void addServer();

let serviceDialogOpen = false;

async function openServiceSettings() {
  if (serviceDialogOpen || busy || switchingSource) return;
  serviceDialogOpen = true;
  closeSettings();
  closeSourceMenu();
  setStatus(t("loading"), "busy");
  let config;
  try { config = await request("service-config", { op: "get" }); }
  catch (error) { serviceDialogOpen = false; setStatus(error.message, "error"); return; }
  setStatus("", "neutral");
  const dialog = node("dialog", null, "modal service-settings-dialog");
  const form = node("form", null, "modal-form service-settings-form");
  const title = node("h2", t("accessSettings"), "modal-title");
  title.prepend(icon("lock"));
  form.append(title);
  const feedback = node("p", "", "service-settings-feedback");
  feedback.setAttribute("role", "status");
  const input = (label, value, type = "text", placeholder = "") => {
    const row = node("label", t(label), "server-dialog-field");
    const field = node("input", null, "modal-input");
    field.type = type;
    field.value = value || "";
    field.placeholder = placeholder;
    row.append(field);
    return { row, field };
  };
  const toggle = (label, checked) => {
    const row = node("label", t(label), "service-setting-toggle");
    const field = node("input");
    field.type = "checkbox";
    field.checked = checked;
    const track = node("span", null, "switch-track");
    const control = node("span", null, "switch");
    control.append(field, track);
    row.append(control);
    return { row, field };
  };
  const section = title => { const el = node("section", null, "service-settings-section"); el.append(node("h3", t(title))); return el; };
  const passwordSection = section("accessPassword");
  const passwordStatus = node("p", t(config.passwordSet ? "passwordSet" : "passwordUnset"), "setting-hint");
  const password = input("newPassword", "", "password", t("passwordPlaceholder"));
  password.field.autocomplete = "new-password";
  const clearPassword = toggle("clearPassword", false);
  clearPassword.row.hidden = !config.passwordSet || config.passwordLocked;
  password.field.disabled = config.passwordLocked || !config.canManage;
  clearPassword.field.disabled = !config.canManage;
  const confirm = input("repeatPassword", "", "password");
  confirm.field.autocomplete = "new-password";
  const changeHint = node("p", t("passwordChangeHint"), "setting-hint");
  const passwordError = node("p", "", "service-settings-feedback");
  passwordError.setAttribute("role", "alert");
  passwordError.hidden = true;
  confirm.field.oninput = () => { passwordError.hidden = true; };
  const change = button(t("changePassword"), () => {
    const editing = password.row.hidden;
    password.row.hidden = confirm.row.hidden = changeHint.hidden = !editing;
    change.setAttribute("aria-expanded", String(editing));
    passwordError.hidden = true;
    clearPassword.row.hidden = editing;
    clearPassword.field.checked = false;
    removeHint.hidden = true;
    password.field.value = confirm.field.value = "";
    feedback.textContent = "";
    if (editing) password.field.focus();
  }, true, "edit", "btn-secondary");
  change.hidden = !config.passwordSet || config.passwordLocked || !config.canManage;
  change.setAttribute("aria-expanded", "false");
  password.row.hidden = config.passwordSet;
  confirm.row.hidden = changeHint.hidden = true;
  passwordSection.append(passwordStatus, change, password.row, confirm.row, passwordError, changeHint, clearPassword.row);
  const trust = toggle("trustDevice", config.deviceEnabled && trustedHere);
  trust.field.disabled = !device;
  if (!config.passwordLocked) passwordSection.append(trust.row, node("p", t("trustHint"), "setting-hint"));
  const removeHint = node("p", t("removePasswordHint"), "setting-hint");
  removeHint.hidden = true;
  passwordSection.append(removeHint);
  if (config.passwordLocked) passwordSection.append(node("p", t("environmentManaged"), "setting-hint"));
  password.field.oninput = () => { passwordError.hidden = true; if (password.field.value) { clearPassword.field.checked = false; removeHint.hidden = true; } };
  clearPassword.field.onchange = () => { removeHint.hidden = !clearPassword.field.checked; if (clearPassword.field.checked) password.field.value = ""; };

  const userSection = section("localServer");
  const multiUser = toggle("multiUserAccess", config.multiUser);
  multiUser.field.disabled = config.multiUserLocked || !config.canManage;
  const rootStatus = node("p", "", "setting-hint");
  const permissionHint = node("p", t(config.platform === "darwin" ? "authorizeHint" : "linuxRootHint"), "setting-hint");
  const rootActions = node("div", null, "service-settings-buttons");
  const check = button(t("checkRoot"), () => void checkPermissions("check"), config.canManage, "refresh", "btn-secondary");
  const authorize = button(t("authorizeRoot"), () => void checkPermissions("authorize"), config.canManage && config.passwordSet, "lock", "btn-secondary");
  authorize.hidden = config.platform !== "darwin";
  const revoke = button(t("revokeRoot"), () => void checkPermissions("revoke"), true, "", "btn-secondary");
  rootActions.append(check, authorize, revoke);
  const revokeHint = node("p", t("revokeHint"), "setting-hint");
  const helper = node("p", config.accountHelper || "", "service-helper-path");
  helper.hidden = config.platform === "darwin" || !config.accountHelper;
  function paintPermission(result) {
    revoke.hidden = !result.readerRule;
    revoke.disabled = !!result.multiUser;
    revokeHint.hidden = !result.readerRule || !result.multiUser;
    authorize.hidden = result.platform !== "darwin" || !!result.rootAuthorized;
    rootStatus.textContent = t(result.rootAuthorized ? "rootGranted" : "rootNeeded");
    rootStatus.dataset.authorized = String(!!result.rootAuthorized);
  }
  paintPermission(config);
  userSection.append(multiUser.row, rootStatus, permissionHint, helper, rootActions, revokeHint);
  if (config.multiUserLocked) userSection.append(node("p", t("environmentManaged"), "setting-hint"));

  const remoteSection = section("remoteNetwork");
  const remoteEnabled = toggle("remoteAccess", config.remoteEnabled);
  const host = input("remoteHost", config.remoteHost, "text", "0.0.0.0");
  const port = input("remotePort", String(config.remotePort), "number");
  port.field.min = "1024";
  port.field.max = "65535";
  port.field.step = "1";
  const addressRow = node("div", null, "service-address-row");
  addressRow.append(host.row, port.row);
  const remoteStatus = node("p", config.remoteActive ? `${t("remoteActive")} · ${config.remoteTLS ? "https" : "http"}://${config.remoteAddress}` : t("remoteInactive"), "setting-hint");
  if (config.remoteError) remoteStatus.textContent = config.remoteError;
  remoteSection.append(remoteEnabled.row, addressRow, remoteStatus, node("p", t("remoteBindHint"), "setting-hint"));
  const tlsOptions = node("details", null, "service-tls");
  tlsOptions.append(node("summary", t("tlsSettings")));
  const tlsCert = input("tlsCert", config.tlsCert, "text", "/path/to/cert.pem");
  const tlsKey = input("tlsKey", config.tlsKey, "text", "/path/to/key.pem");
  tlsOptions.append(tlsCert.row, tlsKey.row);
  tlsOptions.open = !!config.tlsCert;
  remoteSection.append(tlsOptions);
  const networkLocked = config.remoteLocked || !config.canManage;
  for (const field of [remoteEnabled.field, host.field, port.field, tlsCert.field, tlsKey.field]) field.disabled = networkLocked;
  if (config.remoteLocked) remoteSection.append(node("p", t("environmentManaged"), "setting-hint"));
  if (!config.canManage) form.append(node("p", t("accessLocalOnly"), "modal-note"));

  const buttons = node("div", null, "modal-actions");
  const cancel = button(t("cancel"), () => closePanel(dialog), true, "", "btn-ghost");
  const save = button(t("saveSettings"), null, config.canManage, "", "btn-primary");
  buttons.append(cancel, save);
  const tabs = node("div", null, "ssh-methods access-tabs");
  tabs.setAttribute("role", "group");
  tabs.setAttribute("aria-label", t("accessSettings"));
  const pages = [passwordSection, userSection, remoteSection];
  const body = node("div", null, "panel-scroll");
  function showSection(index) {
    const height = body.offsetHeight;
    tabs.style.setProperty("--tab", index);
    pages.forEach((page, i) => {
      page.hidden = i !== index;
      tabs.children[i].setAttribute("aria-pressed", String(i === index));
    });
    body.scrollTop = 0;
    animatePanelSize(body, height);
  }
  pages.forEach((page, index) => {
    const heading = page.querySelector("h3");
    tabs.append(button(heading.textContent, () => showSection(index)));
    heading.classList.add("sr-only");
  });
  body.append(...pages);
  form.append(tabs, body, feedback, buttons);
  showSection(0);
  form.addEventListener("invalid", event => {
    const index = pages.findIndex(page => page.contains(event.target));
    if (index >= 0) showSection(index);
  }, true);
  dialog.append(form);
  document.body.append(dialog);
  let operating = false;
  function setOperating(value) {
    operating = value;
    change.disabled = value;
    save.disabled = value || !config.canManage;
    check.disabled = value || !config.canManage;
    authorize.disabled = value || !config.canManage || !config.passwordSet;
    revoke.disabled = value || config.multiUser;
    cancel.disabled = value;
  }
  async function checkPermissions(op) {
    if (operating) return;
    setOperating(true);
    feedback.textContent = t("loading");
    try {
      const result = await request("service-config", { op });
      paintPermission(result);
      feedback.textContent = "";
    } catch (error) { feedback.textContent = error.message; }
    finally { setOperating(false); }
  }
  form.onsubmit = event => event.preventDefault();
  form.onkeydown = event => {
    if (event.key === "Enter" && event.target.tagName === "INPUT" && !event.isComposing) { event.preventDefault(); save.click(); }
  };
  save.onclick = async () => {
    if (operating || !config.canManage || !form.reportValidity()) return;
    if (!confirm.row.hidden && (!password.field.value || password.field.value !== confirm.field.value)) {
      showSection(0);
      passwordError.textContent = password.field.value ? t("passwordMismatch") : t("passwordPlaceholder");
      passwordError.hidden = false;
      (password.field.value ? confirm.field : password.field).focus();
      return;
    }
    if ((multiUser.field.checked || remoteEnabled.field.checked) && (!config.passwordSet || clearPassword.field.checked) && !password.field.value) {
      showSection(0);
      feedback.textContent = t("passwordRequired");
      return;
    }
    setOperating(true);
    const passwordChanged = !!password.field.value || clearPassword.field.checked;
    try {
      await request("service-config", { op: "save", password: password.field.value,
        device: trust.field.checked && !clearPassword.field.checked && (config.passwordSet || password.field.value) ? device : "",
        forgetDevice: trustedHere && !trust.field.checked, clearPassword: clearPassword.field.checked,
        multiUser: multiUser.field.checked, remoteEnabled: remoteEnabled.field.checked, remoteHost: host.field.value,
        remotePort: Number(port.field.value), tlsCert: tlsCert.field.value, tlsKey: tlsKey.field.value });
      trustedHere = trust.field.checked && !clearPassword.field.checked && !!(config.passwordSet || password.field.value);
      password.field.value = confirm.field.value = "";
      if (passwordChanged) { location.reload(); return; }
      closePanel(dialog);
      sourceInfo = await request("sources", {});
      invalidateAccounts();
      const sourceAllowed = !selectedSource || sourceInfo.servers.some(server => server.id === selectedSource);
      const accountAllowed = !!selectedSource || sourceInfo.multiUser || selectedAccount === sourceInfo.current.name;
      if (selectedGroup && serverGroups().has(selectedGroup.key)) await switchGroup(selectedGroup.key, serverGroups().get(selectedGroup.key));
      else if (!sourceAllowed || !accountAllowed) await switchSource("", sourceInfo.current.name);
      else { await loadSourceAccounts(selectedSource); renderSources(); }
      setStatus(t("settingsSaved"), "success");
    } catch (error) { feedback.textContent = error.message; setStatus(error.message, "error"); }
    finally { setOperating(false); }
  };
  dialog.oncancel = event => { event.preventDefault(); if (!operating) closePanel(dialog); };
  dialog.onclose = () => { dialog.remove(); serviceDialogOpen = false; };
  dialog.showModal();
}
$("serviceSettingsButton").onclick = () => void openServiceSettings();

async function removeServer(source) {
  if (!source || busy || switchingSource) return;
  const server = sourceInfo.servers.find(item => item.id === source);
  if (!server) return;
  closeSettings();
  if (!await ask(format("removeServerConfirm", { server: `${server.user}@${serverAddress(server)}` }), null)) return;
  switchingSource = true;
  renderSources();
  try {
    await request("servers", { op: "remove", source });
    sourceInfo = await request("sources", {});
    invalidateAccounts(source);
    switchingSource = false;
    if (selectedGroup && selectedGroup.key === serverAddress(server).toLowerCase() && serverGroups().has(selectedGroup.key)) {
      await switchGroup(selectedGroup.key, serverGroups().get(selectedGroup.key));
    } else if (source === selectedSource) await switchSource("", sourceInfo.current.name);
    else renderSources();
  } catch (error) {
    switchingSource = false;
    renderSources();
    setStatus(error.message, "error");
  }
}

async function initialize() {
  if (!token && device && document.querySelector('meta[name="device-login"]').content === "true") {
    try {
      const response = await fetch("api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ device }) });
      if (response.ok) { token = (await response.json()).token; trustedHere = true; }
    } catch { /* Fall through to interactive login. */ }
  }
  if (!token) await authenticate();
  const sources = request("sources", {}).catch(error => ({error}));
  if(canOrganize)try{titlePrefs=await request("organize",{op:"titlePrefs"});}catch(e){setStatus(e.message,"error");}
  try {
    const preferences = await request("preferences", {});
    language = preferences.language === "en" || preferences.language === "zh" ? preferences.language : language;
    chatOnly = preferences.chatOnly === true;
    if (document.querySelector('meta[name="local-page"]').content !== "true") {
      try { chatOnly = localStorage.getItem(chatPreference) === "true"; } catch { chatOnly = false; }
    }
    $("terminal").value = preferences.terminal || "Ghostty";
  } catch (error) {
    setStatus(error.message, "error");
  }
  $("lang").value = language;
  labels({ rerender: false });
  try {
    const initial = await sources;
    if (initial.error) throw initial.error;
    sourceInfo = initial;
    selectedAccount = sourceInfo.current.name;
    renderSources();
  } catch (error) { setStatus(error.message, "error"); }
  await load(true, { resetScroll: true });
  if (!selected && !detailLoading) drawDetail();
  if(canOrganize) void watchTitles();
  setInterval(checkHistory, 5000);
  window.addEventListener("focus", checkHistory);
  window.addEventListener("pageshow", checkHistory);
  document.addEventListener("visibilitychange", checkHistory);
  $("auto").addEventListener("change", checkHistory);
}

function authenticate() {
  return new Promise(resolve => {
    const dialog = node("dialog", null, "modal");
    const panel = node("div", null, "modal-form");
    panel.append(node("h2", t("unlock"), "modal-title"));
    const label = node("label", t("accessPassword"), "server-dialog-field");
    const field = node("input", null, "modal-input");
    field.type = "password";
    field.autocomplete = "current-password";
    label.append(field);
    const feedback = node("p", "", "modal-note");
    feedback.setAttribute("role", "status");
    const submit = button(t("signIn"), async () => {
      if (!field.value || submit.disabled) return;
      submit.disabled = true;
      try {
        const response = await fetch("api/login", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password: field.value })
        });
        if (!response.ok) throw new Error(response.status === 401 ? t("invalidPassword") : response.statusText);
        token = (await response.json()).token;
        field.value = "";
        dialog.close();
        dialog.remove();
        resolve();
      } catch (error) {
        feedback.textContent = error.message;
        field.select();
      } finally { submit.disabled = false; }
    }, true, "", "btn-primary");
    field.onkeydown = event => { if (event.key === "Enter") submit.click(); };
    dialog.oncancel = event => event.preventDefault();
    panel.append(label, feedback, submit);
    dialog.append(panel);
    document.body.append(dialog);
    dialog.showModal();
    field.focus();
  });
}

void initialize();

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
  bulk: ["Move selected to Trash", "将所选会话移到废纸篓"],
  selectedCount: ["{count} selected", "已选 {count} 项"],
  batchManage: ["Batch manage sessions", "批量管理会话"],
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
  withSessions: ["With local sessions", "本机有会话"],
  mainstream: ["Mainstream agents", "主流 Agent"],
  showEmptyAgents: ["Show agents without sessions ({count})", "显示其他无会话 Agent ({count})"],
  hideEmptyAgents: ["Hide agents without sessions", "收起无会话 Agent"],
  emptyHint: ["Try another agent or change the search phrase.", "尝试切换 Agent 或修改搜索内容。"],
  conversations: ["Conversations", "会话列表"],
  sessionCount: ["{count} sessions", "{count} 个会话"],
  localOnly: ["All data stays on this Mac", "所有数据仅在本机处理"],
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
  rename: ["Rename display title", "重命名显示标题"],
  renameUnavailable: ["This session cannot be renamed", "此会话无法重命名"],
  name: ["Session title", "会话标题"],
  deleteSessions: ["Delete {count} selected session(s)?", "删除选中的 {count} 条会话？"],
  deleteProjectSessions: ["Delete {count} session(s) in “{project}”?", "删除项目“{project}”中的 {count} 条会话？"],
  zcodeBackup: ["A full ZCode database backup goes to the Trash before selected ZCode sessions and their child sessions are deleted. Individual sessions cannot be restored directly from Trash.", "插件会先将 ZCode 整库备份移入废纸篓，再删除所选 ZCode 会话及其子会话。无法从废纸篓直接恢复单条会话。"],
  otherFiles: [" Other session files go to the Trash.", "其他会话文件会移入废纸篓。"],
  zcodeDeleted: ["Sessions deleted. ZCode database backup saved in Trash.", "已删除会话，ZCode 整库备份已移入废纸篓。"],
  deleteAction: ["Delete", "删除"],
  confirmTrashCount: ["Move {count} selected session(s) to the macOS Trash? You can restore them later from Trash.", "将所选的 {count} 个会话移到 macOS 废纸篓？之后可从废纸篓恢复。"],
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
const token = document.querySelector('meta[name="session-token"]').content;
const picked = new Set();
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
const DETAIL_CACHE_LIMIT = 8;
const CACHE_BYTES = 8 * 1024 * 1024;
let detailAbort;
let state = { rows: [], agents: [], projects: {}, total: 0, all: 0, pageSize: 60 };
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
let loadMoreMessages = null;
let agentOptionsSignature = "";
let detailSearchQuery = "";
let detailSearchMatches = [];
let detailSearchOffsets = [];
let currentSearchMatch = 0;
let searchNavigator = null;
let renderSearchContext = null;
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

function searchQuery() {
  return $("query")?.value.trim() || "";
}

function appendSearchText(target, value) {
  const text = String(value ?? "");
  const query = searchQuery();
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
    if (renderSearchContext) {
      mark.dataset.searchMatch = String(renderSearchContext.base + renderSearchContext.used);
      renderSearchContext.used++;
    }
    target.append(mark);
    cursor = index + needle.length;
    index = lower.indexOf(needle, cursor);
  }
  if (cursor < text.length) target.append(document.createTextNode(text.slice(cursor)));
}

function collectSearchMatches(messages, query) {
  const matches = [];
  const offsets = [];
  const needle = query.toLowerCase();
  if (!needle) return { matches, offsets };
  for (let messageIndex = 0; messageIndex < messages.length; messageIndex++) {
    offsets[messageIndex] = matches.length;
    const text = String(messages[messageIndex].text ?? "").toLowerCase();
    let cursor = 0;
    let index = text.indexOf(needle);
    while (index >= 0) {
      matches.push(messageIndex);
      cursor = index + needle.length;
      index = text.indexOf(needle, cursor);
    }
  }
  offsets[messages.length] = matches.length;
  return { matches, offsets };
}

function updateSearchNav() {
  const nav = $("searchNav");
  const position = $("searchPosition");
  const total = detailSearchMatches.length;
  if (!detail || !detailSearchQuery || !total) {
    nav.hidden = true;
    return;
  }
  nav.hidden = false;
  position.textContent = `${currentSearchMatch + 1} / ${total}`;
  $("searchPrev").disabled = total <= 1;
  $("searchNext").disabled = total <= 1;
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

async function request(path, body, signal) {
  const response = await fetch("api/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Session-Token": token },
    body: JSON.stringify(body),
    signal
  });
  // A restarted local helper issues a fresh page token. Reload only an
  // expired list view, never replay a write request.
  if (response.status === 403 && path === "list" && (await response.clone().text()).trim() === "invalid request") {
    location.reload();
    throw new DOMException("Reloading Session Manager", "AbortError");
  }
  const value = await response.json();
  if (!response.ok) throw new Error(value.error ?? response.statusText);
  return value;
}

function labels({ rerender = true } = {}) {
  document.documentElement.lang = language === "zh" ? "zh-CN" : "en";
  document.title = t("title");
  for (const item of document.querySelectorAll("[data-label]")) item.textContent = t(item.dataset.label);
  $("query").placeholder = t("placeholder");
  $("query").setAttribute("aria-label", t("placeholder"));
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

function updateBulk() {
  const bulk = $("bulk");
  const count = picked.size;
  bulk.disabled = !count || busy;
  bulk.classList.toggle("ready", count > 0 && !busy);
  bulk.textContent = `${t("bulk")}${count ? ` (${count})` : ""}`;
  $("selectedCount").textContent = format("selectedCount", { count });
  $("batchBar").hidden = count === 0;
  $("sidebar").classList.toggle("has-selection", count > 0);
  $("sidebar").classList.toggle("batch-mode", batchMode);
}

function updateSelection() {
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
  const showCheckboxes = isBatchSelectionActive();
  const hasRenderedCheckboxes = Boolean($("rows").querySelector(".row-check-wrap, .row-check-slot"));
  updateBulk();
  if (showCheckboxes !== hasRenderedCheckboxes) {
    renderRows();
    return;
  }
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
  if (!batchMode) picked.clear();
  $("batchButton").setAttribute("aria-pressed", String(batchMode));
  $("batchButton").title = batchMode ? t("finishBatch") : t("batchManage");
  $("batchButton").setAttribute("aria-label", $("batchButton").title);
  updateBulk();
  renderRows();
}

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

function sessionRow(session) {
  const row = node("div", null, "row" + (selected === session.key ? " selected" : "") + (picked.has(session.key) ? " picked" : ""));
  row.dataset.key = session.key;

  if (isBatchSelectionActive()) {
    if (session.trash) {
      const wrap = node("label", null, "row-check-wrap");
      const check = node("input", null, "row-check");
      check.type = "checkbox";
      check.checked = picked.has(session.key);
      check.setAttribute("aria-label", `${t("bookmark")}: ${session.title || session.id}`);
      check.onchange = () => {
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
  }

  const entry = node("button", null, "entry");
  entry.type = "button";
  entry.onclick = () => void openSession(session.key);
  entry.append(node("h3", session.title || session.id, "row-title"));
  const summaryText = cleanSummary(session.last);
  if (summaryText) {
    const summary = node("p", summaryText, "row-summary");
    summary.title = summaryText;
    entry.append(summary);
  }
  const meta = node("div", null, "row-meta");
  meta.append(agentBadge(session.agent, agentName(session.agent)));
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

function renderRows({ resetScroll = false } = {}) {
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
  const pages = Math.max(1, Math.ceil(state.total / state.pageSize));
  $("page").textContent = `${page + 1} / ${pages} · ${state.total}`;
  $("prev").disabled = page === 0;
  $("next").disabled = page + 1 >= pages;
  $("listCount").textContent = String(state.total);
}

function render({ resetScroll = false } = {}) {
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

async function load(refresh = false, options = {}) {
  const ticket = ++listing;
  const openKey = selected;
  listAbort?.abort();
  listAbort = new AbortController();
  if (!options.silent) setStatus(t("loading"), "busy");
  try {
    const { selectedRevision: revision, ...next } = await request("list", {
      key: openKey,
      agent: selectedAgent,
      query: $("query").value.trim(),
      page,
      grouped,
      refresh
    }, listAbort.signal);
    if (ticket !== listing) return null;
    const sameSelection = openKey && selected === openKey;
    const needsDetail = refresh && sameSelection && !detailLoading &&
      (!options.silent || detail?.session.revision !== revision);
    if (options.silent && JSON.stringify(next) === JSON.stringify(state)) {
      if (needsDetail) await refreshDetail(revision, ticket);
      return state;
    }
    state = next;
    const lastPage = Math.max(0, Math.ceil(state.total / state.pageSize) - 1);
    if (page > lastPage) {
      page = lastPage;
      return load(refresh, options);
    }
    render({ resetScroll: !options.keepScroll });
    setStatus(next.warning || "", next.warning ? "warn" : "neutral");
    const query = searchQuery();
    if (options.jumpFirst && query && next.rows.length) {
      await openSession(next.rows[0].key);
    } else if (needsDetail) {
      await refreshDetail(revision, ticket);
    } else if (detail && query !== detailSearchQuery) {
      if (query && detail.more && next.rows.some(row => row.key === selected)) {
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
    if (ticket === listing) listAbort = null;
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
  const limit = query ? 0 : Math.max(MESSAGE_BATCH, length + (previous.more ? 0 : MESSAGE_BATCH));
  const value = await request("detail", { key, limit }, listAbort.signal);
  if (ticket !== listing || detail !== previous || previous.messages.length !== length || query !== searchQuery()) return;

  const panel = $("detail");
  const scrollTop = panel.scrollTop;
  const atEnd = !query && !previous.more && panel.scrollHeight - panel.scrollTop - panel.clientHeight < 32;
  const expanded = [...panel.querySelectorAll(".accordion-panel[open], .collapse-toggle[aria-expanded=true]")]
    .map(el => Number(el.closest(".message").dataset.messageIndex));
  const visible = panel.querySelectorAll(".message").length;
  const match = currentSearchMatch;
  detail = value;
  drawDetail({ jumpToSearch: false, minimumShown: atEnd ? value.messages.length : visible, match });
  for (const index of expanded) {
    if (previous.messages[index]?.text !== value.messages[index]?.text) continue;
    const card = panel.querySelector(`.message[data-message-index="${index}"]`);
    card?.querySelector(".accordion-panel:not([open]) summary, .collapse-toggle[aria-expanded=false]")?.click();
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
  if (cached && !(query && cached.data.more) && revision && cached.revision === revision) {
    cacheDetail(key, revision, cached.data);
    detail = { ...cached.data, messages: cached.data.messages.slice() };
    detailLoading = false;
    detailError = "";
    drawDetail({ resetScroll: true, jumpToSearch: options.jumpToSearch !== false });
    return;
  }
  detail = null;
  detailLoading = true;
  detailError = "";
  drawDetail({ resetScroll: true });
  try {
    const value = await request("detail", { key, limit: query ? 0 : MESSAGE_BATCH }, detailAbort.signal);
    if (ticket !== reading) return;
    cacheDetail(key, value.session.revision, value);
    detail = { ...value, messages: value.messages.slice() };
    detailLoading = false;
    drawDetail({ jumpToSearch: options.jumpToSearch !== false });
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
      target.append(node("code", token.slice(1, -1), "inline-code"));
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
  copy.append(icon("copy"), copyLabel);
  copy.onclick = async () => {
    const ok = await copyText(codeText);
    copyLabel.textContent = ok ? t("copied") : t("copyFailed");
    if (!ok) setStatus(t("copyFailed"), "error");
    setTimeout(() => {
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

function messageCard(message, messageIndex = -1) {
  const previous = renderSearchContext;
  renderSearchContext = messageIndex >= 0 && detailSearchOffsets[messageIndex] != null
    ? { base: detailSearchOffsets[messageIndex], used: 0 }
    : null;
  const hasHits = detailSearchOffsets[messageIndex + 1] > detailSearchOffsets[messageIndex];
  const card = buildMessageCard(message, hasHits);
  renderSearchContext = previous;
  card.dataset.messageIndex = String(messageIndex);
  return card;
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
  avatar.append(icon(iconName));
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
  const isLong = raw.length > 1200 || raw.split(/\r?\n/).length > 18;
  if (!isLong) {
    card.append(head, body);
    return card;
  }

  body.classList.add("collapsible", "is-collapsed");
  const toggle = node("button", null, "collapse-toggle");
  toggle.type = "button";
  toggle.setAttribute("aria-expanded", "false");
  const toggleLabel = node("span", t("expand"));
  toggle.append(toggleLabel, icon("chevron"));
  toggle.onclick = () => {
    const collapsed = body.classList.toggle("is-collapsed");
    toggle.setAttribute("aria-expanded", String(!collapsed));
    toggleLabel.textContent = collapsed ? t("expand") : t("collapse");
  };
  card.append(head, body, toggle);
  return card;
}

function drawDetail({ resetScroll = false, jumpToSearch = true, minimumShown = 0, match = 0 } = {}) {
  const panel = $("detail");
  const previousScroll = panel.scrollTop;
  loadMoreMessages = null;
  panel.replaceChildren();
  let searchTarget = null;
  detailSearchMatches = [];
  detailSearchOffsets = [];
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
      const panelRect = panel.getBoundingClientRect();
      const targetRect = mark.getBoundingClientRect();
      const offset = Math.max(90, panel.clientHeight * .28);
      panel.scrollTop = Math.max(0, panel.scrollTop + targetRect.top - panelRect.top - offset);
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
    panel.append(emptyState("messages", t("selectTitle"), t("select"), "detail-empty"));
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
    if (session.model) {
      const model = node("span", session.model, "model-pill");
      model.title = session.model;
      kicker.append(model);
    }
    const activityWrap = node("span", null, "activity-text");
    activityWrap.append(icon("clock"), node("span", activity(session.updated)));
    const stickyId = node("span", session.id, "sticky-id mono");
    stickyId.title = session.id;

    const titleNode = node("h2", session.title || session.id, "detail-title");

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
    const exportMd = button("MD", () => void action("export", session.key, { format: "md" }), !!session.transcript, "download", "btn-ghost btn-compact-label", "exportUnavailable");
    if (session.transcript) { exportMd.title = t("exportMarkdown"); exportMd.setAttribute("aria-label", t("exportMarkdown")); }
    const exportJson = button("JSON", () => void action("export", session.key, { format: "json" }), !!session.transcript, "code", "btn-ghost btn-compact-label", "exportUnavailable");
    if (session.transcript) { exportJson.title = t("exportJson"); exportJson.setAttribute("aria-label", t("exportJson")); }
    actions.append(
      button(t("resume"), () => void action("resume", session.key), !!session.resume, "play", "btn-primary", "resumeUnavailable"),
      button(t("copyCommand"), () => void action("copyResume", session.key), !!session.resume, "copy", "btn-secondary", "resumeUnavailable"),
      divider,
      button(t("copyId"), () => void action("copyID", session.key), !!session.id, "copy", "btn-ghost icon-only", "unavailable"),
      button(t("rename"), async () => {
        const title = await ask(t("name"), session.title || "");
        if (title !== null && title.trim()) void action("rename", session.key, { title: title.trim() });
      }, !!session.rename, "edit", "btn-ghost icon-only", "renameUnavailable"),
      button(t("reveal"), () => void action("reveal", session.key), !!session.reveal, "folder", "btn-ghost icon-only", "revealUnavailable"),
      exportMd,
      exportJson,
      button(t("trash"), () => void trash([session.key]), !!session.trash, "trash", "btn-danger icon-only", "trashUnavailable")
    );
    titleNode.title = titleNode.textContent;
    const heading = node("div", null, "detail-heading");
    heading.append(titleNode, activityWrap);
    kicker.append(metaLine, stickyId);
    sticky.append(heading, kicker, actions);
    content.append(sticky);
    const query = searchQuery();
    const prepared = collectSearchMatches(detail.messages || [], query);
    detailSearchMatches = prepared.matches;
    detailSearchOffsets = prepared.offsets;
    detailSearchQuery = query;
    currentSearchMatch = Math.min(match, Math.max(0, detailSearchMatches.length - 1));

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
              key: session.key, offset: shown, limit: MESSAGE_BATCH
            }, detailAbort.signal);
            if (current !== detail || !more.isConnected) return;
            current.messages.push(...next.messages);
            current.more = next.more;
          }
          appendMessages();
          setStatus(format("loadedMore", { shown }), "neutral");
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
        for (; shown < end; shown++) batch.append(messageCard(current.messages[shown], shown));
        messages.append(batch);
        more.hidden = shown >= current.messages.length && !current.more;
        if (more.hidden) loadMoreMessages = null;
      }
      const firstMessage = Math.max(minimumShown - 1, detailSearchMatches[currentSearchMatch] ?? -1);
      appendMessages();
      while (firstMessage >= shown && shown < current.messages.length) appendMessages();
      searchNavigator = delta => {
        const total = detailSearchMatches.length;
        if (!total) return;
        let target = currentSearchMatch + delta;
        if (target < 0) target = total - 1;
        else if (target >= total) target = 0;
        const messageIndex = detailSearchMatches[target];
        while (messageIndex >= shown && !more.hidden) appendMessages();
        currentSearchMatch = target;
        let mark = messages.querySelector(`mark.search-hit[data-search-match="${target}"]`);
        if (!mark) {
          const message = messages.querySelector(`.message[data-message-index="${messageIndex}"]`);
          mark = message?.querySelector("mark.search-hit") || messages.querySelector("mark.search-hit");
        }
        if (mark) focusSearchMark(mark, true);
        updateSearchNav();
      };
      if (!more.hidden) loadMoreMessages = fetchMore;
      content.append(more);
    }
    panel.append(content);
    searchTarget = panel.querySelector(`mark.search-hit[data-search-match="${currentSearchMatch}"]`)
      || panel.querySelector("mark.search-hit");
    if (searchTarget) focusSearchMark(searchTarget, jumpToSearch);
    updateSearchNav();
  }

  panel.scrollTop = resetScroll ? 0 : previousScroll;
}

function ask(title, initial, note = "") {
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
    const accept = button(t(note ? "deleteAction" : "accept"), null, true, "", note ? "btn-danger" : "btn-primary");
    accept.type = "submit";
    actionRow.append(cancel, accept);
    form.onsubmit = event => {
      event.preventDefault();
      dialog.close("accept");
    };
    form.append(heading);
    if (note) form.append(node("p", note, "modal-note"));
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
  updateBulk();
  try {
    const result = await request("action", { op, key, terminal: $("terminal").value, ...args });
    setStatus(result.path ? `${t("done")} · ${result.path}` : t("done"), "success");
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
    updateBulk();
  }
}

async function trash(keys, options = {}) {
  const unique = [...new Set(keys.filter(Boolean))];
  if (!unique.length || busy) return;
  const project = options.project;
  const zcodeCount = unique.filter(key => key.startsWith("zcode:")).length;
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
  if (!await ask(confirmation, null, note)) return;
  const previousTone = statusTone;
  const succeeded = await action("trash", "", { keys: unique });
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
    setStatus(zcodeCount ? t("zcodeDeleted") : success, "success");
  } else {
    const message = statusMessage;
    const tone = statusTone || previousTone;
    await load(true, { keepScroll: true });
    setStatus(message, tone);
  }
  updateBulk();
}

function savePreference(update) {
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
  if (query && detail && detailSearchQuery === query && detailSearchMatches.length) {
    searchNavigator?.(event.shiftKey ? -1 : 1);
    return;
  }
  page = 0;
  void load(false, { jumpFirst: true });
};
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !$("settingsPopover").hidden) {
    event.preventDefault();
    closeSettings(true);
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
});
document.addEventListener("focusin", event => {
  const picker = $("agentPicker");
  if (picker && !$("agentMenu").hidden && !picker.contains(event.target)) closeAgentMenu(false);
});
$("query").oninput = () => {
  clearTimeout($("query").timer);
  $("query").timer = setTimeout(() => {
    page = 0;
    void load();
  }, 320);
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
  const pages = Math.max(1, Math.ceil(state.total / state.pageSize));
  if (page + 1 < pages) {
    page++;
    void load();
  }
};
$("bulk").onclick = () => void trash([...picked]);

let detailScrollFrame = 0;
$("detail").addEventListener("scroll", () => {
  if (detailScrollFrame) return;
  detailScrollFrame = requestAnimationFrame(() => {
    detailScrollFrame = 0;
    if (!loadMoreMessages) return;
    const panel = $("detail");
    if (panel.scrollHeight - panel.scrollTop - panel.clientHeight <= 220) loadMoreMessages();
  });
}, { passive: true });

function checkHistory() {
  if ($("auto").checked && !busy && !listAbort && !document.hidden) {
    void load(true, { keepScroll: true, silent: true });
  }
}

async function initialize() {
  try {
    const preferences = await request("preferences", {});
    language = preferences.language === "en" || preferences.language === "zh" ? preferences.language : language;
    $("terminal").value = preferences.terminal || "Ghostty";
  } catch (error) {
    setStatus(error.message, "error");
  }
  $("lang").value = language;
  labels({ rerender: false });
  await load(true, { resetScroll: true });
  setInterval(checkHistory, 5000);
  window.addEventListener("focus", checkHistory);
  window.addEventListener("pageshow", checkHistory);
  document.addEventListener("visibilitychange", checkHistory);
  $("auto").addEventListener("change", checkHistory);
}

void initialize();

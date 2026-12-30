export function cleanSummary(value) {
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

export function compactPreview(message) {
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

export function formatToolText(value) {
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

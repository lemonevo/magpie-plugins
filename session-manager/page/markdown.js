export function createMarkdown({ node, t, icon, setStatus, appendSearchText, highlighted }) {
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

  return { renderMarkdown, copyText };
}

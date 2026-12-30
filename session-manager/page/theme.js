// The launcher first loads Magpie's bridge, then hands the frame to this
// local helper. Speaking the same tiny theme handshake keeps the page in the
// host's current appearance: chosen accent, font, light/dark mode and wall.
function connectMagpieTheme() {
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
}

connectMagpieTheme();

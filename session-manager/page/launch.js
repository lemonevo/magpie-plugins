(async () => {
  const desktop = location.protocol === "wails:";
  const target = "http://127.0.0.1:48237/";
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  const bounded = (job, ms) => Promise.race([job, pause(ms)]).catch(() => undefined);
  const status = document.getElementById("status");
  const retry = document.getElementById("retry");
  retry.onclick = () => location.reload();
  function fail(message) {
    status.textContent = message;
    retry.hidden = false;
    document.body.classList.add("failed");
  }
  async function getDevice() {
    if (!desktop || !globalThis.magpie?.options) return "";
    const options = await magpie.options.get();
    if (!/^[a-f0-9]{64}$/.test(options.sessionDevice || "")) {
      options.sessionDevice = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, "0")).join("");
      await magpie.options.set(options);
    }
    return "#device=" + options.sessionDevice;
  }
  // Magpie's launch document has connect-src 'none'. Network probes here
  // always fail, even when the helper is ready. Navigate after the handshake.
  // The host injects its bridge asynchronously. Bound even the script load.
  const start = performance.now();
  while (!globalThis.magpie && performance.now() - start < (desktop ? 650 : 1800)) await pause(20);
  const bridge = bounded(globalThis.magpie?.ready, desktop ? 850 : 3500);
  const device = bounded(getDevice(), 1200);
  await bridge;
  const fragment = await device || "";
  const destination = globalThis.magpie?.service || (desktop && target);
  if (!destination) return fail("请检查 Magpie 服务连接后重试 / Check the Magpie connection.");
  const timeout = setTimeout(() => fail("会话管理未能打开，请确认插件已启用。 / Check that the plugin is enabled."), 3500);
  try { location.replace(destination + fragment); }
  catch { clearTimeout(timeout); fail("无法打开会话管理 / Unable to open Session Manager."); }
})();

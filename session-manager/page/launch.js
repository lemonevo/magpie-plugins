(async () => {
  if (globalThis.magpie?.ready) await globalThis.magpie.ready;
  if (location.protocol !== "wails:") {
    document.getElementById("status").textContent =
      "Open this page in Magpie for macOS. / 请在 Magpie 的 macOS 桌面应用中打开此页面。";
    return;
  }
  const target = "http://127.0.0.1:48237/";
  const probe = async () => {
    try {
      await fetch(target + "ping", { mode: "no-cors", cache: "no-store" });
      return true;
    } catch {
      return false;
    }
  };
  for (let attempt = 0; attempt < 12; attempt++) {
    if (await probe()) {
      location.replace(target);
      return;
    }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  location.replace(target);
})();

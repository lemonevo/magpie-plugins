import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const path = relative => fileURLToPath(new URL(relative, import.meta.url));
let helper;
let retry;
let enabled = false;
let attempts = 0;

function launch() {
  if (!enabled || helper) return;
  const began = Date.now();
  const arch = { x64: "amd64", arm64: "arm64" }[process.arch];
  const binary = path(`./bin/session-manager-${process.platform}-${arch}`);
  const fallback = path("./bin/session-manager");
  const executable = existsSync(binary) ? binary : existsSync(fallback) ? fallback :
    createRequire(import.meta.url).resolve(`magpie-session-manager-readers/bin/session-manager-${process.platform}-${arch}`);
  const child = spawn(executable, ["--plugin", path("./page/")], {
    stdio: ["ignore", "ignore", "inherit"],
  });
  helper = child;
  function stopped() {
    if (helper !== child) return;
    helper = undefined;
    if (Date.now() - began > 10000) attempts = 0;
    if (enabled && attempts < 6) {
      retry = setTimeout(launch, 350 * ++attempts);
      retry.unref();
    }
  }
  child.once("error", error => {
    console.error("Session Manager:", error.message);
    stopped();
  });
  child.once("exit", stopped);
  child.unref();
}

export function start() {
  if (enabled) return;
  enabled = true;
  attempts = 0;
  launch();
}

export function stop() {
  enabled = false;
  clearTimeout(retry);
  helper?.kill();
}

// Magpie 0.1.6157 calls gateway hooks only after importing the module.
export function onSignIn() {}
start();

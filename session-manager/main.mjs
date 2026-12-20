// Magpie Web only provisions a page service for packages with a host entry.
// The gateway hook and host share one module and one idempotent launcher.
import { start } from "./host.hooks.mjs";
export default async function sessionManager() {
  start();
  return {};
}

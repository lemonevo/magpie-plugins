#!/bin/sh
set -eu
if [ "$#" -lt 1 ] || [ "$#" -gt 2 ]; then
  echo "Usage: $0 PATH_TO_MAGPIE_761a2fdc_SOURCE [--binary-only|--all]" >&2
  exit 2
fi
case "${2:-}" in
  ""|--binary-only|--all) ;;
  *) echo "Unknown build option: $2" >&2; exit 2 ;;
esac
native_dir=$(cd "$(dirname "$0")" && pwd)
source_dir=$(cd "$1" && pwd)
patch_file="$source_dir/internal/sessions/sessions.go"
python3 - "$patch_file" <<'PY'
import pathlib
import sys

path = pathlib.Path(sys.argv[1])
source = path.read_text()
original = 'func CachePath() string { return filepath.Join(filepath.Dir(catalog.CachePath()), "sessions.json") }'
replacement = '''func CachePath() string {
	if root := os.Getenv("SESSION_MANAGER_CACHE_DIR"); root != "" {
		return filepath.Join(root, "sessions.json")
	}
	return filepath.Join(filepath.Dir(catalog.CachePath()), "sessions.json")
}'''
if original in source:
    path.write_text(source.replace(original, replacement, 1))
elif replacement not in source:
    raise SystemExit("Unexpected source revision. Use the pinned Magpie checkout.")
original = 'func saveCacheWithin(gap time.Duration) {'
replacement = original + '\n\tif os.Getenv("SESSION_MANAGER_NO_DISK_CACHE") == "1" { return }'
source = path.read_text()
if replacement not in source:
    if original not in source:
        raise SystemExit("Unexpected cache implementation")
    path.write_text(source.replace(original, replacement, 1))
PY
access_file="$source_dir/internal/sessions/access.go"
python3 - "$access_file" <<'PY_ACCESS'
import pathlib
import sys

path = pathlib.Path(sys.argv[1])
source = path.read_text()
original = "func currentReads() *settings.SessionReads {\n\tif ownOff() {"
replacement = """func currentReads() *settings.SessionReads {
\tif os.Getenv("SESSION_MANAGER_READ_ALL") == "1" {
\t\treturn &settings.SessionReads{Asked: true, All: true}
\t}
\tif ownOff() {"""
if original in source:
    path.write_text(source.replace(original, replacement, 1))
elif replacement not in source:
    raise SystemExit("Unexpected session access gate. Use the pinned Magpie checkout.")
PY_ACCESS
mkdir -p "$source_dir/cmd/session-manager" "$native_dir/../bin"
python3 - "$source_dir/internal/sessions/traces_gemini.go" <<'PY_GEMINI'
import pathlib
import sys

path = pathlib.Path(sys.argv[1])
source = path.read_text()
if "managerFull bool" not in source:
    source = source.replace("type geminiTraceState struct {", "type geminiTraceState struct {\n\tmanagerFull bool", 1)
    source = source.replace("if len(s.order) > 256 {", "if !s.managerFull && len(s.order) > 256 {", 1)
    path.write_text(source)
PY_GEMINI
# The pinned reader prefilters on compact JSON. Allow valid spaced JSONL
# through to the same parser without touching the original conversation.
python3 - "$source_dir/internal/sessions/content.go" <<'PY_CONTENT'
from pathlib import Path
import sys
path = Path(sys.argv[1])
source = path.read_text()
old = 'if !user && !asst {'
new = 'if !user && !asst && !managerClaudeMessage(b) {'
if new not in source:
    if source.count(old) != 1:
        raise SystemExit("unexpected Claude transcript reader")
    path.write_text(source.replace(old, new, 1))
PY_CONTENT
cp "$native_dir/minimax.go" "$source_dir/internal/sessions/session_manager_minimax.go"
cp "$native_dir/adapters.go" "$source_dir/internal/sessions/session_manager_adapters.go"
cp "$native_dir/context.go" "$source_dir/internal/sessions/session_manager_context.go"
for name in reader_test native_title organizer search group batch main remember password_ssh sources authorization service zcode_trash; do
  cp "$native_dir/$name.go" "$source_dir/cmd/session-manager/$name.go"
done
cp "$native_dir/sessions.go" "$source_dir/internal/sessions/session_manager.go"
mkdir -p "$source_dir/cmd/session-manager-iconlist"
cat > "$source_dir/cmd/session-manager-iconlist/main.go" <<'GO_ICONLIST'
package main

import (
	"encoding/json"
	"log"
	"os"

	"github.com/yetone/magpie/internal/agent"
	"github.com/yetone/magpie/internal/sessions"
)

type knownAgent struct {
	ID   string `json:"id"`
	Icon string `json:"icon"`
}

func main() {
	agents := []knownAgent{}
	for _, entry := range agent.AllKnown() {
		agents = append(agents, knownAgent{ID: entry.ID, Icon: entry.Icon})
	}
	payload := map[string]any{
		"agents":  agents,
		"readers": sessions.ManagerReaderIDs(),
	}
	if err := json.NewEncoder(os.Stdout).Encode(payload); err != nil {
		log.Fatal(err)
	}
}
GO_ICONLIST
cd "$source_dir"
# Keep the reader's patched dependency graph separate from Magpie's module.
cp "$native_dir/reader.mod" session-reader.mod
cp "$native_dir/reader.sum" session-reader.sum
if [ "${2:-}" != "--binary-only" ]; then
python3 - "$source_dir/internal/gui/assets/icons" "$native_dir/../page/icons" "$source_dir" "$native_dir/main.go" <<'PY_ICONS'
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys

source = pathlib.Path(sys.argv[1])
target = pathlib.Path(sys.argv[2])
source_root = pathlib.Path(sys.argv[3])
main_source = pathlib.Path(sys.argv[4]).read_text()
image_suffixes = {".svg", ".png", ".jpg", ".jpeg", ".webp"}

run_env = os.environ | {"CGO_ENABLED": "0"}
run_env.pop("GOOS", None)
run_env.pop("GOARCH", None)
registry_run = subprocess.run(
    ["go", "run", "-modfile=session-reader.mod", "-mod=readonly", "./cmd/session-manager-iconlist"],
    cwd=source_root,
    env=run_env,
    capture_output=True,
    text=True,
)
if registry_run.returncode != 0:
    sys.stderr.write(registry_run.stderr)
    raise SystemExit("could not read Magpie's agent icon registry")
try:
    registry = json.loads(registry_run.stdout)
except json.JSONDecodeError as error:
    sys.stderr.write(registry_run.stdout)
    sys.stderr.write(registry_run.stderr)
    raise SystemExit(f"invalid agent icon registry output: {error}")

mainstream_match = re.search(
    r"var mainstreamAgentIDs = map\[string\]bool\s*\{(.*?)\n\}",
    main_source,
    re.S,
)
if not mainstream_match:
    raise SystemExit("could not read mainstreamAgentIDs from native/main.go")
mainstream = set(re.findall(r'"([^"]+)"\s*:\s*true', mainstream_match.group(1)))

available = {}
for path in sorted(source.iterdir(), key=lambda item: item.name):
    if path.is_file() and path.suffix.lower() in image_suffixes:
        available[path.stem] = path.name

known_icons = {}
required = set()
missing = set()
for entry in registry.get("agents", []):
    agent_id = str(entry.get("id") or "")
    icon = str(entry.get("icon") or "")
    if agent_id:
        known_icons[agent_id] = icon
    if icon and icon != "generic":
        if icon in available:
            required.add(icon)
        else:
            missing.add(icon)
for agent_id in mainstream | set(registry.get("readers", [])):
    icon = known_icons[agent_id] if agent_id in known_icons else agent_id
    if icon in available:
        required.add(icon)

if missing:
    raise SystemExit("referenced Magpie icons are missing from the source checkout: " + ", ".join(sorted(missing)))

target.mkdir(parents=True, exist_ok=True)
for name in sorted(required):
    shutil.copy2(source / available[name], target / available[name])

manifest = {name: available[name] for name in sorted(required)}
(target / "manifest.json").write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n")
(target / "manifest.js").write_text(
    "globalThis.AGENT_ICON_FILES = "
    + json.dumps(manifest, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    + ";\n"
)

kept_files = {available[name] for name in required}
obsolete = [
    str(path)
    for path in sorted(target.iterdir(), key=lambda item: item.name)
    if path.is_file()
    and path.suffix.lower() in image_suffixes
    and path.name not in kept_files
]
if obsolete:
    trashed = subprocess.run(["/usr/bin/trash", *obsolete])
    if trashed.returncode != 0:
        raise SystemExit("trash failed while removing unreferenced packaged icons")
PY_ICONS
fi
build_binary() {
  target_os=$1
  target_arch=$2
  CGO_ENABLED=0 GOOS="$target_os" GOARCH="$target_arch" go build -modfile=session-reader.mod -mod=readonly -trimpath -buildvcs=false -ldflags="-s -w" -o "$native_dir/../bin/session-manager-$target_os-$target_arch" ./cmd/session-manager
  if [ "$target_os" = "$(go env GOHOSTOS)" ] && [ "$target_arch" = "$(go env GOHOSTARCH)" ]; then
    alias_path="$native_dir/../bin/session-manager"
    if [ "$(readlink "$alias_path" || true)" != "session-manager-$target_os-$target_arch" ] && { [ -e "$alias_path" ] || [ -L "$alias_path" ]; }; then
      trash "$alias_path"
    fi
    if [ ! -L "$alias_path" ]; then
      ln -s "session-manager-$target_os-$target_arch" "$alias_path"
    fi
  fi
}
if [ "${2:-}" = "--all" ]; then
  build_binary darwin arm64
  build_binary darwin amd64
  build_binary linux arm64
  build_binary linux amd64
else
  build_binary "${GOOS:-$(go env GOOS)}" "${GOARCH:-$(go env GOARCH)}"
fi

#!/usr/bin/env bash
# uninstall.sh — 卸载 dsh-infinite-gen-n（无限N代）
#
# 做三件事：摘掉 profile 依赖条目 → 清理 AGENTS.md 受管区块 → 删三处插件目录。
# 不碰：sessions/、credentials、plugin-backups/（除非 -P）、其他插件。
#
# 用法：
#   ./uninstall.sh
#   ./uninstall.sh -p desktop -n      # dry-run
#   ./uninstall.sh -P                 # 连 plugin-backups 一起清掉（不可恢复）
set -euo pipefail

# 释放当前工作目录（防止用户在 ~/.dsh/plugins/dsh-infinite-gen-n 内直接执行 ./uninstall.sh）
cd "${TMPDIR:-/tmp}" 2>/dev/null || cd /

PLUGIN="dsh-infinite-gen-n"
PROFILE="desktop"
DRY_RUN=0
PURGE_BACKUPS=0

say()  { printf '\n==> %s\n' "$*"; }
ok()   { printf '    [OK] %s\n' "$*"; }
warn() { printf '    [!]  %s\n' "$*"; }

while getopts ":p:nP" opt; do
  case "$opt" in
    p) PROFILE="$OPTARG" ;;
    n) DRY_RUN=1 ;;
    P) PURGE_BACKUPS=1 ;;
    *) ;;
  esac
done

if [ -z "${DSH_HOME:-}" ]; then
  for cand_home in \
    "$HOME/.dsh" \
    "$HOME/Library/Application Support/DeepSeek Harness/dsh-home" \
    "$HOME/.config/DeepSeek Harness/dsh-home"
  do
    if [ -d "$cand_home" ]; then
      DSH_HOME="$cand_home"
      break
    fi
  done
  DSH_HOME="${DSH_HOME:-$HOME/.dsh}"
fi
[ -d "$DSH_HOME" ] || { printf '[X] DSH_HOME 不存在：%s\n' "$DSH_HOME" >&2; exit 3; }
DSH_HOME="$(cd "$DSH_HOME" && pwd)"
say "DSH_HOME = $DSH_HOME"

iter_runtime_dep_dirs() {
  for cand_rt in \
    "$DSH_HOME/dsh-runtimes/"*/dependencies \
    "$DSH_HOME/runtime/"*/dependencies \
    "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/"*/dependencies \
    "$HOME/Applications/DeepSeek Harness.app/Contents/Resources/runtime/"*/dependencies \
    "/opt/DeepSeek Harness/resources/runtime/"*/dependencies \
    "$HOME/.local/share/DeepSeek Harness/resources/runtime/"*/dependencies
  do
    [ -d "$cand_rt" ] && printf '%s\n' "$cand_rt"
  done
}

find_node_bin() {
  if [ -n "${DSH_NODE_EXECUTABLE:-}" ] && [ -x "${DSH_NODE_EXECUTABLE}" ]; then
    printf '%s\n' "$DSH_NODE_EXECUTABLE"
    return 0
  fi
  local cand_rt=""
  while IFS= read -r cand_rt; do
    [ -n "$cand_rt" ] || continue
    for nbin in "$cand_rt/node/bin/node" "$cand_rt/node/node"; do
      if [ -x "$nbin" ]; then
        printf '%s\n' "$nbin"
        return 0
      fi
    done
  done <<EOF_RT
$(iter_runtime_dep_dirs)
EOF_RT
  if command -v node >/dev/null 2>&1; then
    command -v node
    return 0
  fi
  for nbin in /opt/homebrew/bin/node /usr/local/bin/node "$HOME/.volta/bin/node"; do
    if [ -x "$nbin" ]; then
      printf '%s\n' "$nbin"
      return 0
    fi
  done
  return 1
}

if [ -f "$DSH_HOME/plugins/$PLUGIN/lib/host-patch/agents-md.js" ]; then
  if [ "$DRY_RUN" = "1" ]; then
    ok "DRY-RUN 将清理 ${DSH_HOME}/AGENTS.md 中的受管区块"
  else
    _node="$(find_node_bin 2>/dev/null || true)"
    if [ -n "$_node" ]; then
      if "$_node" "$DSH_HOME/plugins/$PLUGIN/lib/host-patch/agents-md.js" remove "$DSH_HOME" >/dev/null 2>&1; then
        ok "已清理 ${DSH_HOME}/AGENTS.md 中的受管区块"
      fi
    fi
  fi
fi

PROFILE_DIR="$DSH_HOME/profiles/$PROFILE"
PJ="$PROFILE_DIR/package.json"

say "清理 profile 依赖与 pnpm 锁文件"
if [ "$DRY_RUN" = "0" ] && [ -f "$PJ" ]; then
  if [ "$PROFILE" = "desktop" ]; then
    removed_pnpm=0
    while IFS= read -r cand_rt; do
      [ -n "$cand_rt" ] || continue
      bundled_node=""
      for nbin in "$cand_rt/node/bin/node" "$cand_rt/node/node"; do
        [ -x "$nbin" ] && bundled_node="$nbin" && break
      done
      bundled_pnpm=""
      for pbin in "$cand_rt/pnpm/bin/pnpm.mjs" "$cand_rt/pnpm/bin/pnpm.cjs"; do
        [ -f "$pbin" ] && bundled_pnpm="$pbin" && break
      done
      if [ -n "$bundled_node" ] && [ -n "$bundled_pnpm" ]; then
        if (cd "$PROFILE_DIR" && "$bundled_node" "$bundled_pnpm" remove "$PLUGIN" >/dev/null 2>&1); then
          ok "已通过内置 pnpm remove 移除 ${PLUGIN}"
          removed_pnpm=1
          break
        fi
      fi
    done <<EOF_RT
$(iter_runtime_dep_dirs)
EOF_RT
    if [ "$removed_pnpm" = "0" ] && command -v pnpm >/dev/null 2>&1; then
      (cd "$PROFILE_DIR" && pnpm remove "$PLUGIN" >/dev/null 2>&1) && ok "已通过 pnpm remove 移除 ${PLUGIN}" || true
    fi
  elif command -v dsh >/dev/null 2>&1; then
    DSH_HOME="$DSH_HOME" dsh plugin --profile "$PROFILE" remove "$PLUGIN" >/dev/null 2>&1 && ok "已通过 dsh plugin remove 移除 ${PLUGIN}" || true
  fi
fi

if [ -f "$PJ" ]; then
  if grep -q "\"$PLUGIN\"" "$PJ"; then
    if [ "$DRY_RUN" = "1" ]; then
      ok "DRY-RUN 将从 package.json 移除 ${PLUGIN}"
    else
      cp "$PJ" "$PJ.bak-$(date +%Y%m%d-%H%M%S)"
      node_bin="$(find_node_bin 2>/dev/null || true)"
      if [ -n "$node_bin" ]; then
        "$node_bin" - "$PJ" "$PLUGIN" <<'NODE'
const fs = require('node:fs');
const file = process.argv[2];
const plugin = process.argv[3];
const json = JSON.parse(fs.readFileSync(file, 'utf8'));
for (const sec of ['dependencies', 'devDependencies', 'peerDependencies']) {
  if (json[sec] && Object.prototype.hasOwnProperty.call(json[sec], plugin)) delete json[sec][plugin];
}
if (json.dsh && json.dsh.profile && Array.isArray(json.dsh.profile.bundles)) {
  json.dsh.profile.bundles = json.dsh.profile.bundles.filter((x) => x !== plugin);
}
const tmp = file + '.genn.tmp';
fs.writeFileSync(tmp, JSON.stringify(json, null, 2) + '\n');
fs.renameSync(tmp, file);
NODE
        ok "已从 package.json 摘掉 ${PLUGIN}（已留 .bak）"
      elif command -v python3 >/dev/null 2>&1; then
        python3 - "$PJ" "$PLUGIN" <<'PY'
import json, os, sys
p, plugin = sys.argv[1], sys.argv[2]
with open(p, 'r', encoding='utf-8') as f:
    data = json.load(f)
for sec in ('dependencies', 'devDependencies', 'peerDependencies'):
    if isinstance(data.get(sec), dict):
        data[sec].pop(plugin, None)
bundles = data.get('dsh', {}).get('profile', {}).get('bundles')
if isinstance(bundles, list):
    data['dsh']['profile']['bundles'] = [x for x in bundles if x != plugin]
tmp = p + '.genn.tmp'
with open(tmp, 'w', encoding='utf-8') as f:
    json.dump(data, f, ensure_ascii=False, indent=2)
    f.write('\n')
os.replace(tmp, p)
PY
        ok "已从 package.json 摘掉 ${PLUGIN}（已留 .bak）"
      else
        warn "缺少 node/python3，跳过直接改写 package.json 以避免 JSON 格式破坏"
      fi
    fi
  else
    ok "package.json 中已无 ${PLUGIN} 残留"
  fi
else
  warn "profile package.json 不存在：${PJ}"
fi

TARGETS=(
  "$DSH_HOME/profiles/$PROFILE/node_modules/$PLUGIN"
  "$DSH_HOME/node_modules/$PLUGIN"
  "$DSH_HOME/plugins/$PLUGIN"
)

say "删除安装目录"
for t in "${TARGETS[@]}"; do
  if [ -L "$t" ]; then
    if [ "$DRY_RUN" = "1" ]; then ok "DRY-RUN 将删除链接 ${t}"
    else rm -f "$t"; ok "已删除链接 ${t}"; fi
  elif [ -e "$t" ]; then
    if [ "$DRY_RUN" = "1" ]; then ok "DRY-RUN 将删除 ${t}"
    else
      chmod -R u+w "$t" 2>/dev/null || true
      rm -rf "$t"
      ok "已删除 ${t}"
    fi
  else
    ok "已清理或不存在：${t}"
  fi
done

if [ "$PURGE_BACKUPS" = "1" ] && [ -d "$DSH_HOME/plugin-backups" ]; then
  if [ "$DRY_RUN" = "1" ]; then ok "DRY-RUN 将删除 plugin-backups"
  else
    chmod -R u+w "$DSH_HOME/plugin-backups" 2>/dev/null || true
    rm -rf "$DSH_HOME/plugin-backups"
    ok "已删除 plugin-backups"
  fi
fi

printf '\n'
if [ "$DRY_RUN" = "1" ]; then
  printf 'DRY-RUN 完成，未改动任何文件。\n'
else
  printf 'UNINSTALL-OK：已卸载 %s（重启 DeepSeek Harness 后生效）\n' "$PLUGIN"
fi

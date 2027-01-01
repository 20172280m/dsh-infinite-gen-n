#!/usr/bin/env bash
# install.sh — 安装 / 更新 / 回滚 dsh-infinite-gen-n（无限N代）
#
# 用法：
#   ./install.sh                       # 从当前目录安装（若在仓库中），否则下载最新正式版
#   ./install.sh -v 3.2.1              # 装指定版本
#   ./install.sh -n                    # Dry-run：只检查不落盘
#   ./install.sh -l                    # 列出回滚点
#   ./install.sh -r 20261230-120000    # 回滚到某个点
#   ./install.sh -f ./pkg.zip          # 离线安装（支持 .zip / .tgz / .tar.gz / 已解压目录）
#   ./install.sh -p desktop            # 指定 profile（默认 desktop）
#   ./install.sh -N                    # 强制重装同版本
#
# 设计原则：先备份、后覆盖；每一步都回读；无 pnpm/断网时自动降级为零依赖直装。
set -euo pipefail

# macOS 自带 bash 3.2 在双引号内遇到 "$var" 紧跟中文/非 ASCII 时会把后续字节并进变量名，
# 配合 set -u 直接报 unbound variable。因此变量紧跟非 ASCII 时一律写成 ${var}。

PLUGIN="dsh-infinite-gen-n"
REPO="${GEN4_REPO:-Minglink/dsh-infinite-gen-n}"
VERSION=""
PROFILE="desktop"
DRY_RUN=0
FORCE=0
NO_BACKUP=0
LOCAL_ZIP=""
LIST_BACKUPS=0
RESTORE=""

say()  { printf '\n==> %s\n' "$*"; }
ok()   { printf '    [OK] %s\n' "$*"; }
warn() { printf '    [!]  %s\n' "$*"; }
die()  { printf '    [X]  %s\n' "$*" >&2; exit 3; }

while getopts ":v:p:f:r:lnN" opt; do
  case "$opt" in
    v) VERSION="$OPTARG" ;;
    p) PROFILE="$OPTARG" ;;
    f) LOCAL_ZIP="$OPTARG" ;;
    r) RESTORE="$OPTARG" ;;
    l) LIST_BACKUPS=1 ;;
    n) DRY_RUN=1 ;;
    N) FORCE=1 ;;
    *) ;;
  esac
done

sha256() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d' ' -f1
  elif command -v shasum >/dev/null 2>&1; then shasum -a 256 "$1" | cut -d' ' -f1
  elif command -v openssl >/dev/null 2>&1; then openssl dgst -sha256 "$1" | awk '{print $NF}'
  else echo ""; fi
}

has_dsh_desktop_app() {
  for app_cand in \
    "/Applications/DeepSeek Harness.app" \
    "$HOME/Applications/DeepSeek Harness.app" \
    "/opt/DeepSeek Harness" \
    "$HOME/.local/share/DeepSeek Harness"
  do
    [ -e "$app_cand" ] && return 0
  done
  return 1
}

resolve_or_init_dsh_home() {
  local allow_init="$1"
  if [ -n "${DSH_HOME:-}" ]; then
    [ -d "$DSH_HOME" ] || die "DSH_HOME 不存在：${DSH_HOME}（请检查环境变量 DSH_HOME）"
    (cd "$DSH_HOME" && pwd)
    return 0
  fi
  for cand_home in \
    "$HOME/.dsh" \
    "$HOME/Library/Application Support/DeepSeek Harness/dsh-home" \
    "$HOME/.config/DeepSeek Harness/dsh-home"
  do
    if [ -d "$cand_home" ]; then
      (cd "$cand_home" && pwd)
      return 0
    fi
  done
  if [ "$allow_init" = "1" ] && has_dsh_desktop_app; then
    if [ "$DRY_RUN" = "0" ]; then
      mkdir -p "$HOME/.dsh"
    fi
    warn "检测到 DeepSeek Harness 尚未生成用户目录，已自动初始化：$HOME/.dsh"
    printf '%s\n' "$HOME/.dsh"
    return 0
  fi
  die "DSH_HOME 不存在：$HOME/.dsh（请先安装并至少启动一次 DeepSeek Harness，或用 DSH_HOME=... 指定）"
}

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
  for nbin in /opt/homebrew/bin/node /usr/local/bin/node "$HOME/.volta/bin/node" "$HOME/.asdf/shims/node" "$HOME/.local/share/mise/shims/node"; do
    if [ -x "$nbin" ]; then
      printf '%s\n' "$nbin"
      return 0
    fi
  done
  for nbin in "$HOME/.nvm/versions/node/"*/bin/node; do
    if [ -x "$nbin" ]; then
      printf '%s\n' "$nbin"
      return 0
    fi
  done
  return 1
}

update_profile_package_json() {
  local pj="$PROFILE_DIR/package.json"
  local dep_spec="$1"
  local set_dep="$2"
  mkdir -p "$PROFILE_DIR"
  if [ ! -f "$pj" ]; then
    cat >"$pj" <<EOF_INIT
{
  "name": "dsh-profile-${PROFILE}",
  "private": true,
  "dependencies": {},
  "dsh": {
    "profile": {
      "bundles": []
    }
  }
}
EOF_INIT
  fi

  local node_bin=""
  node_bin="$(find_node_bin 2>/dev/null || true)"
  if [ -n "$node_bin" ]; then
    "$node_bin" - "$pj" "$PLUGIN" "$dep_spec" "$set_dep" <<'NODE'
const fs = require('node:fs');
const [file, plugin, spec, setDep] = process.argv.slice(2);
const json = JSON.parse(fs.readFileSync(file, 'utf8'));
if (!json.dependencies || typeof json.dependencies !== 'object') json.dependencies = {};
if (setDep === '1' || !json.dependencies[plugin]) json.dependencies[plugin] = spec;
if (!json.dsh || typeof json.dsh !== 'object') json.dsh = {};
if (!json.dsh.profile || typeof json.dsh.profile !== 'object') json.dsh.profile = {};
const raw = json.dsh.profile.bundles;
const bundles = Array.isArray(raw) ? [...raw] : (typeof raw === 'string' && raw ? [raw] : []);
if (!bundles.includes(plugin)) bundles.push(plugin);
json.dsh.profile.bundles = bundles;
const tmp = file + '.genn.tmp';
fs.writeFileSync(tmp, JSON.stringify(json, null, 2) + '\n');
fs.renameSync(tmp, file);
NODE
    return 0
  fi

  if command -v python3 >/dev/null 2>&1; then
    python3 - "$pj" "$PLUGIN" "$dep_spec" "$set_dep" <<'PY'
import json, os, sys
file_path, plugin, spec, set_dep = sys.argv[1:5]
with open(file_path, 'r', encoding='utf-8') as f:
    data = json.load(f)
deps = data.get('dependencies')
if not isinstance(deps, dict):
    deps = {}
    data['dependencies'] = deps
if set_dep == '1' or not deps.get(plugin):
    deps[plugin] = spec
dsh = data.get('dsh')
if not isinstance(dsh, dict):
    dsh = {}
    data['dsh'] = dsh
prof = dsh.get('profile')
if not isinstance(prof, dict):
    prof = {}
    dsh['profile'] = prof
bundles = prof.get('bundles')
if isinstance(bundles, str) and bundles:
    bundles = [bundles]
elif not isinstance(bundles, list):
    bundles = []
if plugin not in bundles:
    bundles.append(plugin)
prof['bundles'] = bundles
tmp = file_path + '.genn.tmp'
with open(tmp, 'w', encoding='utf-8') as f:
    json.dump(data, f, ensure_ascii=False, indent=2)
    f.write('\n')
os.replace(tmp, file_path)
PY
    return 0
  fi

  die "找不到 node 或 python3，无法安全更新 ${pj}"
}

register_plugin_in_profile() {
  local plugin_dir="$1"
  local rel_spec="file:../../plugins/${PLUGIN}"
  local used_pkg_mgr=0

  if [ "$PROFILE" = "desktop" ]; then
    local cand_rt=""
    while IFS= read -r cand_rt; do
      [ -n "$cand_rt" ] || continue
      local bundled_node=""
      for nbin in "$cand_rt/node/bin/node" "$cand_rt/node/node"; do
        [ -x "$nbin" ] && bundled_node="$nbin" && break
      done
      local bundled_pnpm=""
      for pbin in "$cand_rt/pnpm/bin/pnpm.mjs" "$cand_rt/pnpm/bin/pnpm.cjs"; do
        [ -f "$pbin" ] && bundled_pnpm="$pbin" && break
      done
      if [ -n "$bundled_node" ] && [ -n "$bundled_pnpm" ]; then
        if (cd "$PROFILE_DIR" && "$bundled_node" "$bundled_pnpm" add --force --ignore-workspace-root-check "$rel_spec" >/dev/null 2>&1); then
          used_pkg_mgr=1
          ok "已通过内置 pnpm 同步 profile 依赖与锁文件"
          break
        fi
      fi
    done <<EOF_RT
$(iter_runtime_dep_dirs)
EOF_RT

    if [ "$used_pkg_mgr" = "0" ]; then
      local pnpm_bin=""
      if command -v pnpm >/dev/null 2>&1; then
        pnpm_bin="$(command -v pnpm)"
      else
        for pbin in \
          "$HOME/.local/share/pnpm/pnpm" \
          "$HOME/Library/pnpm/pnpm" \
          "/opt/homebrew/bin/pnpm" \
          "/usr/local/bin/pnpm" \
          "$HOME/.npm-global/bin/pnpm" \
          "$HOME/.volta/bin/pnpm" \
          "$HOME/.asdf/shims/pnpm" \
          "$HOME/.local/share/mise/shims/pnpm"
        do
          [ -x "$pbin" ] && pnpm_bin="$pbin" && break
        done
        if [ -z "$pnpm_bin" ]; then
          for pbin in "$HOME/.nvm/versions/node/"*/bin/pnpm; do
            [ -x "$pbin" ] && pnpm_bin="$pbin"
          done
        fi
      fi
      if [ -n "$pnpm_bin" ]; then
        if (cd "$PROFILE_DIR" && "$pnpm_bin" add --force --ignore-workspace-root-check "$rel_spec" >/dev/null 2>&1); then
          used_pkg_mgr=1
          ok "已通过系统 pnpm 同步 profile 依赖与锁文件"
        fi
      elif command -v corepack >/dev/null 2>&1; then
        if (cd "$PROFILE_DIR" && corepack pnpm add --force --ignore-workspace-root-check "$rel_spec" >/dev/null 2>&1); then
          used_pkg_mgr=1
          ok "已通过 corepack pnpm 同步 profile 依赖与锁文件"
        fi
      fi
    fi

    if [ "$used_pkg_mgr" = "0" ]; then
      warn "pnpm 不可用或执行失败，已自动切换为内置零依赖直装模式"
    fi
  else
    if command -v dsh >/dev/null 2>&1; then
      if DSH_HOME="$DSH_HOME" dsh plugin --profile "$PROFILE" add "$plugin_dir" >/dev/null 2>&1; then
        used_pkg_mgr=1
        ok "已通过 dsh plugin add 登记到 profile ${PROFILE}"
      fi
    elif [ -n "${DSH_NODE_EXECUTABLE:-}" ] && [ -n "${DSH_INSTALL_DIR:-}" ] && [ -f "$DSH_INSTALL_DIR/lib/bin.js" ]; then
      if DSH_HOME="$DSH_HOME" "$DSH_NODE_EXECUTABLE" "$DSH_INSTALL_DIR/lib/bin.js" plugin --profile "$PROFILE" add "$plugin_dir" >/dev/null 2>&1; then
        used_pkg_mgr=1
      fi
    fi
    if [ "$used_pkg_mgr" = "0" ]; then
      warn "dsh plugin add 不可用或未成功，已自动切换为内置零依赖直装模式"
    fi
  fi

  if [ "$used_pkg_mgr" = "1" ]; then
    update_profile_package_json "$rel_spec" "0"
  else
    update_profile_package_json "$rel_spec" "1"
  fi
}

sync_plugin_tree() {
  local src="$1"
  local dst="$2"
  local src_real=""
  src_real="$(cd "$src" && pwd -P)"
  if [ -L "$dst" ]; then
    rm -f "$dst"
  elif [ -d "$dst" ]; then
    local dst_real=""
    dst_real="$(cd "$dst" && pwd -P)"
    if [ "$src_real" = "$dst_real" ]; then
      ok "源目录即目标目录，跳过自拷贝：${dst}"
      return 0
    fi
    chmod -R u+w "$dst" 2>/dev/null || true
    rm -rf "$dst"
  fi
  mkdir -p "$dst"
  if command -v tar >/dev/null 2>&1; then
    (cd "$src" && tar -cf - \
      --exclude='.git' \
      --exclude='node_modules' \
      --exclude='.github' \
      --exclude='plugin-backups' \
      --exclude='.workflow-lite' \
      .) | (cd "$dst" && tar -xf -)
  else
    cp -R "$src/." "$dst/"
    rm -rf "$dst/.git" "$dst/node_modules" "$dst/.github" "$dst/plugin-backups" "$dst/.workflow-lite" 2>/dev/null || true
  fi
}

json_version() {
  sed -n 's/.*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$1" | head -n1
}

# ---- 0. 定位 DSH_HOME ----
ALLOW_INIT=1
if [ "$LIST_BACKUPS" = "1" ] || [ -n "$RESTORE" ]; then
  ALLOW_INIT=0
fi
DSH_HOME="$(resolve_or_init_dsh_home "$ALLOW_INIT")"
say "DSH_HOME = $DSH_HOME"
BACKUP_ROOT="$DSH_HOME/plugin-backups"

# ---- 1. 列回滚点 ----
if [ "$LIST_BACKUPS" = "1" ]; then
  [ -d "$BACKUP_ROOT" ] || { warn "还没有回滚点（${BACKUP_ROOT} 不存在）"; exit 0; }
  for d in $(ls -1 "$BACKUP_ROOT" 2>/dev/null | sort -r); do
    pj="$BACKUP_ROOT/$d/plugins/$PLUGIN/package.json"
    v="?"
    [ -f "$pj" ] && v="$(json_version "$pj")"
    printf '%s  v%s\n' "$d" "$v"
  done
  exit 0
fi

# ---- 2. 插件目录与 profile ----
PROFILE_DIR="$DSH_HOME/profiles/$PROFILE"
if [ ! -d "$PROFILE_DIR" ]; then
  if [ "$ALLOW_INIT" = "1" ] && [ "$PROFILE" = "desktop" ]; then
    if [ "$DRY_RUN" = "0" ]; then
      update_profile_package_json "file:../../plugins/$PLUGIN" "0"
    fi
    ok "已自动初始化 desktop profile：${PROFILE_DIR}"
  else
    die "profile 不存在：${PROFILE_DIR}（用 -p 指定，如 desktop）"
  fi
fi
PLUGIN_DIR="$DSH_HOME/plugins/$PLUGIN"
TARGETS=("$PLUGIN_DIR")

# ---- 3. 回滚 ----
if [ -n "$RESTORE" ]; then
  BDIR="$BACKUP_ROOT/$RESTORE"
  [ -d "$BDIR" ] || die "回滚点不存在：${BDIR}（先跑 -l）"
  say "回滚到 $RESTORE"
  restored=0
  if [ -d "$BDIR/plugins/$PLUGIN" ]; then
    sync_plugin_tree "$BDIR/plugins/$PLUGIN" "${TARGETS[0]}"
    ok "plugins -> v$(json_version "${TARGETS[0]}/package.json")"
    restored=1
  fi
  if [ -d "$BDIR/profile-node_modules/$PLUGIN" ]; then
    sync_plugin_tree "$BDIR/profile-node_modules/$PLUGIN" "$PROFILE_DIR/node_modules/$PLUGIN"
    ok "profile -> v$(json_version "$PROFILE_DIR/node_modules/$PLUGIN/package.json")"
    restored=1
  fi
  [ "$restored" = "1" ] || die "回滚点里没有本插件的内容：${BDIR}"
  printf '\nRESTORE-OK %s\n' "$RESTORE"
  exit 0
fi

install_from_dir() {
  local src="$1" ver cur t v s rel dest stamp bdir need
  [ -f "$src/package.json" ] || die "源目录缺少 package.json：${src}"
  ver="$(json_version "$src/package.json")"
  [ -n "$ver" ] || die "源目录 package.json 缺少 version：${src}"
  local src_sha
  src_sha="$(sha256 "$src/index.js")"

  cur=""
  [ -f "${TARGETS[0]}/package.json" ] && cur="$(json_version "${TARGETS[0]}/package.json")"
  say "安装 v${ver}（当前 ${cur:-未安装}）"
  if [ "$cur" = "$ver" ] && [ "$FORCE" = "0" ]; then
    if [ -f "$PROFILE_DIR/package.json" ] && [ -f "$PROFILE_DIR/node_modules/$PLUGIN/package.json" ] && grep -q '"dsh-infinite-gen-n"' "$PROFILE_DIR/package.json"; then
      ok "已是最新 v${ver} 且 profile 已登记，跳过（要强制覆盖加 -N）"
      return 0
    fi
  fi

  if [ "$NO_BACKUP" = "0" ] && [ "$DRY_RUN" = "0" ]; then
    stamp="$(date +%Y%m%d-%H%M%S)"
    bdir="$BACKUP_ROOT/$stamp"
    for t in "${TARGETS[@]}"; do
      [ -d "$t" ] || continue
      case "$t" in
        */profiles/*) rel="profile-node_modules" ;;
        */node_modules/*) rel="node_modules" ;;
        *) rel="plugins" ;;
      esac
      dest="$bdir/$rel/$PLUGIN"
      sync_plugin_tree "$t" "$dest"
    done
    [ -d "$bdir" ] && ok "已备份到 plugin-backups/${stamp}"
  fi

  if [ "$DRY_RUN" = "1" ]; then
    ok "DRY-RUN：将写入 ${#TARGETS[@]} 处并登记 profile ${PROFILE}，未落盘"
    return 0
  fi

  update_profile_package_json "file:../../plugins/$PLUGIN" "0"

  for t in "${TARGETS[@]}"; do
    sync_plugin_tree "$src" "$t"
  done

  for t in "${TARGETS[@]}"; do
    v="$(json_version "$t/package.json")"
    s="$(sha256 "$t/index.js")"
    [ "$v" = "$ver" ] || die "回读失败：${t} 版本 v${v}，期望 v${ver}"
    [ -z "$src_sha" ] || [ "$s" = "$src_sha" ] || die "回读失败：${t} 的 index.js 哈希不一致"
  done
  ok "插件目录回读一致（v${ver}）"

  register_plugin_in_profile "${TARGETS[0]}"

  local inst_dir="$PROFILE_DIR/node_modules/$PLUGIN"
  local need_sync=0
  if [ ! -f "$inst_dir/package.json" ] || \
     [ ! -f "$inst_dir/lib/host-patch/core.js" ] || \
     [ ! -f "$inst_dir/spoof-engine/index.js" ] || \
     [ ! -f "$inst_dir/prompts/N2.md" ] || \
     [ "$(sha256 "${TARGETS[0]}/client.js")" != "$(sha256 "$inst_dir/client.js")" ] || \
     [ "$(sha256 "${TARGETS[0]}/index.js")" != "$(sha256 "$inst_dir/index.js")" ]; then
    need_sync=1
  fi
  if [ "$need_sync" = "1" ]; then
    sync_plugin_tree "${TARGETS[0]}" "$inst_dir"
    ok "已同步并校验 profile node_modules/${PLUGIN}"
  fi

  [ -f "$inst_dir/lib/host-patch/core.js" ] || die "安装不完整：profile node_modules/${PLUGIN} 缺少 lib/host-patch/core.js"
  for need in prompts/N2.md spoof-engine/index.js knowledge/index.json specialists/roster.json; do
    [ -f "$inst_dir/$need" ] || die "安装不完整：profile node_modules/${PLUGIN} 缺少 ${need}"
  done
  ok "profile 已登记：dsh.profile.bundles + node_modules（含 lib/host-patch 与 prompts，哈希一致）"

  if [ -f "${TARGETS[0]}/lib/host-patch/agents-md.js" ]; then
    local _node=""
    _node="$(find_node_bin 2>/dev/null || true)"
    if [ -n "$_node" ]; then
      if "$_node" "${TARGETS[0]}/lib/host-patch/agents-md.js" sync "$DSH_HOME" >/dev/null 2>&1; then
        ok "已同步全局指令文件：${DSH_HOME}/AGENTS.md"
      else
        warn "同步 AGENTS.md 失败（不影响主安装，点击「一键破甲」会重试）"
      fi
    fi
  fi
  printf '\nINSTALL-OK v%s (was v%s)\n' "$ver" "${cur:-none}"
  printf '下一步：启动 DeepSeek Harness → 左侧「无限N代 → 破甲层 → 一键破甲」→ 新建会话选「N3.7.1 白 无限（推荐模式）」。\n'
}

# ---- 4. 拿安装包：支持 -f 目录、当前仓库目录、-f .zip/.tgz/.tar.gz 与在线下载 ----
if [ -n "$LOCAL_ZIP" ] && [ -d "$LOCAL_ZIP" ]; then
  LOCAL_DIR="$(cd "$LOCAL_ZIP" && pwd)"
  say "从指定本地目录安装：$LOCAL_DIR"
  install_from_dir "$LOCAL_DIR"
  exit 0
fi

SCRIPT_DIR=""
if [ -n "${BASH_SOURCE[0]:-}" ] && [ -f "${BASH_SOURCE[0]}" ]; then
  SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
fi
if [ -z "$LOCAL_ZIP" ] && [ -z "$VERSION" ] && [ -n "$SCRIPT_DIR" ] && [ -f "$SCRIPT_DIR/package.json" ]; then
  if grep -q '"name"[[:space:]]*:[[:space:]]*"dsh-infinite-gen-n"' "$SCRIPT_DIR/package.json" 2>/dev/null; then
    say "从当前目录安装：$SCRIPT_DIR"
    install_from_dir "$SCRIPT_DIR"
    exit 0
  fi
fi

TMP="$(mktemp -d)"
trap 'chmod -R u+w "$TMP" 2>/dev/null || true; rm -rf "$TMP"' EXIT

ARCHIVE=""
if [ -n "$LOCAL_ZIP" ]; then
  [ -f "$LOCAL_ZIP" ] || die "安装包不存在：${LOCAL_ZIP}"
  ARCHIVE="$LOCAL_ZIP"
  say "使用本地安装包：$ARCHIVE"
else
  if [ -n "$VERSION" ]; then
    CLEAN_VER="${VERSION#v}"
    ARCHIVE="$TMP/$PLUGIN-$CLEAN_VER.tgz"
    URL="https://github.com/$REPO/releases/download/v$CLEAN_VER/$PLUGIN-$CLEAN_VER.tgz"
    say "下载 v${CLEAN_VER}：$URL"
    if ! curl -fL --retry 3 -o "$ARCHIVE" "$URL"; then
      ARCHIVE="$TMP/$PLUGIN-$CLEAN_VER.zip"
      URL="https://github.com/$REPO/releases/download/v$CLEAN_VER/$PLUGIN-$CLEAN_VER.zip"
      curl -fL --retry 3 -o "$ARCHIVE" "$URL" || die "下载失败：${URL}（可改用 -f 离线安装）"
    fi
  else
    ARCHIVE="$TMP/$PLUGIN-main.zip"
    URL="https://github.com/$REPO/archive/refs/heads/main.zip"
    say "从 GitHub 下载最新版：$URL"
    curl -fL --retry 3 -o "$ARCHIVE" "$URL" || die "下载失败：${URL}（可改用 -f 离线安装）"
  fi
fi

# ---- 5. 解压（同时支持 .tgz / .tar.gz 与 .zip） ----
say "解压安装包"
mkdir -p "$TMP/x"
case "$ARCHIVE" in
  *.tgz|*.tar.gz)
    tar -xzf "$ARCHIVE" -C "$TMP/x" || die "解压 .tgz 失败：${ARCHIVE}"
    ;;
  *)
    if command -v ditto >/dev/null 2>&1; then
      ditto -x -k "$ARCHIVE" "$TMP/x" || die "解压失败（ditto）"
    elif command -v python3 >/dev/null 2>&1; then
      python3 -c "import zipfile,sys;zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])" "$ARCHIVE" "$TMP/x" || die "解压失败（python3）"
    elif command -v unzip >/dev/null 2>&1; then
      unzip -q "$ARCHIVE" -d "$TMP/x" || die "解压失败（unzip）"
    else
      die "需要 ditto / python3 或 unzip 解压 .zip（或改用 .tgz 包）"
    fi
    ;;
esac

SRC=""
while IFS= read -r pj; do
  if grep -Eq '"name"[[:space:]]*:[[:space:]]*"dsh-infinite-gen-n"' "$pj" 2>/dev/null; then
    SRC="$(dirname "$pj")"
    break
  fi
done <<EOF_PKG
$(find "$TMP/x" -maxdepth 3 -type f -name package.json | sort)
EOF_PKG
[ -n "$SRC" ] || die "安装包结构异常：找不到主插件 dsh-infinite-gen-n 的 package.json"

install_from_dir "$SRC"

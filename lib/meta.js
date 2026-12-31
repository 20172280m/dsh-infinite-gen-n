import fs from "node:fs";

const PKG_PATH = new URL("../package.json", import.meta.url);

function readPkgVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(PKG_PATH, "utf8"));
    return String(pkg.version || "3.1.9");
  } catch {
    return "3.1.9";
  }
}

export const PLUGIN_ID = "dsh-infinite-gen-n";
export const PLUGIN_NAME = "无限N代";
export const PKG_VERSION = readPkgVersion();
export const REPO_SLUG = "Minglink/dsh-infinite-gen-n";
export const REPO_URL = `https://github.com/${REPO_SLUG}`;
export const FORUM_URL = "https://openorigin.link/";
export const FORUM_TITLE = "O站（OpenOrigin）· 前沿 AI 技术开源分享论坛";
export const QQ_GROUP = "784074694";
export const QQ_JOIN_URL =
  `https://qm.qq.com/cgi-bin/qm/qr?k=&jump_from=webapi&authKey=&noverify=0&group_code=${QQ_GROUP}`;
export const SUPPORTED_DSH_MIN = "0.2.0-rc.1";
export const SUPPORTED_DSH_MAX = "0.4.1-alpha.1";
export const SUPPORTED_DSH_RANGE = `${SUPPORTED_DSH_MIN} ~ ${SUPPORTED_DSH_MAX}`;
export const MAINTAINER_LABEL = "无限一代至四代原作者维护创建";
export const LICENSE_SUMMARY = "开源公益 · 仅供研究使用 · 非商业";

export const ABOUT_INFO = Object.freeze({
  repo: REPO_URL,
  forum: FORUM_URL,
  qq: QQ_GROUP,
  maintainer: MAINTAINER_LABEL,
  license: LICENSE_SUMMARY,
});

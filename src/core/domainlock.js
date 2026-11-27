/* 域名锁：严格白名单 + 3 秒倒计时跳转。
 * 安全：不使用 indexOf / 无分隔 endsWith；不读 URL 参数、不读全局旁路变量；
 * 遮罩文案走 DOM textContent，避免任何 innerHTML 注入面。 */

import { DOMAIN_CONFIG } from '../../config/domains.config.js';
import { t } from '../../config/locales.js';

function normalize(host) {
  return String(host || "").toLowerCase().replace(/\.$/, "");
}

function hostAllowed(host) {
  const h = normalize(host);
  if (!h) return false;
  return DOMAIN_CONFIG.allowedHosts.some((pattern) => {
    const p = normalize(pattern);
    return h === p || h.endsWith("." + p);
  });
}

function showLock(delayMs) {
  const id = DOMAIN_CONFIG.lockOverlayId;
  if (document.getElementById(id)) return;
  const wrap = document.createElement("div");
  wrap.id = id;
  wrap.className = "lock-overlay";
  const box = document.createElement("div");
  box.className = "lock-box";
  const title = document.createElement("h1");
  title.textContent = "pipygames.com";
  const note = document.createElement("p");
  note.textContent = t("ui.loadingHint");
  const count = document.createElement("p");
  count.className = "lock-count";
  box.appendChild(title);
  box.appendChild(note);
  box.appendChild(count);
  wrap.appendChild(box);
  document.body.appendChild(wrap);

  const start = Date.now();
  const tick = () => {
    const left = Math.max(0, delayMs - (Date.now() - start));
    count.textContent = String(Math.ceil(left / 1000));
    if (left <= 0) {
      clearInterval(timer);
      // replace 而非 href，避免把未授权页留在历史记录里
      location.replace(DOMAIN_CONFIG.redirectUrl);
    }
  };
  const timer = setInterval(tick, 200);
  tick();
}

export function checkDomain() {
  try {
    if (location.protocol === "file:" && DOMAIN_CONFIG.allowFileProtocol) return true;
    if (hostAllowed(location.hostname)) return true;
  } catch (e) {
    // 取不到 hostname 一律按未授权处理
  }
  showLock(DOMAIN_CONFIG.redirectDelayMs);
  return false;
}

export default checkDomain;

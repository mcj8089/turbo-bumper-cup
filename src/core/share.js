/* 社媒分享：10 个平台 + 移动端 Web Share API + Canvas 截图卡片。
 * 安全：昵称一律 textContent / 长度与字符清洗；所有外链参数 encodeURIComponent；
 * window.open 带 noopener,noreferrer；不把用户输入拼进 HTML 或 eval。 */

import { t } from '../../config/locales.js';
import { GAME_CONFIG } from '../../config/game.config.js';
import SDK from './sdk.js';

const SITE = "https://pipygames.com/games/" + GAME_CONFIG.slug;

export const SHARE_PLATFORMS = [
  { id: "facebook", label: "Facebook" },
  { id: "x", label: "X" },
  { id: "reddit", label: "Reddit" },
  { id: "discord", label: "Discord" },
  { id: "whatsapp", label: "WhatsApp" },
  { id: "telegram", label: "Telegram" },
  { id: "linkedin", label: "LinkedIn" },
  { id: "youtube", label: "YouTube" },
  { id: "tiktok", label: "TikTok" },
  { id: "instagram", label: "Instagram" },
];

const CARD_PLATFORMS = ["youtube", "tiktok", "instagram"];

export function cleanNickname(raw) {
  return String(raw == null ? "" : raw)
    .replace(/[\u0000-\u001f\u007f<>]/g, "")
    .trim()
    .slice(0, 24);
}

export function inviteText(nickname) {
  const name = cleanNickname(nickname) || "Driver";
  return t("share.invite", { name, game: "Turbo Bumper Cup" });
}

export function shareUrl() { return SITE; }

function openExternal(url) {
  try {
    const w = window.open(url, "_blank", "noopener,noreferrer");
    if (w) w.opener = null;
    return true;
  } catch (e) {
    return false;
  }
}

export async function copyText(text) {
  const s = String(text || "");
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(s);
      return true;
    }
  } catch (e) { /* 落到下面的兜底 */ }
  try {
    const ta = document.createElement("textarea");
    ta.value = s;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch (e) {
    return false;
  }
}

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function makeCard(nickname, scoreA, scoreB) {
  const W = 1080, H = 608;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const g = cv.getContext("2d");
  if (!g) return null;

  g.fillStyle = "#0d1230";
  g.fillRect(0, 0, W, H);
  const bg = await loadImage("assets/images/scene/bg_sky.png");
  if (bg) {
    // cover 裁切，避免拉伸变形
    const s = Math.max(W / bg.width, H / bg.height);
    const dw = bg.width * s, dh = bg.height * s;
    g.globalAlpha = 0.78;
    g.drawImage(bg, (W - dw) / 2, (H - dh) / 2, dw, dh);
    g.globalAlpha = 1;
  }
  const panel = await loadImage("assets/images/ui/panel_share.png");
  if (panel) g.drawImage(panel, 60, 60, W - 120, H - 120);

  g.textAlign = "center";
  g.fillStyle = "#8ff6ff";
  g.font = "bold 62px Arial, sans-serif";
  g.fillText(t("share.cardTitle"), W / 2, 190);
  g.fillStyle = "#ffffff";
  g.font = "bold 46px Arial, sans-serif";
  g.fillText(t("share.cardScore") + "  " + scoreA + " : " + scoreB, W / 2, 290);
  g.fillStyle = "#ffd9f5";
  g.font = "30px Arial, sans-serif";
  g.fillText("@" + (cleanNickname(nickname) || "Driver"), W / 2, 360);
  g.fillStyle = "#6fe3ff";
  g.font = "26px Arial, sans-serif";
  g.fillText(t("share.cardUrl"), W / 2, H - 100);

  return new Promise((resolve) => {
    try { cv.toBlob((b) => resolve(b), "image/png"); }
    catch (e) { resolve(null); }
  });
}

export async function downloadCard(blob) {
  if (!blob) return false;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "turbo-bumper-cup.png";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return true;
}

function trackShare(platform) {
  SDK.track("share", { platform: String(platform) });
}

export async function shareTo(platform, ctx) {
  const c = ctx || {};
  const nick = cleanNickname(c.nickname);
  const text = inviteText(nick);
  const url = shareUrl();

  // 移动端优先：系统分享面板
  if (c.preferNative !== false && navigator.share) {
    try {
      await navigator.share({ title: "Turbo Bumper Cup", text, url });
      trackShare(platform || "native");
      return "native";
    } catch (e) {
      if (e && e.name === "AbortError") return "abort";
    }
  }

  if (CARD_PLATFORMS.indexOf(platform) >= 0) {
    const blob = await makeCard(nick, c.scoreA || 0, c.scoreB || 0);
    await downloadCard(blob);
    await copyText(text + " " + url);
    trackShare(platform);
    return "card";
  }

  const u = encodeURIComponent(url);
  const tx = encodeURIComponent(text);
  const links = {
    facebook: "https://www.facebook.com/sharer/sharer.php?u=" + u,
    x: "https://twitter.com/intent/tweet?text=" + tx + "&url=" + u,
    reddit: "https://www.reddit.com/submit?url=" + u + "&title=" + tx,
    whatsapp: "https://wa.me/?text=" + tx + "%20" + u,
    telegram: "https://t.me/share/url?url=" + u + "&text=" + tx,
    linkedin: "https://www.linkedin.com/sharing/share-offsite/?url=" + u,
    discord: "https://discord.com/app",
  };
  if (platform === "discord") {
    await copyText(text + " " + url);
    openExternal(links.discord);
    trackShare(platform);
    return "discord";
  }
  const link = links[platform];
  if (!link) {
    await copyText(text + " " + url);
    trackShare(platform || "copy");
    return "copy";
  }
  openExternal(link);
  trackShare(platform);
  return "link";
}

export default { SHARE_PLATFORMS, shareTo, makeCard, downloadCard, copyText, inviteText, cleanNickname };

/* DOM 面板 / HUD。所有文案走 locales；用 createElement + textContent，
 * 不拼 innerHTML，昵称等用户输入绝不进入 HTML 拼接路径。 */

import { t, currentLang } from '../../config/locales.js';
import { LOCALES } from '../../config/locales.js';
import { GAME_CONFIG } from '../../config/game.config.js';
import { SHARE_PLATFORMS } from '../core/share.js';
import { isSkinUnlocked } from '../core/storage.js';
import SDK from '../core/sdk.js';

const IMG = "assets/images/ui/";

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = String(text);
  return n;
}

function imgNode(src, cls) {
  const n = document.createElement("img");
  n.src = IMG + src + ".png";
  n.alt = "";
  n.className = cls || "";
  return n;
}

function button(labelKey, onClick, cls) {
  // 补充红线 18：所有文字按钮挂 .btn 防溢出基类，文案放 .btn__label
  const b = el("button", "btn ui-btn " + (cls || ""));
  b.type = "button";
  b.style.backgroundImage = "url(" + IMG + "btn_normal.png)";
  b.appendChild(el("span", "btn__label", t(labelKey)));
  b.addEventListener("click", () => {
    try { onClick(); } catch (e) { console.warn(e); }
  });
  return b;
}

function iconButton(iconKey, labelKey, onClick) {
  const b = el("button", "icon-btn");
  b.type = "button";
  b.title = t(labelKey);
  b.setAttribute("aria-label", t(labelKey));
  b.style.backgroundImage = "url(" + IMG + iconKey + ".png)";
  b.addEventListener("click", () => { try { onClick(); } catch (e) { console.warn(e); } });
  return b;
}

function panel(kind) {
  const p = el("div", "ui-panel");
  p.style.backgroundImage = "url(" + IMG + kind + ".png)";
  return p;
}

function overlay(id) {
  const o = el("div", "ui-layer hidden");
  o.id = id;
  return o;
}

export function createUI(root, h) {
  const lang = currentLang();
  document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  // 静态 HTML 里的占位文案按当前语言替换，避免中英混排（红线 13）
  for (const node of document.querySelectorAll("[data-i18n]")) {
    const key = node.getAttribute("data-i18n");
    node.textContent = t(key);
  }

  const layer = el("div", "ui-root");
  root.appendChild(layer);

  /* ---------------- 开屏（index.html 静态层 + 真实进度） ---------------- */
  const loaderPct = document.getElementById("loader-pct");
  const loadingScreen = document.getElementById("loading-screen");

  /* ---------------- 主菜单 ---------------- */
  const menu = overlay("menu-layer");
  const menuPanel = panel("panel_dialog");
  menuPanel.appendChild(el("h1", "menu-title", "TURBO BUMPER CUP"));
  menuPanel.appendChild(el("p", "menu-sub", t("ui.credits")));
  const modeRow = el("div", "btn-row");
  const btnPvCpu = button("ui.pvcpu", () => h.onPlay("pvcpu"), "primary");
  const btnPvP = button("ui.pvp", () => h.onPlay("pvp"));
  modeRow.appendChild(btnPvCpu);
  modeRow.appendChild(btnPvP);
  menuPanel.appendChild(modeRow);
  const menuRow2 = el("div", "btn-row");
  menuRow2.appendChild(button("ui.skins", () => h.onSkins()));
  menuRow2.appendChild(button("ui.share", () => h.onShare()));
  menuPanel.appendChild(menuRow2);
  const menuIcons = el("div", "icon-row");
  menuIcons.appendChild(iconButton("icon_sound", "ui.mute", () => h.onToggleMute()));
  menuIcons.appendChild(iconButton("icon_share", "ui.share", () => h.onShare()));
  menuPanel.appendChild(menuIcons);
  menu.appendChild(menuPanel);
  layer.appendChild(menu);

  /* ---------------- HUD ---------------- */
  const hud = el("div", "hud hidden");
  const scoreBox = el("div", "score-box");
  scoreBox.style.backgroundImage = "url(" + IMG + "score_frame.png)";
  const scoreA = el("span", "score-a", "0");
  const scoreSep = el("span", "score-sep", ":");
  const scoreB = el("span", "score-b", "0");
  scoreBox.appendChild(scoreA);
  scoreBox.appendChild(scoreSep);
  scoreBox.appendChild(scoreB);
  const stageLabel = el("div", "stage-label", "");
  const hudIcons = el("div", "icon-row hud-icons");
  hudIcons.appendChild(iconButton("icon_pause", "ui.pause", () => h.onPause()));
  hudIcons.appendChild(iconButton("icon_home", "ui.home", () => h.onHome()));
  hudIcons.appendChild(iconButton("icon_sound", "ui.mute", () => h.onToggleMute()));
  hud.appendChild(scoreBox);
  hud.appendChild(stageLabel);
  hud.appendChild(hudIcons);
  layer.appendChild(hud);

  const countdownText = el("div", "countdown hidden", "");
  layer.appendChild(countdownText);
  const goalFlash = el("div", "goal-flash hidden", "");
  layer.appendChild(goalFlash);

  /* ---------------- 结算面板 ---------------- */
  const result = overlay("result-layer");
  const resultPanel = panel("panel_result");
  resultPanel.appendChild(el("h2", "panel-title", t("ui.result")));
  const resultScore = el("p", "result-score", "");
  const resultTitle = el("p", "result-title", "");
  resultPanel.appendChild(resultTitle);
  resultPanel.appendChild(resultScore);
  const rewardRow = el("div", "btn-row");
  // 三个必接激励广告入口，全部走 SDK.showRewarded
  const btnRevive = button("ui.revive", () => h.onRevive());
  const btnMore = button("ui.moreChance", () => h.onMoreChance());
  const btnBonus = button("ui.bonus2x", () => h.onBonus2x());
  rewardRow.appendChild(btnRevive);
  rewardRow.appendChild(btnMore);
  rewardRow.appendChild(btnBonus);
  resultPanel.appendChild(rewardRow);
  const resultRow2 = el("div", "btn-row");
  resultRow2.appendChild(button("ui.playAgain", () => h.onRestart()));
  resultRow2.appendChild(button("ui.nextStage", () => h.onNextStage()));
  resultRow2.appendChild(button("ui.share", () => h.onShare()));
  resultPanel.appendChild(resultRow2);
  resultPanel.appendChild(iconButton("icon_home", "ui.home", () => h.onHome()));
  result.appendChild(resultPanel);
  layer.appendChild(result);

  /* ---------------- 车库 ---------------- */
  const skins = overlay("skins-layer");
  const skinsPanel = panel("panel_skins");
  skinsPanel.appendChild(el("h2", "panel-title", t("ui.skins")));
  const skinGrid = el("div", "skin-grid");
  skinsPanel.appendChild(skinGrid);
  skinsPanel.appendChild(button("ui.back", () => h.onBack()));
  skins.appendChild(skinsPanel);
  layer.appendChild(skins);

  /* ---------------- 分享面板 ---------------- */
  const share = overlay("share-layer");
  const sharePanel = panel("panel_share");
  sharePanel.appendChild(el("h2", "panel-title", t("ui.shareTitle")));
  const nickLabel = el("label", "field-label", t("ui.nickname"));
  nickLabel.htmlFor = "share-nick";
  const nickInput = el("input", "nick-input");
  nickInput.type = "text";
  nickInput.id = "share-nick";
  nickInput.maxLength = 24;
  nickInput.placeholder = t("ui.nicknamePlaceholder");
  sharePanel.appendChild(nickLabel);
  sharePanel.appendChild(nickInput);
  sharePanel.appendChild(el("p", "share-hint", t("ui.shareHint")));
  const platformGrid = el("div", "platform-grid");
  for (const p of SHARE_PLATFORMS) {
    const b = el("button", "platform-btn", p.label);
    b.type = "button";
    b.addEventListener("click", () => h.onSharePlatform(p.id, nickInput.value));
    platformGrid.appendChild(b);
  }
  sharePanel.appendChild(platformGrid);
  const shareRow = el("div", "btn-row");
  shareRow.appendChild(button("ui.copyLink", () => h.onCopyLink(nickInput.value)));
  shareRow.appendChild(button("ui.back", () => h.onCloseShare()));
  sharePanel.appendChild(shareRow);
  share.appendChild(sharePanel);
  layer.appendChild(share);

  /* ---------------- 新手引导（成套 UI 素材，无几何占位） ---------------- */
  const guide = overlay("guide-layer");
  const guidePanel = panel("guide_overlay");
  guidePanel.appendChild(el("h2", "panel-title", t("ui.guideTitle")));
  const guideKeys = el("div", "guide-keys");
  guideKeys.appendChild(imgNode("guide_keycap", "guide-keycap"));
  guideKeys.appendChild(el("p", "guide-line", t("ui.guideKeys")));
  guidePanel.appendChild(guideKeys);
  guidePanel.appendChild(el("p", "guide-line", t("ui.guideTouch")));
  guidePanel.appendChild(el("p", "guide-line", t("ui.guideGoal")));
  guidePanel.appendChild(button("ui.skip", () => h.onSkipGuide()));
  guide.appendChild(guidePanel);
  layer.appendChild(guide);

  /* ---------------- 暂停 ---------------- */
  const pause = overlay("pause-layer");
  const pausePanel = panel("panel_dialog");
  pausePanel.appendChild(el("h2", "panel-title", t("ui.pause")));
  pausePanel.appendChild(button("ui.resume", () => h.onResume()));
  pausePanel.appendChild(button("ui.restart", () => h.onRestart()));
  pausePanel.appendChild(button("ui.home", () => h.onHome()));
  pause.appendChild(pausePanel);
  layer.appendChild(pause);

  /* ---------------- 提示条 ---------------- */
  const toast = el("div", "toast hidden", "");
  layer.appendChild(toast);
  let toastTimer = null;

  function show(node) { node.classList.remove("hidden"); }
  function hide(node) { node.classList.add("hidden"); }

  function setMuteLabel(muted) {
    const key = muted ? "ui.unmute" : "ui.mute";
    for (const b of layer.querySelectorAll(".icon-btn")) {
      const bg = b.style.backgroundImage || "";
      if (bg.indexOf("icon_sound") >= 0) b.setAttribute("aria-label", t(key));
    }
  }

  const api = {
    setLoading(pct) {
      if (loaderPct) loaderPct.textContent = Math.round(Math.max(0, Math.min(1, pct)) * 100) + "%";
    },
    hideLoading() {
      if (loadingScreen) {
        loadingScreen.classList.add("fade-out");
        setTimeout(() => { loadingScreen.style.display = "none"; }, 500);
      }
    },
    showMenu() { show(menu); hide(hud); hide(result); hide(skins); hide(pause); hide(share); },
    hideMenu() { hide(menu); },
    showHUD() { show(hud); },
    hideHUD() { hide(hud); },
    setHUD(score, stageId, tier) {
      scoreA.textContent = String(score[0]);
      scoreB.textContent = String(score[1]);
      const tierKey = "stage." + (tier || "rookie");
      stageLabel.textContent = t("ui.stage") + " " + stageId + " · " + t(tierKey);
    },
    showCountdown(n) {
      countdownText.textContent = n > 0 ? String(n) : t("ui.countdown");
      show(countdownText);
    },
    hideCountdown() { hide(countdownText); },
    flashGoal() {
      goalFlash.textContent = t("ui.goal");
      show(goalFlash);
      setTimeout(() => hide(goalFlash), 900);
    },
    showResult(data) {
      const won = data.winner === 1;
      resultTitle.textContent = t(won ? "ui.win" : "ui.lose");
      resultScore.textContent = t("result.score") + " " + data.score[0] + " : " + data.score[1];
      btnRevive.style.display = SDK.canShowAd("revive") ? "" : "none";
      btnMore.style.display = SDK.canShowAd("revive") ? "" : "none";
      btnBonus.style.display = SDK.canShowAd("doubleCoins") ? "" : "none";
      show(result);
    },
    hideResult() { hide(result); },
    showSkins(progress) {
      skinGrid.textContent = "";
      for (let i = 0; i < GAME_CONFIG.skins.count; i++) {
        const cell = el("div", "skin-cell");
        const unlocked = isSkinUnlocked(progress, i);
        const b = el("button", "skin-btn" + (unlocked ? "" : " locked"), t("skin." + i));
        b.type = "button";
        b.style.backgroundImage = "url(" + IMG + (unlocked ? "btn_normal.png" : "btn_disabled.png)");
        const idx = i;
        b.addEventListener("click", () => {
          if (unlocked) h.onEquipSkin(idx);
          else h.onUnlockSkin(idx);
        });
        cell.appendChild(b);
        cell.appendChild(el("span", "skin-state", t(unlocked ? "ui.skinEquipped" : "ui.skinLocked")));
        skinGrid.appendChild(cell);
      }
      show(skins);
    },
    hideSkins() { hide(skins); },
    showShare(nickname) {
      nickInput.value = nickname || "";
      show(share);
    },
    hideShare() { hide(share); },
    showGuide() { show(guide); },
    hideGuide() { hide(guide); },
    showPause() { show(pause); },
    hidePause() { hide(pause); },
    toastMsg(msg) {
      toast.textContent = String(msg || "");
      show(toast);
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => hide(toast), 1800);
    },
    setMuteLabel,
    nickname() { return nickInput.value; },
  };

  return api;
}

export default { createUI };

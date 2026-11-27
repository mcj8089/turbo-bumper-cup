/* 启动编排：域名校验 -> SDK 就绪 -> UI -> 本地 UMD 引擎 -> 场景。
 * 补充红线 16：Phaser 用技能内置本地副本（index.html 同步 <script> 注入 window.Phaser），
 * pipysdk 只走唯一线上地址、不落地不内联。失败时给出可读提示而不是白屏；
 * 不注入外部脚本、不 eval、不读不可信全局配置。 */

import { checkDomain } from './core/domainlock.js';
import SDK from './core/sdk.js';
import * as Storage from './core/storage.js';
import { shareTo, copyText, inviteText, shareUrl, cleanNickname } from './core/share.js';
import { t } from '../config/locales.js';
import { createUI } from './ui/ui.js';
import { createGame } from './game/main.js';
import * as AUDIO from './core/audio.js';

/* 补充红线 16：内置引擎是 UMD 包，没有 ESM 默认导出。
 * index.html 用普通 <script> 同步加载后挂到 window.Phaser，这里只取全局；
 * 不走 import、不走 importmap、不换源、不内联。 */
function loadPhaser() {
  const Phaser = window.Phaser;
  if (Phaser && Phaser.Game) return Phaser;
  throw new Error("Phaser engine unavailable");
}

function setupOrientation() {
  const hint = document.getElementById("rotate-hint");
  const update = () => {
    if (!hint) return;
    const portrait = window.innerHeight > window.innerWidth;
    hint.classList.toggle("visible", portrait);
  };
  window.addEventListener("resize", update);
  window.addEventListener("orientationchange", update);
  update();
  return update;
}

async function boot() {
  if (!checkDomain()) return;                 // 未授权域名：只显示倒计时遮罩
  setupOrientation();
  await SDK.ready();

  const root = document.getElementById("game-root");
  let progress = Storage.loadProgress();
  const bridge = {
    scene: null,
    progress,
    save(p) {
      progress = Storage.saveProgress(p);
      bridge.progress = progress;
      if (bridge.scene) bridge.scene.progress = progress;
    },
    unlock(p, index) {
      const next = Storage.unlockSkin(p, index);
      progress = next;
      bridge.progress = next;
      if (bridge.scene) bridge.scene.progress = next;
      return next;
    },
  };

  let ui = null;
  const scene = () => bridge.scene;
  const handlers = {
    onPlay: (mode) => { if (scene()) scene().startMatchFlow(mode); },
    onSkins: () => ui.showSkins(bridge.progress),
    onBack: () => { ui.hideSkins(); ui.showMenu(); },
    onShare: () => ui.showShare(bridge.progress.nickname),
    onCloseShare: () => ui.hideShare(),
    onSharePlatform: async (id, nick) => {
      const clean = cleanNickname(nick);
      bridge.progress.nickname = clean;
      bridge.save(bridge.progress);
      const m = scene() ? scene().match : null;
      const r = await shareTo(id, {
        nickname: clean,
        scoreA: m ? m.score[0] : 0,
        scoreB: m ? m.score[1] : 0,
      });
      ui.toastMsg(r === "card" ? t("ui.cardSaved") : t("ui.copied"));
    },
    onCopyLink: async (nick) => {
      const clean = cleanNickname(nick);
      bridge.progress.nickname = clean;
      bridge.save(bridge.progress);
      const ok = await copyText(inviteText(clean) + " " + shareUrl());
      ui.toastMsg(ok ? t("ui.copied") : t("ui.adUnavailable"));
    },
    onToggleMute: () => {
      AUDIO.setMuted(!AUDIO.isMuted());
      ui.setMuteLabel(AUDIO.isMuted());
    },
    onPause: () => { if (scene()) scene().paused = true; ui.showPause(); },
    onResume: () => { if (scene()) scene().paused = false; ui.hidePause(); },
    onHome: () => { if (scene()) scene().goHome(); },
    onRestart: () => { if (scene()) scene().restart(); },
    onNextStage: () => { if (scene()) scene().nextStage(); },
    onRevive: () => { if (scene()) scene().revive("revive"); },
    onMoreChance: () => { if (scene()) scene().revive("more"); },
    onBonus2x: () => { if (scene()) scene().revive("bonus"); },
    onUnlockSkin: (i) => { if (scene()) scene().unlockSkin(i); },
    onEquipSkin: (i) => { if (scene()) scene().equipSkin(i); },
    onSkipGuide: () => {
      ui.hideGuide();
      bridge.progress.guideSeen = true;
      bridge.save(bridge.progress);
    },
  };

  ui = createUI(root, handlers);

  // 首次交互解锁 WebAudio（浏览器自动播放策略）
  const unlock = () => AUDIO.unlockAudio();
  window.addEventListener("pointerdown", unlock, { once: true });
  window.addEventListener("keydown", unlock, { once: true });

  const Phaser = loadPhaser();
  createGame(Phaser, ui, bridge);
}

boot().catch((e) => {
  console.warn("[TBC] boot failed", e);
  // 保留加载屏并就地改写文案，绝不白屏；文案走 textContent，不拼 HTML
  const s = document.getElementById("loading-screen");
  if (!s) return;
  const hint = s.querySelector(".loader-hint");
  if (hint) hint.textContent = t("ui.engineUnavailable");
  const pct = document.getElementById("loader-pct");
  if (pct) pct.textContent = "!";
});

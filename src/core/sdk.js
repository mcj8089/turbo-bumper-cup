/* pipysdk 统一出口。业务层只调 SDK.*，不直接碰 window.PipyGames。
 * 安全：SDK 未加载 / 线上脚本失败时降级为本地模拟广告，
 * 绝不用 eval / 动态 script 注入去「兜底」；所有外部能力都在 try 边界内。 */

const PLACEMENTS = Object.freeze({
  revive: "revive",
  bonus: "doubleCoins",
  stage: "stageClear",
});

const adStart = [];
const adEnd = [];
const used = new Set();

function api() {
  try {
    const p = globalThis.PipyGames;
    return p && typeof p === "object" ? p : null;
  } catch (e) {
    return null;
  }
}

function safe(fn) {
  try { return fn(); } catch (e) { return undefined; }
}

function emit(list, arg) {
  for (const cb of list.slice()) {
    try { cb(arg); } catch (e) { /* 单个回调失败不影响其它 */ }
  }
}

function mockReward(placement) {
  // 本地 / 非平台环境：短暂遮罩后返回成功，开发无感；不发真实收益
  emit(adStart, placement);
  return new Promise((resolve) => {
    setTimeout(() => {
      emit(adEnd, placement);
      resolve(true);
    }, 650);
  });
}

export const SDK = {
  PLACEMENTS,

  async ready() {
    const p = api();
    if (!p || !p.ready) return false;
    try { await p.ready; return true; } catch (e) { return false; }
  },

  newRun() {
    used.clear();
    return safe(() => { const p = api(); if (p && typeof p.newRun === "function") p.newRun(); });
  },

  gameOver(payload) {
    return safe(() => { const p = api(); if (p && typeof p.gameOver === "function") p.gameOver(payload); });
  },

  levelCleared(payload) {
    return safe(() => { const p = api(); if (p && typeof p.levelCleared === "function") p.levelCleared(payload); });
  },

  showInterstitial(placement) {
    return safe(() => {
      const p = api();
      if (p && typeof p.showInterstitial === "function") p.showInterstitial(placement || PLACEMENTS.stage);
    });
  },

  canShowAd(placement) {
    const p = api();
    if (p && typeof p.canShowAd === "function") {
      const r = safe(() => p.canShowAd(placement));
      if (typeof r === "boolean") return r;
    }
    return !used.has(placement);
  },

  async showRewarded(placement) {
    const key = placement || PLACEMENTS.revive;
    if (used.has(key)) return false;
    const p = api();
    if (p && typeof p.showRewarded === "function") {
      emit(adStart, key);
      let ok = false;
      try { ok = (await p.showRewarded(key)) === true; } catch (e) { ok = false; }
      emit(adEnd, key);
      if (ok) used.add(key);
      return ok;
    }
    // 显式保留平台调用形态，便于与线上 SDK 对齐（本地走上面的降级分支）
    // PipyGames.showRewarded("revive") / PipyGames.showRewarded("doubleCoins")
    return mockReward(key);
  },

  track(name, payload) {
    return safe(() => {
      const p = api();
      if (p && typeof p.track === "function") p.track(name, payload);
    });
  },

  onAdStart(cb) { if (typeof cb === "function") adStart.push(cb); },
  onAdEnd(cb) { if (typeof cb === "function") adEnd.push(cb); },
};

export default SDK;

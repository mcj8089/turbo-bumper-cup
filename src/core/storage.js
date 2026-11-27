/* 本地存档。安全：localStorage 属于不可信输入——
 * 只解析一次、只取白名单字段、逐项做类型与范围校验，绝不 Object.assign 整个对象，
 * 也不把存档里的昵称 / 数字直接拼进 DOM 或网络请求。
 * 皮肤解锁只是外观，不影响任何玩法数值，客户端篡改无收益。 */

const KEY = "tbc.progress.v1";
const MAX_SKINS = 8;
const MAX_NICK = 24;

function defaults() {
  return { unlocked: 1, skinA: 0, skinB: 0, bestScore: 0, stage: 1, coins: 0, guideSeen: false, nickname: "" };
}

function clampInt(v, lo, hi, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(lo, Math.min(hi, Math.trunc(n)));
}

function cleanNick(v) {
  if (typeof v !== "string") return "";
  // 去掉控制字符与可能的标签尖括号，并限长
  return v.replace(/[\u0000-\u001f\u007f<>]/g, "").slice(0, MAX_NICK);
}

export function loadProgress() {
  const out = defaults();
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw || raw.length > 2048) return out;
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return out;
    // 位掩码：0..255，只表示前 8 款皮肤是否解锁
    const mask = clampInt(obj.unlocked, 1, 0xff, 1);
    out.unlocked = mask | 1;
    out.skinA = clampInt(obj.skinA, 0, MAX_SKINS - 1, 0);
    out.skinB = clampInt(obj.skinB, 0, MAX_SKINS - 1, 0);
    out.bestScore = clampInt(obj.bestScore, 0, 999999, 0);
    out.stage = clampInt(obj.stage, 1, 24, 1);
    out.coins = clampInt(obj.coins, 0, 99999999, 0);
    out.guideSeen = obj.guideSeen === true;
    out.nickname = cleanNick(obj.nickname);
  } catch (e) {
    // 隐私模式 / 损坏存档一律静默回退
  }
  return out;
}

export function saveProgress(p) {
  try {
    const d = defaults();
    const data = {
      unlocked: clampInt(p && p.unlocked, 1, 0xff, d.unlocked) | 1,
      skinA: clampInt(p && p.skinA, 0, MAX_SKINS - 1, 0),
      skinB: clampInt(p && p.skinB, 0, MAX_SKINS - 1, 0),
      bestScore: clampInt(p && p.bestScore, 0, 999999, 0),
      stage: clampInt(p && p.stage, 1, 24, 1),
      coins: clampInt(p && p.coins, 0, 99999999, 0),
      guideSeen: !!(p && p.guideSeen),
      nickname: cleanNick(p && p.nickname),
    };
    window.localStorage.setItem(KEY, JSON.stringify(data));
    return data;
  } catch (e) {
    return defaults();
  }
}

export function isSkinUnlocked(progress, index) {
  const i = clampInt(index, 0, MAX_SKINS - 1, 0);
  if (i === 0) return true;
  return ((progress.unlocked >>> i) & 1) === 1;
}

export function unlockSkin(progress, index) {
  const i = clampInt(index, 0, MAX_SKINS - 1, 0);
  const next = Object.assign({}, progress, { unlocked: (progress.unlocked | (1 << i)) | 1 });
  return saveProgress(next);
}

export default { loadProgress, saveProgress, isSkinUnlocked, unlockSkin };

/* 动画唯一入口：全部动作走 Phaser 内置 Anims + 逐帧 PNG 序列。
 * 禁止两张静态图来回切换；动画 key / 帧数 / 帧率 / 循环性集中在 ANIM_DEFS。 */

export const ANIM_DEFS = {
  poda_idle:     { atlas: "poda", prefix: "poda_idle_",     start: 1, end: 6, rate: 8,  repeat: -1 },
  poda_drive:    { atlas: "poda", prefix: "poda_drive_",    start: 1, end: 8, rate: 14, repeat: -1 },
  poda_turn:     { atlas: "poda", prefix: "poda_turn_",     start: 1, end: 6, rate: 12, repeat: -1 },
  poda_bump:     { atlas: "poda", prefix: "poda_bump_",     start: 1, end: 6, rate: 18, repeat: 0 },
  poda_stun:     { atlas: "poda", prefix: "poda_stun_",     start: 1, end: 5, rate: 12, repeat: 0 },
  poda_victory:  { atlas: "poda", prefix: "poda_victory_",  start: 1, end: 6, rate: 9,  repeat: -1 },

  podb_idle:     { atlas: "podb", prefix: "podb_idle_",     start: 1, end: 6, rate: 8,  repeat: -1 },
  podb_drive:    { atlas: "podb", prefix: "podb_drive_",    start: 1, end: 8, rate: 14, repeat: -1 },
  podb_turn:     { atlas: "podb", prefix: "podb_turn_",     start: 1, end: 6, rate: 12, repeat: -1 },
  podb_bump:     { atlas: "podb", prefix: "podb_bump_",     start: 1, end: 6, rate: 18, repeat: 0 },
  podb_stun:     { atlas: "podb", prefix: "podb_stun_",     start: 1, end: 5, rate: 12, repeat: 0 },
  podb_victory:  { atlas: "podb", prefix: "podb_victory_",  start: 1, end: 6, rate: 9,  repeat: -1 },

  // 撞击 / 进球光效一次性精灵改由 src/core/hitfx.js 统一池化播放并回收
  // （补充红线 17：受击反馈唯一入口，避免业务层散写特效留下方框残影）。
  fx_thruster:   { images: "fx_thruster_",   start: 1, end: 4, rate: 16, repeat: -1 },
  fx_drift:      { images: "fx_drift_",      start: 1, end: 4, rate: 16, repeat: -1 },
  fx_blink:      { images: "fx_blink_",      start: 1, end: 4, rate: 20, repeat: 0 },
  fx_shield:     { images: "fx_shield_",     start: 1, end: 6, rate: 12, repeat: 0 },
};

function pad2(n) { return String(n).padStart(2, "0"); }

export function createAnimations(scene) {
  for (const key of Object.keys(ANIM_DEFS)) {
    if (scene.anims.exists(key)) continue;
    const def = ANIM_DEFS[key];
    let frames;
    if (def.atlas) {
      frames = scene.anims.generateFrameNames(def.atlas, {
        prefix: def.prefix,
        start: def.start,
        end: def.end,
        zeroPad: 2,
        pad: 2,
        suffix: ".png",
      });
    } else {
      frames = [];
      for (let i = def.start; i <= def.end; i++) {
        frames.push({ key: def.images + pad2(i), frame: "__BASE" });
      }
    }
    scene.anims.create({
      key,
      frames,
      frameRate: def.rate,
      repeat: def.repeat,
      // 车是一次性动作也不能隐藏：bump / stun 播完 hideOnComplete 会把飞船
      // 永久设为 invisible，重开后两辆车都看不见。只有 FX 精灵需要播完隐藏。
      hideOnComplete: def.repeat === 0 && !def.atlas,
    });
  }
}

/* 状态 -> 动作名。业务层只传状态，不碰具体动画 key。 */
const STATE_MAP = {
  idle: "idle", drive: "drive", turn: "turn",
  bump: "bump", stun: "stun", victory: "victory",
};

export function play(sprite, pod, state) {
  if (!sprite || !sprite.anims) return;
  const action = STATE_MAP[state] || "idle";
  const key = pod + "_" + action;
  if (!ANIM_DEFS[key]) return;
  // 历史遗留：若曾被 hideOnComplete 隐藏，切动画时顺手恢复
  if (!sprite.visible) sprite.setVisible(true);
  const cur = sprite.anims.currentAnim;
  if (cur && cur.key === key && sprite.anims.isPlaying) return;
  sprite.play(key, true);
}

export function playOnce(sprite, pod, state, onDone) {
  if (!sprite || !sprite.anims) return;
  const key = pod + "_" + (STATE_MAP[state] || "idle");
  if (!ANIM_DEFS[key]) return;
  if (!sprite.visible) sprite.setVisible(true);
  sprite.play(key, true);
  if (typeof onDone === "function") {
    sprite.once("animationcomplete", onDone);
  }
}

export function playFx(sprite, name) {
  if (!sprite || !sprite.anims || !ANIM_DEFS[name]) return;
  if (!sprite.visible) sprite.setVisible(true);
  sprite.play(name, true);
}

export default { ANIM_DEFS, createAnimations, play, playOnce, playFx };

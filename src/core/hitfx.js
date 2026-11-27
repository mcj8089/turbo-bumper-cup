/* 受击 / 碰撞特效唯一入口（补充红线 17）。
 * 只用清单④的「打击光效逐帧透明 PNG」+ Phaser Anims 播放；
 * 禁止几何描边、矩形框、线条、Graphics、整帧染色，否则撞击瞬间会出现
 * 正方形描边框 / 半透明方框残影 / 整块染色方块。
 * 一次性精灵必须 animationcomplete 后 destroy()，禁止只把 alpha 淡到 0 后留在场景里。
 * 引擎由 index.html 注入 window.Phaser（UMD）；本模块只接收 scene，不 import 引擎。
 */

const pad2 = (n) => String(n).padStart(2, "0");

/* 本作的打击光效是「每帧一张独立 PNG」而非 atlas，所以帧数组用
 * { key: 纹理名, frame: "__BASE" }，与 animator.js 的加载方式一致。 */
export const HITFX_DEFS = {
  impact_light: { prefix: "fx_hit_light_", start: 1, end: 6, frameRate: 18, scale: 1.0 },
  impact_heavy: { prefix: "fx_hit_light_", start: 1, end: 6, frameRate: 24, scale: 1.45 },
  goal_burst:   { prefix: "fx_goal_",      start: 1, end: 8, frameRate: 14, scale: 0.9 },
};

/* 交给场景跳过这些组的常驻占位精灵：它们由 HitFx 池化创建并回收。 */
export const HITFX_PREFIXES = Array.from(
  new Set(Object.values(HITFX_DEFS).map((d) => d.prefix))
);

function framesFor(d) {
  const frames = [];
  for (let i = d.start; i <= d.end; i++) {
    frames.push({ key: d.prefix + pad2(i), frame: "__BASE" });
  }
  return frames;
}

export class HitFx {
  constructor(scene) {
    this.scene = scene;
    this._live = new Set();
    this._registered = new Set();
    this._shutdown = () => this.clear();
    if (scene.events && scene.events.once) {
      scene.events.once("shutdown", this._shutdown);
    }
  }

  _register(key) {
    const d = HITFX_DEFS[key];
    if (!d) throw new Error("[HitFx] unknown fx: " + key);
    const animKey = "hitfx_" + key;
    if (this._registered.has(animKey)) return animKey;
    if (!this.scene.anims.exists(animKey)) {
      this.scene.anims.create({
        key: animKey,
        frames: framesFor(d),
        frameRate: d.frameRate,
        repeat: 0,
      });
    }
    this._registered.add(animKey);
    return animKey;
  }

  /** 业务层唯一接口：碰撞回调里只调 play(x, y, key)，不自己建精灵、不画框。 */
  play(x, y, key = "impact_light", opts = {}) {
    const animKey = this._register(key);
    const d = HITFX_DEFS[key];
    const s = this.scene.add.sprite(x, y, d.prefix + pad2(d.start))
      .setDepth(opts.depth == null ? 30 : opts.depth)
      .setScale(opts.scale == null ? d.scale : opts.scale);
    this._live.add(s);
    s.once("animationcomplete", () => this._recycle(s));
    s.play(animKey);
    return s;
  }

  _recycle(s) {
    if (!s || !this._live.has(s)) return;
    this._live.delete(s);
    if (s.destroy) s.destroy();
  }

  clear() {
    for (const s of [...this._live]) this._recycle(s);
  }

  destroy() {
    this.clear();
    if (this.scene.events && this.scene.events.off) {
      this.scene.events.off("shutdown", this._shutdown);
    }
    this._registered.clear();
  }
}

export default HitFx;

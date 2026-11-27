/* Phaser 场景：固定步长逻辑帧 + 渲染同步。表现层只用逐帧 PNG 动画，
 * 不散写 setTexture、不程序化绘制角色。 */

import { GAME_CONFIG } from '../../config/game.config.js';
import { getLevel, TOTAL_LEVELS } from '../../config/levels.js';
import { t } from '../../config/locales.js';
import { loadAssets, FX_GROUPS } from '../art/preload.js';
import { createAnimations, play as playAnim } from '../core/animator.js';
import { HitFx, HITFX_PREFIXES } from '../core/hitfx.js';
import * as AUDIO from '../core/audio.js';
import SDK from '../core/sdk.js';
import { createInput } from './input.js';
import {
  createMatch, startMatch, stepMatch, drainEvents,
  toScreen, shadowScale, startCountdown, resetPositions,
} from './match.js';

const C = GAME_CONFIG;
let UI = null;
let BRIDGE = null;

function makeSceneClass(Phaser) {
return class ArenaScene extends Phaser.Scene {
  constructor() {
    super({ key: "Arena" });
  }

  preload() {
    loadAssets(this);
    this.load.on("progress", (p) => { if (UI) UI.setLoading(p); });
    this.load.on("complete", () => { if (UI) UI.setLoading(1); });
  }

  create() {
    this.acc = 0;
    this.paused = false;
    this.match = createMatch();
    this.progress = BRIDGE ? BRIDGE.progress : null;
    this.fxSprites = Object.create(null);
    // 补充红线 17：撞击 / 进球光效统一由 HitFx 池化创建、动画结束即销毁
    this.hitfx = new HitFx(this);

    this.buildArena();
    createAnimations(this);
    this.layoutViewport();
    // 视口尺寸变化（含首次父容器测量完成）时重新适配，保持背景铺满
    this.scale.on("resize", this.layoutViewport, this);

    this.carSprites = [
      this.add.sprite(0, 0, "poda", "poda_idle_01.png").setDepth(20).setScale(0.44),
      this.add.sprite(0, 0, "podb", "podb_idle_01.png").setDepth(20).setScale(0.44),
    ];
    this.ballShadow = this.add.sprite(0, 0, "ball_shadow").setDepth(14).setAlpha(0.7);
    this.ballSprite = this.add.sprite(0, 0, "ball").setDepth(18).setScale(0.42);

    for (const g of FX_GROUPS) {
      // 这两组是「一次性撞击/进球光效」，归 HitFx 管，不建常驻占位精灵
      if (HITFX_PREFIXES.indexOf(g.prefix) >= 0) continue;
      const key = g.prefix + "01";
      const s = this.add.sprite(0, 0, key).setDepth(30).setVisible(false);
      this.fxSprites[g.prefix] = s;
    }

    this.input2 = createInput(document.getElementById("game-root"));
    this.ready = true;

    if (BRIDGE) BRIDGE.scene = this;
    if (UI) {
      UI.hideLoading();
      UI.showMenu();
    }
    AUDIO.setLoopVolume("music", 0.9);
    SDK.onAdStart(() => { this.paused = true; AUDIO.setMuted(true); });
    SDK.onAdEnd(() => { this.paused = false; AUDIO.setMuted(false); });
    this.syncSprites();
  }

  /* 画布铺满窗口，世界内容按 16:9 等比居中；背景图按相机视口的世界尺寸铺满。
   * 用 Scale.FIT 会在非 16:9 窗口上下留下纯色 letterbox，页面看起来「背景不完整」。 */
  layoutViewport() {
    const w = this.scale.width || window.innerWidth || C.view.width;
    const h = this.scale.height || window.innerHeight || C.view.height;
    const zoom = Math.min(w / C.view.width, h / C.view.height);
    const cam = this.cameras.main;
    cam.setZoom(zoom);
    cam.centerOn(C.view.centerX, C.view.centerY);
    if (this.sky) {
      this.sky.setPosition(C.view.centerX, C.view.centerY);
      this.sky.setDisplaySize(w / zoom, h / zoom);
    }
  }

  buildArena() {
    this.sky = this.add.image(C.view.centerX, C.view.centerY, "bg_sky").setDepth(0);
    this.add.image(640, 190, "bg_far").setDisplaySize(1280, 400).setDepth(1).setAlpha(0.86);
    this.add.image(640, 400, "arena_floor").setDisplaySize(1160, 500).setDepth(2).setAlpha(0.96);
    this.add.image(640, 640, "bg_near").setDisplaySize(1280, 300).setDepth(28).setAlpha(0.9);

    const gl = toScreen(-C.field.goalX, 0);
    const gr = toScreen(C.field.goalX, 0);
    this.add.image(gl.x, gl.y - 40, "goal_left").setDepth(6).setScale(0.42);
    this.add.image(gr.x, gr.y - 40, "goal_right").setDepth(6).setScale(0.42);

    for (let i = 1; i <= 6; i++) {
      const x = 80 + (i - 1) * 224;
      this.add.image(x, 88 + (i % 2) * 26, "deco_" + String(i).padStart(2, "0"))
        .setDepth(3).setScale(0.5).setAlpha(0.8);
    }
    // 场边灯带：用真实 UI 素材铺一条，避免纯几何占位
    for (let i = 0; i < 6; i++) {
      this.add.image(150 + i * 196, 612, "power_bar")
        .setDepth(27).setDisplaySize(180, 20).setAlpha(0.55);
    }
  }

  /* --------------------------- 流程 --------------------------- */
  startMatchFlow(mode) {
    AUDIO.unlockAudio();
    SDK.newRun();
    startMatch(this.match, mode, this.progress.stage);
    this.paused = false;
    // 一次性动作播完后可能残留 invisible，重开时无条件恢复
    for (const s of this.carSprites) s.setVisible(true);
    if (UI) {
      UI.hideMenu(); UI.hideResult(); UI.hideSkins(); UI.hidePause(); UI.hideShare();
      UI.showHUD();
      UI.setHUD(this.match.score, this.match.levelId, getLevel(this.match.levelId).tier);
      UI.showCountdown(this.match.countdown);
      if (!this.progress.guideSeen) UI.showGuide();
    }
    SDK.track("match_start", { mode, stage: this.match.levelId });
  }

  goHome() {
    if (this.match.phase === "playing" || this.match.phase === "countdown") {
      SDK.gameOver({ level: this.match.levelId });
    }
    this.match.phase = "menu";
    this.paused = false;
    if (UI) {
      UI.hideHUD(); UI.hideResult(); UI.hideSkins(); UI.hidePause();
      UI.hideCountdown(); UI.hideGuide(); UI.showMenu();
    }
  }

  restart() { this.startMatchFlow(this.match.mode); }

  nextStage() {
    const next = Math.min(TOTAL_LEVELS, this.match.levelId + 1);
    this.progress.stage = next;
    if (BRIDGE) BRIDGE.save(this.progress);
    this.startMatchFlow(this.match.mode);
  }

  async revive(kind) {
    const placement = kind === "bonus" ? "doubleCoins" : "revive";
    const ok = await SDK.showRewarded(placement);
    if (!ok) { if (UI) UI.toastMsg(t("ui.adUnavailable")); return; }
    if (kind === "bonus") {
      this.progress.coins += 200;
      if (BRIDGE) BRIDGE.save(this.progress);
      if (UI) UI.toastMsg(t("ui.bonus2x"));
    } else if (kind === "more") {
      this.startMatchFlow(this.match.mode);
      if (UI) UI.toastMsg(t("ui.moreChance"));
    } else {
      const loserScore = this.match.winner === 1 ? 1 : 0;
      this.match.score[loserScore] = Math.max(0, this.match.score[loserScore] - 1);
      resetPositions(this.match);
      startCountdown(this.match);
      this.match.phase = "countdown";
      if (UI) {
        UI.hideResult(); UI.showHUD();
        UI.setHUD(this.match.score, this.match.levelId, getLevel(this.match.levelId).tier);
        UI.showCountdown(this.match.countdown);
        UI.toastMsg(t("ui.revive"));
      }
    }
    SDK.track("reward_granted", { kind });
  }

  async unlockSkin(index) {
    const ok = await SDK.showRewarded("doubleCoins");
    if (!ok) { if (UI) UI.toastMsg(t("ui.adUnavailable")); return; }
    this.progress = BRIDGE ? BRIDGE.unlock(this.progress, index) : this.progress;
    if (UI) { UI.showSkins(this.progress); UI.toastMsg(t("ui.unlock")); }
    SDK.track("skin_unlock", { index });
  }

  equipSkin(index) {
    this.progress.skinA = index;
    if (BRIDGE) BRIDGE.save(this.progress);
    if (UI) UI.showSkins(this.progress);
  }

  /* --------------------------- 帧循环 --------------------------- */
  update(time, delta) {
    if (!this.ready || this.paused) return;
    const dt = Math.min(delta / 1000, 0.08);
    const fixed = C.physics.fixedStep;
    this.acc += dt;
    let steps = 0;
    while (this.acc >= fixed && steps < C.physics.maxStepsPerFrame) {
      const ctrl = this.input2 ? this.input2.read(this.match.mode, this.match) : null;
      if (ctrl) {
        this.match.cars[0].controls = ctrl.p1;
        this.match.cars[1].controls = ctrl.p2;
      }
      stepMatch(this.match, fixed, getLevel(this.match.levelId));
      this.acc -= fixed;
      steps++;
    }
    this.handleEvents();
    this.syncSprites();
    this.updateAudioLayers();
  }

  handleEvents() {
    for (const ev of drainEvents(this.match)) {
      if (ev.type === "bounce") {
        AUDIO.playSfx("bounce", { volume: Math.min(1, ev.volume), pitch: ev.pitch });
      } else if (ev.type === "collision") {
        const p = toScreen(ev.x, ev.y);
        // 只用打击光效 PNG 帧，不画任何几何描边 / 矩形框（补充红线 17）
        this.hitfx.play(p.x, p.y, ev.power > 0.8 ? "impact_heavy" : "impact_light", {
          scale: 0.5 + ev.power * 0.6,
        });
      } else if (ev.type === "goal") {
        AUDIO.playSfx("goal");
        const side = ev.scorer === 1 ? C.field.goalX : -C.field.goalX;
        const p = toScreen(side, 0);
        this.hitfx.play(p.x, p.y - 60, "goal_burst");
        if (UI) {
          UI.flashGoal();
          UI.setHUD(this.match.score, this.match.levelId, getLevel(this.match.levelId).tier);
        }
      } else if (ev.type === "whistle") {
        AUDIO.playSfx("whistle");
        if (UI) UI.hideCountdown();
      } else if (ev.type === "countdown") {
        AUDIO.playSfx("countdown");
        if (UI) UI.showCountdown(ev.value);
      } else if (ev.type === "win") {
        const won = ev.winner === 1;
        if (won) {
          SDK.levelCleared({ level: this.match.levelId });
          SDK.showInterstitial("stageClear");
        } else {
          SDK.gameOver({ level: this.match.levelId });
        }
        SDK.track("match_end", { win: won, stage: this.match.levelId });
      } else if (ev.type === "result") {
        const won = ev.winner === 1;
        if (won) {
          const reward = getLevel(this.match.levelId).reward;
          this.progress.coins += reward;
          this.progress.bestScore = Math.max(this.progress.bestScore, this.match.score[0]);
          if (BRIDGE) BRIDGE.save(this.progress);
        }
        if (UI) UI.showResult({ winner: ev.winner, score: ev.score });
      }
    }
  }

  updateAudioLayers() {
    const car = this.match.cars[0];
    const fb = C.feedback;
    AUDIO.setLoopVolume("motor", Math.max(0, fb.motorVolumeFactor * car.lerpForce + fb.volumeFloor) * 2.2);
    AUDIO.setLoopVolume("drift", Math.max(0, fb.driftVolumeFactor * Math.abs(car.omega) * 40 + fb.volumeFloor));
  }

  syncSprites() {
    const m = this.match;
    for (let i = 0; i < 2; i++) {
      const c = m.cars[i];
      const p = toScreen(c.x, c.y);
      const s = this.carSprites[i];
      // 每帧兜底：任何一次性动画都不许把飞船留在 invisible 状态
      if (!s.visible) s.setVisible(true);
      s.setPosition(p.x, p.y - 10);
      s.setRotation(c.angle);
      playAnim(s, i === 0 ? "poda" : "podb", c.animState);
    }
    const b = m.ball;
    const p = toScreen(b.x, b.y);
    const lift = (b.height - C.field.ballRadius) * C.view.pxPerUnit * 0.34;
    this.ballSprite.setPosition(p.x, p.y - lift);
    this.ballSprite.setScale(0.42 * b.scaleX, 0.42 * b.scaleY);
    this.ballSprite.setRotation(m.time * 0.9);
    const sc = shadowScale(b.height);
    this.ballShadow.setPosition(p.x, p.y + 6);
    this.ballShadow.setScale(sc * 0.16);
  }
};
}

export function createGame(Phaser, ui, bridge) {
  UI = ui;
  BRIDGE = bridge;
  const ArenaScene = makeSceneClass(Phaser);
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: "game-root",
    backgroundColor: "#0d1230",
    scale: {
      // RESIZE：画布等于窗口尺寸，不留 FIT letterbox；世界内容由相机 zoom 等比居中
      mode: Phaser.Scale.RESIZE,
      width: C.view.width,
      height: C.view.height,
      fullscreenTarget: "game-root",
    },
    render: { antialias: true, pixelArt: false },
    scene: [ArenaScene],
  });
  return game;
}

export default { createGame };

/* 资产预载：只引用 assets/images 下的真实素材，不程序化绘制角色或场景。
 * 进度来自 Phaser loader 的 progress 事件，开屏数字与真实加载量绑定。 */

const A = "assets/images/";

const SCENE = [
  "bg_sky", "bg_far", "bg_near", "arena_floor",
  "goal_left", "goal_right", "ball", "ball_shadow",
];

const UI = [
  "btn_normal", "btn_pressed", "btn_disabled",
  "panel_dialog", "panel_result", "panel_share", "panel_skins",
  "power_bar", "score_frame",
  "icon_pause", "icon_sound", "icon_home", "icon_share",
  "guide_keycap", "guide_overlay", "loader_logo", "loader_ring",
];

const FX = [
  ["fx_hit_light_", 6], ["fx_goal_", 8], ["fx_thruster_", 4],
  ["fx_drift_", 4], ["fx_blink_", 4], ["fx_shield_", 6],
];

function pad2(n) { return String(n).padStart(2, "0"); }

export function loadAssets(scene) {
  scene.load.atlas("poda", A + "characters/poda/poda_atlas.png", A + "characters/poda/poda_atlas.json");
  scene.load.atlas("podb", A + "characters/podb/podb_atlas.png", A + "characters/podb/podb_atlas.json");

  for (const key of SCENE) scene.load.image(key, A + "scene/" + key + ".png");
  for (let i = 1; i <= 6; i++) scene.load.image("deco_" + pad2(i), A + "scene/deco_" + pad2(i) + ".png");
  for (const key of UI) scene.load.image(key, A + "ui/" + key + ".png");
  for (const [prefix, count] of FX) {
    for (let i = 1; i <= count; i++) {
      const key = prefix + pad2(i);
      scene.load.image(key, A + "fx/" + key + ".png");
    }
  }
}

export const FX_GROUPS = FX.map(([p, n]) => ({ prefix: p, count: n }));
export const SCENE_KEYS = SCENE.slice();
export const UI_KEYS = UI.slice();

export default { loadAssets, FX_GROUPS, SCENE_KEYS, UI_KEYS };

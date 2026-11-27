/* =========================================================================
 * Turbo Bumper Cup · 杯赛阶梯（24 站）
 * 源码只有单场「先进 3 球」对抗（game-scripts.js:206），没有关卡表；
 * 这里把源码 AI 的 error 参数（Car_p2.controls.error = 0.25）做成难度曲线，
 * 机制与胜负条件保持不变，只让 AI 思考间隔与推进倍率逐站递进。
 * 严禁把 error 调到 0 以下：源码 timer > Math.random() + error。
 * ========================================================================= */

export const TOTAL_LEVELS = 24;

const STAGES = [
  [1.60, 0.74], [1.48, 0.76], [1.36, 0.78], [1.25, 0.80],
  [1.14, 0.82], [1.04, 0.84], [0.95, 0.86], [0.86, 0.88],
  [0.78, 0.90], [0.71, 0.92], [0.64, 0.94], [0.58, 0.96],
  [0.52, 0.98], [0.47, 1.00], [0.42, 1.02], [0.37, 1.04],
  [0.33, 1.06], [0.29, 1.08], [0.26, 1.10], [0.23, 1.12],
  [0.20, 1.14], [0.17, 1.16], [0.14, 1.18], [0.11, 1.20],
];

export const LEVELS = STAGES.map(([aiError, aiSpeedScale], i) => ({
  id: i + 1,
  aiError,                 // 越大思考越慢（源码 error）
  aiSpeedScale,            // 只作用于 AI 车推进换算系数
  goalsToWin: 3,           // 源码胜负条件，不随关卡改
  reward: 100 + i * 20,
  tier: i < 8 ? "rookie" : i < 16 ? "pro" : "elite",
}));

export function getLevel(id) {
  const n = Math.max(1, Math.min(TOTAL_LEVELS, Number(id) || 1));
  return LEVELS[n - 1];
}

export default LEVELS;
